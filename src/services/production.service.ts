import {validDate} from "@/lib/pricing";
import { readDb, writeDb, type ErpDatabase } from "@/lib/db";
import { makeId, nowTimestamp, roundMoney, todayDate } from "@/lib/formatters";
import {
  createAccountsPayableInDb,
  getDefaultOpenPeriodId,
  insertBalancedJournalEntryInDb,
} from "@/services/finance.service";
import type {
  Product,
  ProductStorageType,
  PurchaseOrder,
  ReceivingRecord,
  ReplenishmentRecord,
  StockCount,
  Supplier,
} from "@/types/erp";

export async function createProduct(input: {
  barcode: string;
  name: string;
  category: string;
  unit: string;
  storage_type: ProductStorageType;
  shelf_life_days: number;
  selling_price: number;
}): Promise<Product> {
  const db = await readDb();
  if (db.products.some((p) => p.barcode === input.barcode)) {
    throw new Error(`條碼 ${input.barcode} 已存在`);
  }
  if (!input.name.trim() || !input.barcode.trim() || !(input.selling_price > 0))
    throw Error("請檢查品名、條碼及售價");
  if(!Number.isSafeInteger(input.shelf_life_days)||input.shelf_life_days<1||input.shelf_life_days>3650||!input.unit.trim()||!input.category.trim()||!["AMBIENT","CHILLED","FROZEN"].includes(input.storage_type))throw Error("請確認類別、單位、溫層與保存天數");
  const prod: Product = {
    id: makeId("PROD"),
    barcode: input.barcode,
    name: input.name,
    category: input.category,
    unit: input.unit,
    storage_type: input.storage_type,
    shelf_life_days: Number(input.shelf_life_days),
    selling_price: roundMoney(input.selling_price),
    is_active: true,
  };
  db.products.push(prod);
  await writeDb(db);
  return prod;
}

export async function createSupplier(input: {
  name: string;
  tax_id: string;
  contact_name: string;
  phone: string;
  address: string;
  payment_terms: string;
}): Promise<Supplier> {
  const db = await readDb();
  if (
    !input.name.trim() ||
    !input.tax_id.trim() ||
    db.suppliers.some((x) => x.tax_id === input.tax_id) ||
    !Number.isSafeInteger(Number(input.payment_terms)) ||
    Number(input.payment_terms) < 0
  )
    throw Error("請檢查供應商、統編及付款天數");
  const sup: Supplier = {
    id: makeId("SUP"),
    name: input.name,
    tax_id: input.tax_id,
    contact_name: input.contact_name,
    phone: input.phone,
    address: input.address,
    payment_terms: Number(input.payment_terms),
    supplier_status: "ACTIVE",
  };
  db.suppliers.push(sup);
  await writeDb(db);
  return sup;
}

type PurchaseInput = Pick<
  PurchaseOrder,
  "supplier_id" | "store_id" | "employee_id"
> & { product_id: string; ordered_qty: number; unit_cost: number };

function validatePurchase(db: ErpDatabase, input: PurchaseInput) {
  if (
    !Number.isSafeInteger(input.ordered_qty) ||
    input.ordered_qty <= 0 ||
    !Number.isFinite(input.unit_cost) ||
    roundMoney(input.unit_cost) <= 0
  )
    throw new Error("請輸入正整數數量及有效單價");
  if (!db.products.some((p) => p.id === input.product_id && p.is_active))
    throw new Error("找不到販售中商品");
  if (
    !db.suppliers.some(
      (p) => p.id === input.supplier_id && p.supplier_status === "ACTIVE",
    )
  )
    throw new Error("找不到供應商");
  if (
    !db.employees.some(
      (e) => e.id === input.employee_id && (e.store_id === input.store_id || (e.department==="總經理室" && e.store_id==="STORE-HQ-000")),
    )
  )
    throw new Error("找不到門市操作員");
}

function addPurchase(
  db: ErpDatabase,
  input: PurchaseInput,
  status: PurchaseOrder["order_status"],
): PurchaseOrder {
  const { supplier_id, store_id, employee_id, product_id, ordered_qty } = input;
  const unit_cost = roundMoney(input.unit_cost);
  const total_amount = roundMoney(ordered_qty * unit_cost);
  const id = makeId("PO");
  const po: PurchaseOrder = {
    id,
    supplier_id,
    store_id,
    employee_id,
    order_date: todayDate(),
    expected_delivery_date: todayDate(),
    total_amount,
    order_status: status,
  };
  db.purchase_orders.unshift(po);
  db.purchase_order_items.push({
    id: `${id}-1`,
    purchase_order_id: id,
    product_id,
    ordered_qty,
    unit_cost,
    subtotal_amount: total_amount,
  });
  return po;
}

export async function submitPurchase(
  input: PurchaseInput & {
    items?: PurchaseInput[];
    expected_delivery_date?: string;
  },
  draft = false,
) {
  const db = await readDb();
  const lines = input.items ?? [input],
    date = input.expected_delivery_date || todayDate();
  if (
    !lines.length ||
    lines.length > 100 ||
    new Set(lines.map((l) => l.product_id)).size !== lines.length ||
    date < todayDate() ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    throw Error("請確認到貨日及商品是否重複");
  const items = lines.map((l) => ({
    ...input,
    product_id: l.product_id,
    ordered_qty: l.ordered_qty,
    unit_cost: l.unit_cost,
  }));
  for (const item of items) validatePurchase(db, item);
  const po = addPurchase(db, items[0], draft ? "DRAFT" : "SUBMITTED");
  po.expected_delivery_date = date;
  items.slice(1).forEach(({ product_id, ordered_qty, unit_cost }, i) => {
    unit_cost = roundMoney(unit_cost);
    const subtotal_amount = roundMoney(ordered_qty * unit_cost);
    db.purchase_order_items.push({
      id: po.id + "-" + (i + 2),
      purchase_order_id: po.id,
      product_id,
      ordered_qty,
      unit_cost,
      subtotal_amount,
    });
    po.total_amount = roundMoney(po.total_amount + subtotal_amount);
  });
  await writeDb(db);
  return po;
}
export async function changeDocument(action: string, id: string) {
  const db = await readDb();
  if (action === "reject_count") {
    const c = db.stock_counts.find(
      (x) => x.id === id && x.count_status === "PENDING_APPROVAL",
    );
    if (!c) throw Error("查無待審盤點單");
    c.count_status = "CANCELLED";
  } else if (action === "toggle_product") {
    const p = db.products.find((x) => x.id === id);
    if (!p) throw Error("找不到商品");
    p.is_active = !p.is_active;
  } else if (action === "toggle_supplier") {
    const p = db.suppliers.find((x) => x.id === id);
    if (!p) throw Error("找不到供應商");
    p.supplier_status = p.supplier_status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
  } else {
    const po = db.purchase_orders.find((x) => x.id === id);
    if (
      !po ||
      (action === "send_purchase"
        ? po.order_status !== "DRAFT"
        : action === "reject_purchase"
          ? po.order_status !== "SUBMITTED"
          : !["DRAFT", "SUBMITTED"].includes(po.order_status))
    )
      throw Error("採購狀態已變更");
    po.order_status = action === "send_purchase" ? "SUBMITTED" : "CANCELLED";
  }
  await writeDb(db);
}
export async function approvePurchase(id: string) {
  const db = await readDb();
  const po = db.purchase_orders.find(
    (p) => p.id === id && p.order_status === "SUBMITTED",
  );
  if (!po) throw new Error("找不到待核准採購單");
  po.order_status = "APPROVED";
  await writeDb(db);
  return po;
}

export async function createPurchaseAndReceive(input: {
  purchase_order_id?: string;
  item_id?: string;
  manufacture_date?: string;
  batch_number?: string;
  supplier_id: string;
  store_id: string;
  employee_id: string;
  product_id: string;
  ordered_qty: number;
  unit_cost: number;
  accepted_qty: number;
  rejected_qty: number;
  expiry_date: string;
  rejection_reason: string | null;
}): Promise<{ po: PurchaseOrder; receiving: ReceivingRecord }> {
  const db = await readDb();
  const existing = input.purchase_order_id
    ? db.purchase_orders.find((p) => p.id === input.purchase_order_id)
    : undefined;
  if (
    input.purchase_order_id &&
    (!existing ||
      existing.store_id !== input.store_id ||
      !["APPROVED", "PARTIALLY_RECEIVED"].includes(existing.order_status))
  )
    throw new Error("採購單尚未核准或已結案");
  const item =
    existing &&
    db.purchase_order_items.find(
      (i) =>
        i.purchase_order_id === existing.id &&
        (input.item_id
          ? i.id === input.item_id
          : db.purchase_order_items.filter(
              (x) => x.purchase_order_id === existing.id,
            ).length === 1),
    );
  if (!existing || !item) throw Error("請選擇已核准的採購明細");
  if (existing && item)
    input = {
      ...input,
      supplier_id: existing.supplier_id,
      product_id: item.product_id,
      unit_cost: item.unit_cost,
    };
  validatePurchase(db, input);
  if (
    ![input.accepted_qty, input.rejected_qty].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    input.accepted_qty + input.rejected_qty !== input.ordered_qty
  )
    throw new Error("到貨數必須等於允收數加退貨數");
  if (input.rejected_qty > 0 && !input.rejection_reason?.trim())
    throw new Error("請填寫拒收原因");
  const dStr = todayDate();
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.expiry_date) ||
    input.expiry_date < dStr ||
    !Number.isFinite(Date.parse(input.expiry_date)) ||
    new Date(input.expiry_date).toISOString().slice(0, 10) !== input.expiry_date
  )
    throw new Error("請輸入有效且未過期的批號效期");
  const po = existing ?? addPurchase(db, input, "APPROVED");
  const poId = po.id;
  const poiId = item?.id ?? `${po.id}-1`;
  const totalReceived =
    db.receiving_records
      .filter((r) => r.purchase_order_item_id === poiId)
      .reduce((n, r) => n + r.received_qty, 0) + input.ordered_qty;
  const ordered = item?.ordered_qty ?? input.ordered_qty;
  if (totalReceived > ordered) throw new Error("累計到貨量超過訂購數量");
  po.order_status =
    totalReceived === ordered &&
    db.purchase_order_items
      .filter((i) => i.purchase_order_id === po.id && i.id !== poiId)
      .every(
        (i) =>
          db.receiving_records
            .filter((r) => r.purchase_order_item_id === i.id)
            .reduce((n, r) => n + r.received_qty, 0) === i.ordered_qty,
      )
      ? "RECEIVED"
      : "PARTIALLY_RECEIVED";

  if (
    input.manufacture_date &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(input.manufacture_date) ||
      !validDate(input.manufacture_date)||input.manufacture_date>input.expiry_date||input.manufacture_date > dStr ||
      !Number.isFinite(Date.parse(input.manufacture_date)))
  )
    throw Error("製造日期不正確");
  if (
    input.batch_number?.trim() &&
    db.product_batches.some(
      (x) =>
        x.batch_number === input.batch_number?.trim() &&
        x.product_id === input.product_id,
    )
  )
    throw Error("此商品批號已登錄，請確認是否重複驗收");
  const batchId = makeId("BATCH");
  db.product_batches.unshift({
    id: batchId,
    product_id: input.product_id,
    supplier_id: input.supplier_id,
    batch_number:
      input.batch_number?.trim() ||
      `B-${dStr.replace(/-/g, "").slice(2)}-${batchId.slice(-8)}`,
    manufacture_date: input.manufacture_date || dStr,
    expiry_date: input.expiry_date,
    unit_cost: roundMoney(input.unit_cost),
  });

  const inspectionStatus =
    input.rejected_qty === 0
      ? "PASSED"
      : input.accepted_qty === 0
        ? "REJECTED"
        : "PARTIAL_PASS";

  const receiving: ReceivingRecord = {
    id: makeId("RCV"),
    purchase_order_item_id: poiId,
    batch_id: batchId,
    employee_id: input.employee_id,
    received_at: nowTimestamp(),
    received_qty: input.ordered_qty,
    accepted_qty: input.accepted_qty,
    rejected_qty: input.rejected_qty,
    inspection_status: inspectionStatus,
    rejection_reason: input.rejected_qty > 0 ? input.rejection_reason : null,
  };
  db.receiving_records.unshift(receiving);

  if (input.accepted_qty > 0) {
    db.inventory.unshift({
      id: makeId("INV"),
      store_id: input.store_id,
      batch_id: batchId,
      storage_location: "WAREHOUSE",
      quantity: input.accepted_qty,
      updated_at: nowTimestamp(),
    });

    const acceptedAmount = roundMoney(input.accepted_qty * input.unit_cost);
    const days = Number(
      db.suppliers.find((x) => x.id === input.supplier_id)?.payment_terms,
    );
    const dueDt = new Date(
      Date.parse(dStr) + (Number.isFinite(days) ? days : 30) * 86400000,
    );
    const dueStr = dueDt.toISOString().slice(0, 10);

    // TODO [Cross-Module -> Finance]: 驗收合格後拋轉應付帳款 accounts_payable 與 PURCHASE 傳票
    createAccountsPayableInDb(db, {
      created_by: input.employee_id,
      supplier_id: input.supplier_id,
      purchase_order_id: poId,
      store_id: input.store_id,
      invoice_number: `INV-${Date.now().toString().slice(-8)}`,
      invoice_date: dStr,
      due_date: dueStr,
      invoice_amount: acceptedAmount,
    });
  }

  await writeDb(db);
  return { po, receiving };
}

export async function replenishToSalesFloor(input: {
  store_id: string;
  warehouse_inventory_id: string;
  employee_id: string;
  replenishment_qty: number;
}): Promise<ReplenishmentRecord> {
  const db = await readDb();
  if (
    !Number.isSafeInteger(input.replenishment_qty) ||
    input.replenishment_qty <= 0
  )
    throw new Error("補貨數量必須大於 0");

  const whInv = db.inventory.find(
    (x) =>
      x.id === input.warehouse_inventory_id &&
      x.store_id === input.store_id &&
      x.storage_location === "WAREHOUSE",
  );
  if (!whInv) throw new Error("找不到倉庫來源庫存 (WAREHOUSE)");
  const batch = db.product_batches.find((b) => b.id === whInv.batch_id);
  if (!batch || (batch.expiry_date && batch.expiry_date < todayDate()))
    throw new Error("此批號已過期或不存在");
  if(!db.products.some(p=>p.id===batch.product_id&&p.is_active))throw Error("商品已停用");
  if (whInv.quantity < input.replenishment_qty) {
    throw new Error(`倉庫庫存不足：目前僅剩 ${whInv.quantity}`);
  }

  whInv.quantity -= input.replenishment_qty;
  whInv.updated_at = nowTimestamp();

  const floorInv = db.inventory.find(
    (x) =>
      x.store_id === input.store_id &&
      x.batch_id === whInv.batch_id &&
      x.storage_location === "SALES_FLOOR",
  );
  if (floorInv) {
    floorInv.quantity += input.replenishment_qty;
    floorInv.updated_at = nowTimestamp();
  } else {
    db.inventory.unshift({
      id: makeId("INV"),
      store_id: input.store_id,
      batch_id: whInv.batch_id,
      storage_location: "SALES_FLOOR",
      quantity: input.replenishment_qty,
      updated_at: nowTimestamp(),
    });
  }

  const record: ReplenishmentRecord = {
    id: makeId("REP"),
    store_id: input.store_id,
    batch_id: whInv.batch_id,
    employee_id: input.employee_id,
    source_location: "WAREHOUSE",
    destination_location: "SALES_FLOOR",
    replenishment_qty: input.replenishment_qty,
    replenished_at: nowTimestamp(),
  };
  db.replenishment_records.unshift(record);
  await writeDb(db);
  return record;
}

export async function createAndApproveStockCount(input: {
  submit_only?: boolean;
  store_id: string;
  employee_id: string;
  approved_by: string;
  inventory_id: string;
  actual_qty: number;
  difference_reason: string | null;
}): Promise<StockCount> {
  const db = await readDb();
  if (!Number.isSafeInteger(input.actual_qty) || input.actual_qty < 0)
    throw new Error("實際盤點數量不可為負數");

  const inv = db.inventory.find(
    (x) => x.id === input.inventory_id && x.store_id === input.store_id,
  );
  if (!inv) throw new Error(`找不到門市庫存 ${input.inventory_id}`);

  const bookQty = inv.quantity;
  const diffQty = input.actual_qty - bookQty;
  if (diffQty && !input.difference_reason?.trim())
    throw new Error("請填寫盤點差異原因");
  const scId = makeId("SC");

  const stockCount: StockCount = {
    id: scId,
    store_id: input.store_id,
    employee_id: input.employee_id,
    count_date: todayDate(),
    count_status: "PENDING_APPROVAL",
    approved_by: null,
    approved_at: null,
  };
  db.stock_counts.unshift(stockCount);

  db.stock_count_items.unshift({
    id: `${scId}-1`,
    stock_count_id: scId,
    inventory_id: inv.id,
    book_qty: bookQty,
    actual_qty: input.actual_qty,
    difference_qty: diffQty,
    difference_reason: (input.difference_reason ?? null) as unknown as
      number | null,
  });

  if (!input.submit_only) applyCountApproval(db, stockCount, input.approved_by);
  await writeDb(db);
  return stockCount;
}

export async function approveStockCount(id: string, approvedBy: string) {
  const db = await readDb();
  const count = db.stock_counts.find((c) => c.id === id);
  if (!count) throw new Error("找不到盤點單");
  applyCountApproval(db, count, approvedBy);
  await writeDb(db);
  return count;
}

function applyCountApproval(
  db: ErpDatabase,
  count: StockCount,
  approvedBy: string,
) {
  if (count.count_status !== "PENDING_APPROVAL")
    throw new Error("盤點單不在待覆核狀態");
  if (
    !db.employees.some(
      (e) =>
        e.id === approvedBy &&
        e.store_id === count.store_id &&
        e.skills?.includes("盤點核准"),
    )
  )
    throw new Error("此操作員無盤點覆核資格");
  const items = db.stock_count_items.filter(
    (i) => i.stock_count_id === count.id,
  );
  if (items.length !== 1) throw new Error("請選擇單一項目的盤點單");
  const item = items[0];
  const inv = db.inventory.find(
    (i) => i.id === item.inventory_id && i.store_id === count.store_id,
  );
  if (!inv || inv.quantity !== item.book_qty)
    throw new Error("盤點期間庫存已異動，請重新盤點");
  const diffQty = item.difference_qty;
  const scId = count.id;
  count.count_status = "APPROVED";
  count.approved_by = approvedBy;
  count.approved_at = nowTimestamp();
  inv.quantity = item.actual_qty;
  inv.updated_at = nowTimestamp();

  if (diffQty !== 0) {
    const batch = db.product_batches.find((b) => b.id === inv.batch_id);
    const unitCost = batch?.unit_cost ?? 50;
    const diffAmount = roundMoney(Math.abs(diffQty) * unitCost);
    const isLoss = diffQty < 0;

    // TODO [Cross-Module -> Finance]: 盤點覆核通過後依 difference_qty * unit_cost 拋轉 STOCK_COUNT 傳票
    insertBalancedJournalEntryInDb(db, {
      voucher_date: todayDate(),
      accounting_period_id: getDefaultOpenPeriodId(db),
      store_id: count.store_id,
      source_type: "STOCK_COUNT",
      source_id: scId,
      description: `門市庫存盤點 ${isLoss ? "盤損" : "盤盈"} 調整 (${scId})`,
      created_by: approvedBy,
      posting_status: "POSTED",
      lines: isLoss
        ? [
            {
              account_id: "COA-5120",
              debit_amount: diffAmount,
              credit_amount: 0,
              line_description: `盤損費用 (${Math.abs(diffQty)} × ${unitCost})`,
            },
            {
              account_id: "COA-1140",
              debit_amount: 0,
              credit_amount: diffAmount,
              line_description: "調減帳面存貨成本",
            },
          ]
        : [
            {
              account_id: "COA-1140",
              debit_amount: diffAmount,
              credit_amount: 0,
              line_description: `盤盈調增存貨 (${diffQty} × ${unitCost})`,
            },
            {
              account_id: "COA-4201",
              debit_amount: 0,
              credit_amount: diffAmount,
              line_description: "盤盈收入",
            },
          ],
    });
  }
}

export async function editMaster(
  action: string,
  p: {
    id: string;
    name: string;
    category: string;
    unit: string;
    selling_price: string;
    shelf_life_days: string;
    contact_name: string;
    phone: string;
    address: string;
    payment_terms: string;
  },
) {
  const db = await readDb();
  if (!p.name.trim()) throw Error("名稱不可空白");
  if (action === "edit_product") {
    const prod = db.products.find((x) => x.id === p.id);
    if (
      !prod ||
      !p.unit.trim() ||
      !p.category.trim() ||
      !Number.isFinite(+p.selling_price) ||
      +p.selling_price <= 0 ||
      !Number.isSafeInteger(+p.shelf_life_days) ||
      +p.shelf_life_days < 1
    )
      throw Error("請檢查商品欄位");
    Object.assign(prod, {
      name: p.name.trim(),
      category: p.category.trim(),
      unit: p.unit.trim(),
      selling_price: roundMoney(+p.selling_price),
      shelf_life_days: +p.shelf_life_days,
    });
  } else {
    const sup = db.suppliers.find((x) => x.id === p.id);
    if (!sup || !Number.isSafeInteger(+p.payment_terms) || +p.payment_terms < 0)
      throw Error("請確認付款天數");
    Object.assign(sup, {
      name: p.name.trim(),
      contact_name: p.contact_name.trim(),
      address: p.address.trim(),
      phone: p.phone.trim(),
      payment_terms: +p.payment_terms,
    });
  }
  await writeDb(db);
}

export async function correctExpiry(input:{id:string;store_id:string;expiry_date:string;previous:string|null;reason:string}, marketingOnly=false){
  const db=await readDb(),b=db.product_batches.find(x=>x.id===input.id);
  if(!b||!db.inventory.some(i=>i.store_id===input.store_id&&i.batch_id===input.id&&i.quantity>0))throw Error("找不到本店批號");
  if(db.inventory.some(i=>i.batch_id===b.id&&i.store_id!==input.store_id))throw Error("跨店共用批號須先核對各店庫存");
  if(marketingOnly && b.expiry_date && input.expiry_date>b.expiry_date)
    throw Error("行銷人員不可延長有效期限，請由庫存管理人員核對包裝");
  if(b.expiry_date!==input.previous)throw Error("批號已更新，請重新載入");
  if(!validDate(input.expiry_date)||input.expiry_date===b.expiry_date||input.expiry_date<(b.manufacture_date||""))throw Error("請核對包裝上的製造日與有效日期");
  if(b.expiry_date&&b.expiry_date<todayDate()&&input.expiry_date>=todayDate())throw Error("過期批號不可重新上架");
  if(!input.reason?.trim()||input.reason.length>60)throw Error("請填寫更正原因（60 字以內）");
  b.expiry_date=input.expiry_date;
  for(const promo of db.promotions.filter(p=>p.id.startsWith("PROMO-XSG-"))){
    const [head,list]=promo.target_condition?.split("BATCHES:")??[];
    if(list)promo.target_condition=head+"BATCHES:"+list.split(",").filter(id=>id!==b.id).join(",");
  }
  await writeDb(db);
  return b;
}
