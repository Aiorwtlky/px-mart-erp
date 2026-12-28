import {activeAt,bestPrice,hoursLeft,tierFor,validDate,xsgFor} from "@/lib/pricing";
import { readDb, writeDb } from "@/lib/db";
import { makeId, nowTimestamp, roundMoney, todayDate } from "@/lib/formatters";
import {
  getDefaultOpenPeriodId,
  insertBalancedJournalEntryInDb,
  recordSalesPaymentInDb,
} from "@/services/finance.service";
import type {
  Promotion,
  PromotionPromoType,
  ReplenishmentRecord,
  SalesOrder,
  SalesOrderChannel,
  SalesOrderItem,
  SalesPaymentPaymentMethod,
  ScrapRecord,
} from "@/types/erp";

function parseTaggedBatches(targetCondition: string | null): string[] {
  if (!targetCondition) return [];
  const match = targetCondition.match(/BATCHES:([^;]+)/);
  if (!match || !match[1]) return [];
  return match[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function createPromotion(input: {
  name: string;
  promo_type: PromotionPromoType;
  discount_value: number;
  target_condition: string;
  start_date: string;
  end_date: string;
}): Promise<Promotion> {
  const db = await readDb();
  const start=input.start_date.slice(0,10),end=input.end_date.slice(0,10);
  if(!input.name.trim()||input.name.length>80||!validDate(start)||!validDate(end)||start>end||end<todayDate())throw Error("請確認活動名稱與起訖日期");
  input.start_date=start+" 00:00:00";input.end_date=end+" 23:59:59";
  const value=input.discount_value;
  if(input.promo_type==="POINTS_MULTIPLIER"){
    if(!Number.isSafeInteger(value)||value<2||value>20||!/^MIN_SPEND:[1-9][0-9]*;MEMBER_ONLY:true$/.test(input.target_condition))throw Error("請確認贈點門檻與倍數");
  }else{
    const [product,rule,...extra]=input.target_condition.split(";");
    if(extra.length||!db.products.some(p=>p.is_active&&product==="PRODUCT:"+p.id))throw Error("請選擇上架中的商品");
    if(!Number.isFinite(value)||value<=0||value>=1||!(input.promo_type==="BOGO"&&rule==="RULE:BOGO"&&value===0.5||input.promo_type==="DISCOUNT_RATE"&&(rule==="RULE:RATE"||rule==="RULE:SECOND_ITEM_RATE"||rule==="RULE:SECOND_ITEM_50_OFF"&&value===0.5)))throw Error("折扣方式或折數不正確");
  }
  const promo: Promotion = {
    id: makeId("PROMO"),
    name: input.name,
    promo_type: input.promo_type,
    discount_value: input.discount_value,
    target_condition: input.target_condition,
    start_date: input.start_date,
    end_date: input.end_date,
    is_active: true,
  };
  db.promotions.unshift(promo);
  await writeDb(db);
  return promo;
}

export async function togglePromotionActive(id: string): Promise<Promotion> {
  const db = await readDb();
  const promo = db.promotions.find((p) => p.id === id);
  if (!promo) throw new Error(`找不到促銷活動 ${id}`);
  promo.is_active = !promo.is_active;
  await writeDb(db);
  return promo;
}

/**
 * 全聯「惜食光」一鍵貼標（更新 PROMO-XSG-60 / PROMO-XSG-80 的 target_condition 批號清單）
 */
export async function applyXsgNearExpiryTags(input: {
  store_id:string; batch_ids: string[];
  discount_rate: 0.6 | 0.8;
}): Promise<Promotion> {
  const db = await readDb();
  if (!input.batch_ids.length) {
    throw new Error("請選擇至少一個即期生鮮批號套用惜食光標籤");
  }

  if(![0.6,0.8].includes(input.discount_rate))throw Error("折數不正確");
  for(const id of input.batch_ids){
    const batch=db.product_batches.find(b=>b.id===id),product=db.products.find(p=>p.id===batch?.product_id);
    if(!batch||!product||!db.inventory.some(i=>i.store_id===input.store_id&&i.batch_id===id&&i.quantity>0&&i.storage_location==="SALES_FLOOR")||tierFor(hoursLeft(batch.expiry_date,nowTimestamp()),product)!=="XSG_"+input.discount_rate*100)throw Error("請依賣場批號的實際效期貼標");
  }
  const targetId = input.discount_rate === 0.6 ? "PROMO-XSG-60" : "PROMO-XSG-80";
  const otherId = input.discount_rate === 0.6 ? "PROMO-XSG-80" : "PROMO-XSG-60";
  const prefix =
    input.discount_rate === 0.6 ? "NEAR_EXPIRY_LTE_8H" : "NEAR_EXPIRY_8_TO_24H";

  let promo = db.promotions.find((p) => p.id === targetId);
  if (!promo) {
    promo = {
      id: targetId,
      name:
        input.discount_rate === 0.6
          ? "惜食光6折（當日16:00後即期品）"
          : "惜食光8折（24小時內即期品）",
      promo_type: "DISCOUNT_RATE",
      discount_value: input.discount_rate,
      target_condition: `${prefix};BATCHES:`,
      start_date: todayDate()+" 00:00:00",
      end_date: todayDate()+" 23:59:59",
      is_active: true,
    };
    db.promotions.unshift(promo);
  }

  const merged = new Set(parseTaggedBatches(promo.target_condition));
  for (const bid of input.batch_ids) merged.add(bid);
  promo.target_condition = `${prefix};BATCHES:${Array.from(merged).join(",")}`;
  promo.start_date=todayDate()+" 00:00:00";promo.end_date=todayDate()+" 23:59:59";
  promo.is_active = true;

  const otherPromo = db.promotions.find((p) => p.id === otherId);
  if (otherPromo) {
    const remaining = parseTaggedBatches(otherPromo.target_condition).filter(
      (b) => !input.batch_ids.includes(b)
    );
    const otherPrefix =
      otherId === "PROMO-XSG-60" ? "NEAR_EXPIRY_LTE_8H" : "NEAR_EXPIRY_8_TO_24H";
    otherPromo.target_condition =
      remaining.length > 0
        ? `${otherPrefix};BATCHES:${remaining.join(",")}`
        : otherPrefix+";BATCHES:";
  }

  await writeDb(db);
  return promo;
}

/**
 * 門市向總倉申請要貨與上架（依 FEFO / FIFO 先到期先出原則自動跨批號配量）
 */
export async function requestFefoReplenishment(input: {
  store_id: string;
  product_id: string;
  requested_qty: number;
  employee_id: string;
  reference_date?: string;
}): Promise<ReplenishmentRecord[]> {
  const db = await readDb();
  const reqQty = Math.floor(Number(input.requested_qty));
  if(!db.products.some(p=>p.id===input.product_id&&p.is_active))throw Error("商品已停用");
  if (!Number.isSafeInteger(reqQty)||reqQty <= 0) throw new Error("申請調撥數量必須大於 0");

  const refDate = todayDate();
  const prodBatchMap = new Map(
    db.product_batches
      .filter((b) => b.product_id === input.product_id)
      .map((b) => [b.id, b])
  );

  // Filter WAREHOUSE inventory with quantity > 0 and NOT expired, sorted by earliest expiry_date (FEFO)
  const candidates = db.inventory
    .filter(
      (inv) =>
        inv.store_id === input.store_id &&
        inv.storage_location === "WAREHOUSE" &&
        inv.quantity > 0 &&
        prodBatchMap.has(inv.batch_id)
    )
    .map((inv) => ({ inv, batch: prodBatchMap.get(inv.batch_id)! }))
    .filter(({ batch }) => !batch.expiry_date || batch.expiry_date >= refDate)
    .sort((a, b) =>
      (a.batch.expiry_date ?? "9999-12-31").localeCompare(
        b.batch.expiry_date ?? "9999-12-31"
      )
    );

  const totalAvail = candidates.reduce((s, c) => s + c.inv.quantity, 0);
  if (totalAvail < reqQty) {
    throw new Error(
      `門市倉庫未過期可調撥庫存不足（申請 ${reqQty}，倉庫可用 ${totalAvail}）`
    );
  }

  let remaining = reqQty;
  const ts = nowTimestamp();
  const created: ReplenishmentRecord[] = [];

  // TODO [Cross-Module -> Production]: 實際部署時呼叫生產模組補貨 API，依 FEFO 扣減 WAREHOUSE 並累加 SALES_FLOOR
  for (const { inv: whInv, batch } of candidates) {
    if (remaining <= 0) break;
    const alloc = Math.min(whInv.quantity, remaining);
    whInv.quantity -= alloc;
    whInv.updated_at = ts;

    const sfInv = db.inventory.find(
      (i) =>
        i.store_id === input.store_id &&
        i.batch_id === batch.id &&
        i.storage_location === "SALES_FLOOR"
    );
    if (sfInv) {
      sfInv.quantity += alloc;
      sfInv.updated_at = ts;
    } else {
      db.inventory.unshift({
        id: makeId("INV"),
        store_id: input.store_id,
        batch_id: batch.id,
        storage_location: "SALES_FLOOR",
        quantity: alloc,
        updated_at: ts,
      });
    }

    const rep: ReplenishmentRecord = {
      id: makeId("REP"),
      store_id: input.store_id,
      batch_id: batch.id,
      employee_id: input.employee_id,
      source_location: "WAREHOUSE",
      destination_location: "SALES_FLOOR",
      replenishment_qty: alloc,
      replenished_at: ts,
    };
    db.replenishment_records.unshift(rep);
    created.push(rep);
    remaining -= alloc;
  }

  await writeDb(db);
  return created;
}

export async function checkoutSalesOrder(input: {
  employee_id: string;
  store_id: string;
  channel: SalesOrderChannel;
  member_id: string | null;
  payment_method: SalesPaymentPaymentMethod;
  quoted_total?:number;
  reference_date?: string;
  items: Array<{
    inventory_id: string;
    quantity: number;
    applied_promo_id: string | null;
  }>;
}): Promise<{ order: SalesOrder; items: SalesOrderItem[] }> {
  const db = await readDb();
  if (input.items.length === 0) throw new Error("結帳購物車不可為空");

  if(new Set(input.items.map(i=>i.inventory_id)).size!==input.items.length)throw Error("請合併相同批號的數量");
  const clock=nowTimestamp(),eligible=db.promotions.filter(p=>activeAt(p,clock));
  const orderId = makeId("ORD");
  const refDate = todayDate();
  let subtotalAmount = 0;
  let finalAmount = 0;

  const orderItems: SalesOrderItem[] = [];

  for (let i = 0; i < input.items.length; i++) {
    const reqItem = input.items[i];
    if (!Number.isSafeInteger(reqItem.quantity)||reqItem.quantity <= 0) throw new Error("購買數量必須大於 0");

    const inv = db.inventory.find(
      (x) => x.id === reqItem.inventory_id && x.store_id === input.store_id
    );
    if (!inv || inv.storage_location!=="SALES_FLOOR") throw new Error(`找不到門市庫存 ${reqItem.inventory_id}`);
    if (inv.quantity < reqItem.quantity) {
      throw new Error(
        `庫存不足：目前僅剩 ${inv.quantity}，不可超賣（禁止負庫存）`
      );
    }

    const batch = db.product_batches.find((b) => b.id === inv.batch_id);
    if (!batch) throw new Error(`找不到批號 ${inv.batch_id}`);

    if (batch.expiry_date && batch.expiry_date < refDate) {
      throw new Error(
        `批號 ${batch.batch_number} 已於 ${batch.expiry_date} 過期！POS 禁止結帳，請改走商品報廢單 (scrap_records)`
      );
    }

    const product = db.products.find((p) => p.id === batch.product_id);
    if (!product) throw new Error(`找不到商品 ${batch.product_id}`);

    const lineOrig = roundMoney(product.selling_price * reqItem.quantity);
    if(!product.is_active)throw Error("商品已停用");
    const tier=tierFor(hoursLeft(batch.expiry_date,clock),product);
    const best=bestPrice(product,reqItem.quantity,eligible,xsgFor(batch.id,tier,eligible));
    const lineDiscount=best?.disc??0,appliedPromoId=best?.id??null;
    if((reqItem.applied_promo_id??null)!==appliedPromoId)throw Error("優惠已異動，請重新整理確認售價");
    const lineFinal = roundMoney(lineOrig - lineDiscount);
    const unitPrice = roundMoney(lineFinal / reqItem.quantity);
    subtotalAmount = roundMoney(subtotalAmount + lineOrig);
    finalAmount = roundMoney(finalAmount + lineFinal);

    orderItems.push({
      id: `${orderId}-${i + 1}`,
      order_id: orderId,
      product_id: product.id,
      batch_id: batch.id,
      quantity: reqItem.quantity,
      unit_price: unitPrice,
      applied_promo_id: appliedPromoId,
    });

    // TODO [Cross-Module -> Production]: 扣減 inventory.quantity
    inv.quantity -= reqItem.quantity;
    inv.updated_at = nowTimestamp();
  }

  if(!["CASH","CREDIT_CARD","PX_PAY","E_PAYMENT"].includes(input.payment_method))throw Error("付款方式不正確");
  if(input.quoted_total!==undefined&&input.quoted_total!==finalAmount)throw Error("商品售價已更新，請重新確認金額");
  const discountAmount = roundMoney(subtotalAmount - finalAmount);

  // Welfare points calculation (respecting MIN_SPEND if specified in target_condition)
  let pointsMultiplier = 1;
  if (input.member_id && finalAmount >= 100) {
    const ptsPromos = eligible
      .filter((p) => p.is_active && p.promo_type === "POINTS_MULTIPLIER")
      .filter((p) => {
        const match = (p.target_condition ?? "").match(/MIN_SPEND:(\d+)/);
        const minSpend = match ? Number(match[1]) : 0;
        return finalAmount >= minSpend;
      })
      .sort((a, b) => b.discount_value - a.discount_value);
    if (ptsPromos[0]) pointsMultiplier = ptsPromos[0].discount_value;
  }

  const earnedPoints = input.member_id
    ? Math.floor(finalAmount / 100) * 3 * pointsMultiplier
    : 0;

  const order: SalesOrder = {
    id: orderId,
    store_id: input.store_id,
    channel: input.channel,
    member_id: input.member_id || null,
    subtotal_amount: subtotalAmount,
    discount_amount: discountAmount,
    final_amount: finalAmount,
    earned_points: Math.round(earnedPoints),
    created_at: nowTimestamp(),
  };

  db.sales_orders.unshift(order);
  db.sales_order_items.push(...orderItems);

  // TODO [Cross-Module -> Finance]: 建立 sales_payments 與 SALES 傳票
  // TODO [Cross-Module -> HR]: 非同步推送門市時段單量 (store_id, created_at) 供 work_schedules 尖峰排班參考
  recordSalesPaymentInDb(db, {
    created_by: input.employee_id,
    order_id: order.id,
    store_id: order.store_id,
    payment_method: input.payment_method,
    transaction_type: "PAYMENT",
    amount: order.final_amount,
  });

  await writeDb(db);
  return { order, items: orderItems };
}

export async function createScrapRecord(input: {
  employee_id: string;
  store_id: string;
  inventory_id: string;
  scrap_qty: number;
  reason: string;
}): Promise<ScrapRecord> {
  const db = await readDb();
  if (!Number.isSafeInteger(input.scrap_qty)||input.scrap_qty <= 0) throw new Error("報廢數量必須大於 0");

  const inv = db.inventory.find(
    (x) => x.id === input.inventory_id && x.store_id === input.store_id
  );
  if (!inv) throw new Error(`找不到門市庫存 ${input.inventory_id}`);
  if (inv.quantity < input.scrap_qty) {
    throw new Error(`庫存不足：現有 ${inv.quantity}，不可大於庫存報廢`);
  }

  const batch = db.product_batches.find((b) => b.id === inv.batch_id);
  if (!batch) throw new Error(`找不到批號 ${inv.batch_id}`);

  const costLoss = roundMoney(input.scrap_qty * batch.unit_cost);
  const scrap: ScrapRecord = {
    id: makeId("SCRAP"),
    store_id: input.store_id,
    product_id: batch.product_id,
    batch_id: batch.id,
    scrap_qty: input.scrap_qty,
    cost_loss: costLoss,
    reason: input.reason,
    created_at: nowTimestamp(),
  };
  db.scrap_records.unshift(scrap);

  // TODO [Cross-Module -> Production]: 扣減 inventory.quantity
  inv.quantity -= input.scrap_qty;
  inv.updated_at = nowTimestamp();

  // TODO [Cross-Module -> Finance]: 拋轉報廢成本損失至 journal_entries (source_type='SCRAP')
  insertBalancedJournalEntryInDb(db, {
    voucher_date: todayDate(),
    accounting_period_id: getDefaultOpenPeriodId(db),
    store_id: scrap.store_id,
    source_type: "SCRAP",
    source_id: scrap.id,
    description: `商品報廢損失 (${scrap.reason})`,
    created_by: input.employee_id,
    posting_status: "POSTED",
    lines: [
      {
        account_id: "COA-5120",
        debit_amount: costLoss,
        credit_amount: 0,
        line_description: `存貨報廢損失 (${input.scrap_qty} × 進價${batch.unit_cost})`,
      },
      {
        account_id: "COA-1140",
        debit_amount: 0,
        credit_amount: costLoss,
        line_description: "沖減生鮮存貨成本",
      },
    ],
  });

  await writeDb(db);
  return scrap;
}
