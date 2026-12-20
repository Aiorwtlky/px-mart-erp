"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { useErpData } from "@/hooks/useErpData";
import { formatNtd, getProductImage, getStoreLabel, labelZh, todayDate } from "@/lib/formatters";
import { NoticeBanner } from "@/components/layout/NoticeBanner";

export function ProductionWorkspace() {
  const { snapshot, busy, notice, clearNotice, mutate } = useErpData();

  const products = useMemo(()=>snapshot?.tables.products??[],[snapshot]);
  const suppliers = useMemo(()=>snapshot?.tables.suppliers??[],[snapshot]);
  const batches = useMemo(()=>snapshot?.tables.product_batches??[],[snapshot]);
  const inventory = useMemo(()=>snapshot?.tables.inventory??[],[snapshot]);
  const purchaseOrders = useMemo(()=>snapshot?.tables.purchase_orders??[],[snapshot]);
  const receivingRecords = useMemo(()=>snapshot?.tables.receiving_records??[],[snapshot]);
  const replenishments = useMemo(()=>snapshot?.tables.replenishment_records??[],[snapshot]);
  const stockCounts = useMemo(()=>snapshot?.tables.stock_counts??[],[snapshot]);
  const stockCountItems = useMemo(()=>snapshot?.tables.stock_count_items??[],[snapshot]);

  const [purchaseId, setPurchaseId] = useState("");
  const receivingOrders = purchaseOrders.filter(o => o.store_id === "STORE-TPE-001" && ["APPROVED", "PARTIALLY_RECEIVED"].includes(o.order_status) && snapshot?.tables.purchase_order_items.filter(i => i.purchase_order_id === o.id).length === 1);
  const [supplierId, setSupplierId] = useState("SUP-001");
  const [productId, setProductId] = useState("PROD-MK-002");
  const [orderedQty, setOrderedQty] = useState(50);
  const [acceptedQty, setAcceptedQty] = useState(48);
  const [rejectedQty, setRejectedQty] = useState(2);
  const [unitCost, setUnitCost] = useState(55);
  const [expiryDate, setExpiryDate] = useState(todayDate());
  const [rejectionReason, setRejectionReason] = useState("外箱微損退回供應商");

  const warehouseOptions = useMemo(() => {
    return inventory
      .filter((i) => i.storage_location === "WAREHOUSE" && i.quantity > 0)
      .map((inv) => {
        const batch = batches.find((b) => b.id === inv.batch_id);
        const prod = products.find((p) => p.id === batch?.product_id);
        return { inv, batch, prod };
      })
      .filter((x) => x.batch && x.prod && (!x.batch.expiry_date || x.batch.expiry_date >= todayDate()))
      .sort((a, b) => (a.batch?.expiry_date ?? "9999").localeCompare(b.batch?.expiry_date ?? "9999"));
  }, [inventory, batches, products]);

  const [whInvId, setWhInvId] = useState("");
  const [repQty, setRepQty] = useState(10);
  const activeWh = warehouseOptions.find((x) => x.inv.id === whInvId) ?? warehouseOptions[0];

  const [scInvId, setScInvId] = useState("");
  const [actualQty, setActualQty] = useState(37);
  const [diffReason, setDiffReason] = useState("現場冷藏陳列破損未即時登記");
  const activeScInv = inventory.find((i) => i.id === scInvId) ?? inventory[0];

  const [newProdName, setNewProdName] = useState("OFF COFFEE 冰美式");
  const [newProdBarcode, setNewProdBarcode] = useState("4710088991122");
  const [newProdPrice, setNewProdPrice] = useState(35);
  const [newSupName, setNewSupName] = useState("義美食品股份有限公司");
  const [newSupTaxId, setNewSupTaxId] = useState("11768704");
  const [newSupTerms, setNewSupTerms] = useState("月結30天");

  async function handlePurchaseReceive(e: React.FormEvent) {
    e.preventDefault();
    if (!purchaseId) return;
    await mutate("/api/production", {
      action: "purchase_receive",
      payload: {
        purchase_order_id: purchaseId,
        supplier_id: supplierId,
        store_id: "STORE-TPE-001",
        employee_id: "EMP-002",
        product_id: productId,
        ordered_qty: Number(orderedQty),
        unit_cost: Number(unitCost),
        accepted_qty: Number(acceptedQty),
        rejected_qty: Number(rejectedQty),
        expiry_date: expiryDate || todayDate(),
        rejection_reason: rejectedQty > 0 ? rejectionReason : null,
      },
    });
  }

  async function handleReplenish(e: React.FormEvent) {
    e.preventDefault();
    if (!activeWh) return;
    await mutate("/api/production", {
      action: "replenish",
      payload: {
        store_id: activeWh.inv.store_id,
        warehouse_inventory_id: activeWh.inv.id,
        employee_id: "EMP-003",
        replenishment_qty: Number(repQty),
      },
    });
  }

  async function handleStockCount(e: React.FormEvent) {
    e.preventDefault();
    if (!activeScInv) return;
    await mutate("/api/production", {
      action: "stock_count",
      payload: {
        store_id: activeScInv.store_id,
        employee_id: "EMP-002",
        approved_by: "EMP-001",
        submit_only: true,
        inventory_id: activeScInv.id,
        actual_qty: Number(actualQty),
        difference_reason: diffReason || null,
      },
    });
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-[4.2%]">
      <NoticeBanner notice={notice} onClose={clearNotice} />

      <div className="mb-7 rounded-2xl border-[1.5px] border-px-ink bg-px-mint p-6 shadow-brutal">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="px-section-label font-bold text-px-ink/80">
              SUPPLY CHAIN & INVENTORY
            </span>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              生產、供應鏈與庫存管理（採購驗收 · 補貨 · 盤點）
            </h1>
            <p className="mt-1.5 text-sm text-neutral-800">
              依商品批號效期控管倉庫與賣場雙儲位，採購驗收後自動建立應付貨款，盤點差異同步拋轉帳務調整。
            </p>
          </div>
          <div className="flex gap-2">
            <span className="rounded-full border border-px-ink bg-white px-3 py-1 text-xs font-bold">
              總庫存 {snapshot?.kpis.total_inventory_units ?? 0} 件
            </span>
            <span className="rounded-full border border-px-ink bg-white px-3 py-1 text-xs font-bold text-px-navy">
              存貨成本 {formatNtd(snapshot?.kpis.total_inventory_cost_value ?? 0)}
            </span>
          </div>
        </div>
      </div>

      {/* Inventory & Batches Table */}
      <section className="px-card mb-8 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-px-ink bg-px-paper px-5 py-3.5">
          <div>
            <span className="px-section-label text-px-navy font-bold">01 / FEFO INVENTORY & BATCHES</span>
            <h2 className="text-lg font-bold">批號效期與門市庫存分佈</h2>
          </div>
          <span className="text-xs font-medium text-neutral-600">依先到期先出原則管理</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-px-ink/30 bg-px-ice/60">
              <tr>
                <th className="px-4 py-2.5">商品</th>
                <th className="px-4 py-2.5">批號 / 門市</th>
                <th className="px-4 py-2.5">儲位</th>
                <th className="px-4 py-2.5">有效期限</th>
                <th className="px-4 py-2.5 text-right">進貨單價</th>
                <th className="px-4 py-2.5 text-right">庫存數量</th>
                <th className="px-4 py-2.5 text-right">存貨金額</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {inventory.map((inv) => {
                const batch = batches.find((b) => b.id === inv.batch_id);
                const prod = products.find((p) => p.id === batch?.product_id);
                return (
                  <tr key={inv.id} className="hover:bg-px-paper/50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {prod && (
                          <Image
                            src={getProductImage(prod.id,prod.name)}
                            alt={prod.name}
                            width={34}
                            height={34}
                            className="h-8 w-8 rounded border border-px-ink object-contain"
                          />
                        )}
                        <div>
                          <div className="font-bold">{prod?.name ?? batch?.product_id}</div>
                          <div className="text-[11px] text-neutral-500">
                            {prod ? labelZh(prod.storage_type) : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold">{batch?.batch_number}</div>
                      <div className="text-[11px] text-neutral-500">{getStoreLabel(inv.store_id)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border border-px-ink px-2.5 py-0.5 text-[10px] font-bold ${
                          inv.storage_location === "SALES_FLOOR" ? "bg-px-sky" : "bg-px-yellow"
                        }`}
                      >
                        {labelZh(inv.storage_location)}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">{batch?.expiry_date}</td>
                    <td className="px-4 py-3 text-right">{formatNtd(batch?.unit_cost ?? 0)}</td>
                    <td className="px-4 py-3 text-right font-bold">{inv.quantity}</td>
                    <td className="px-4 py-3 text-right font-bold text-px-navy">
                      {formatNtd((batch?.unit_cost ?? 0) * inv.quantity)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Three Operational Actions */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="px-card p-5">
          <div className="px-section-label text-px-navy font-bold">02 / PROCURE TO RECEIVE</div>
          <h3 className="mt-1 text-lg font-bold">採購到貨驗收</h3>
          <form onSubmit={handlePurchaseReceive} className="mt-4 space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-bold">供應商</label>
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="px-input">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.payment_terms})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">採購商品</label>
              <select value={productId} onChange={(e) => setProductId(e.target.value)} className="px-input">
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <button type="button" disabled={busy} className="px-btn px-btn-dark w-full" onClick={() => void mutate("/api/production", { action: "submit_purchase", payload: { supplier_id: supplierId, store_id: "STORE-TPE-001", employee_id: "EMP-002", product_id: productId, ordered_qty: orderedQty, unit_cost: unitCost } })}>送出採購單（使用下方數量與單價）</button>
            {purchaseOrders.filter(o => o.store_id === "STORE-TPE-001" && o.order_status === "SUBMITTED").map(o => (
              <button key={o.id} type="button" disabled={busy} className="px-btn w-full" onClick={() => void mutate("/api/production", { action: "approve_purchase", payload: { id: o.id } })}>核准採購 {o.id}</button>
            ))}
            <label className="block font-bold">已核准採購單
              <select value={purchaseId} onChange={e => setPurchaseId(e.target.value)} className="px-input">
                <option value="">請選擇待驗收採購單</option>
                {receivingOrders.map(o => {
                  const item = snapshot!.tables.purchase_order_items.find(i => i.purchase_order_id === o.id)!;
                  const arrived = receivingRecords.filter(r => r.purchase_order_item_id === item.id).reduce((sum,r) => sum + r.received_qty, 0);
                  return <option key={o.id} value={o.id}>{products.find(p => p.id === item.product_id)?.name} · {o.id} · 尚欠 {item.ordered_qty - arrived} 件</option>;
                })}
              </select>
            </label>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block font-bold">訂購／本次到貨數</label>
                <input type="number" min={1} value={orderedQty} onChange={(e) => setOrderedQty(Number(e.target.value))} className="px-input" />
              </div>
              <div>
                <label className="mb-1 block font-bold">允收數</label>
                <input type="number" min={0} value={acceptedQty} onChange={(e) => setAcceptedQty(Number(e.target.value))} className="px-input" />
              </div>
              <div>
                <label className="mb-1 block font-bold">退貨數</label>
                <input type="number" min={0} value={rejectedQty} onChange={(e) => setRejectedQty(Number(e.target.value))} className="px-input" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-bold">進貨單價 (NT$)</label>
                <input type="number" min={1} value={unitCost} onChange={(e) => setUnitCost(Number(e.target.value))} className="px-input" />
              </div>
              <div>
                <label className="mb-1 block font-bold">批號效期</label>
                <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="px-input" />
              </div>
            </div>
            {rejectedQty > 0 && (
              <div>
                <label className="mb-1 block font-bold">退貨原因</label>
                <input type="text" value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} className="px-input" />
              </div>
            )}
            <button type="submit" disabled={busy || !receivingOrders.some(o => o.id === purchaseId)} className="px-btn px-btn-navy w-full">
              完成驗收並立應付貨款 ↗︎
            </button>
          </form>
        </section>

        <section className="px-card p-5">
          <div className="px-section-label text-px-navy font-bold">03 / REPLENISHMENT</div>
          <h3 className="mt-1 text-lg font-bold">倉庫 → 賣場陳列補貨</h3>
          <form onSubmit={handleReplenish} className="mt-4 space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-bold">選擇倉庫來源批號</label>
              <select value={activeWh?.inv.id ?? ""} onChange={(e) => setWhInvId(e.target.value)} className="px-input">
                {warehouseOptions.map(({ inv, batch, prod }) => (
                  <option key={inv.id} value={inv.id}>
                    {prod!.name} · {batch!.batch_number} · 倉庫餘 {inv.quantity}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">補貨數量</label>
              <input
                type="number"
                min={1}
                max={activeWh?.inv.quantity ?? 100}
                value={repQty}
                onChange={(e) => setRepQty(Number(e.target.value))}
                className="px-input"
              />
            </div>
            <button type="submit" disabled={busy || !activeWh} className="px-btn px-btn-dark w-full">
              調撥至賣場陳列架 →
            </button>
          </form>

          <div className="mt-5 border-t border-neutral-200 pt-3 text-xs">
            <div className="font-bold">最近補貨紀錄（共 {replenishments.length} 筆）</div>
            <div className="mt-2 space-y-1.5">
              {replenishments.slice(0, 3).map((r) => (
                <div key={r.id} className="flex justify-between rounded bg-px-paper px-2.5 py-1.5 font-mono text-[11px]">
                  <span>{r.batch_id}</span>
                  <span>+{r.replenishment_qty} 件</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="px-card p-5">
          <div className="px-section-label text-px-navy font-bold">04 / STOCK COUNT</div>
          <h3 className="mt-1 text-lg font-bold">門市庫存盤點覆核</h3>
          <form onSubmit={handleStockCount} className="mt-4 space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-bold">盤點庫存項目</label>
              <select value={activeScInv?.id ?? ""} onChange={(e) => setScInvId(e.target.value)} className="px-input">
                {inventory.map((inv) => {
                  const batch = batches.find((b) => b.id === inv.batch_id);
                  const prod = products.find((p) => p.id === batch?.product_id);
                  return (
                    <option key={inv.id} value={inv.id}>
                      [{labelZh(inv.storage_location)}] {prod?.name} · 帳面 {inv.quantity}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-bold">帳面數量</label>
                <div className="px-input bg-px-paper font-bold">{activeScInv?.quantity ?? 0}</div>
              </div>
              <div>
                <label className="mb-1 block font-bold">實盤數量</label>
                <input type="number" min={0} value={actualQty} onChange={(e) => setActualQty(Number(e.target.value))} className="px-input" />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-bold">差異原因說明</label>
              <input type="text" value={diffReason} onChange={(e) => setDiffReason(e.target.value)} className="px-input" />
            </div>
            <button type="submit" disabled={busy || !activeScInv} className="px-btn bg-px-yellow w-full">
              送出盤點覆核
            </button>
          </form>

          <div className="mt-5 border-t border-neutral-200 pt-3 text-xs">
            {stockCounts.filter(c => c.count_status === "PENDING_APPROVAL").map(c => <button key={c.id} disabled={busy} className="px-btn" onClick={() => void mutate("/api/production", { action: "approve_count", payload: { id: c.id, approved_by: "EMP-001" } })}>覆核 {c.id}</button>)}
            <div className="font-bold">最近採購與盤點（{purchaseOrders.length} 採購 / {stockCounts.length} 盤點）</div>
            <div className="mt-2 space-y-1.5">
              {receivingRecords.slice(0, 2).map((rv) => (
                <div key={rv.id} className="flex justify-between rounded bg-px-paper px-2.5 py-1.5 font-mono text-[11px]">
                  <span>驗收 {rv.id}</span>
                  <span>允收 {rv.accepted_qty}/{rv.received_qty}</span>
                </div>
              ))}
              {stockCountItems.slice(0, 2).map((sci) => (
                <div key={sci.id} className="flex justify-between rounded bg-px-blush px-2.5 py-1.5 font-mono text-[11px]">
                  <span>盤點 {sci.stock_count_id}</span>
                  <span>差異 {sci.difference_qty}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Master Data */}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="px-card p-5">
          <div className="px-section-label text-px-navy font-bold">05 / MERCHANDISE CATALOG</div>
          <h3 className="mt-1 text-lg font-bold">商品主檔管理（共 {products.length} 項）</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate("/api/production", {
                action: "create_product",
                payload: {
                  barcode: newProdBarcode,
                  name: newProdName,
                  category: "生鮮即食",
                  unit: "杯",
                  storage_type: "CHILLED",
                  shelf_life_days: 3,
                  selling_price: Number(newProdPrice),
                },
              });
            }}
            className="mt-3 grid grid-cols-[1fr_130px_80px_70px] gap-2 text-xs"
          >
            <input type="text" value={newProdName} onChange={(e) => setNewProdName(e.target.value)} placeholder="商品名稱" className="px-input" />
            <input type="text" value={newProdBarcode} onChange={(e) => setNewProdBarcode(e.target.value)} placeholder="條碼" className="px-input" />
            <input type="number" min={1} value={newProdPrice} onChange={(e) => setNewProdPrice(Number(e.target.value))} placeholder="售價" className="px-input" />
            <button type="submit" disabled={busy} className="rounded-lg border border-px-ink bg-px-navy font-bold text-white">
              新增
            </button>
          </form>
        </section>

        <section className="px-card p-5">
          <div className="px-section-label text-px-navy font-bold">06 / SUPPLIERS DIRECTORY</div>
          <h3 className="mt-1 text-lg font-bold">合作供應商名冊（共 {suppliers.length} 家）</h3>
          <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
            {suppliers.map((s) => (
              <span key={s.id} className="rounded-full border border-px-ink bg-px-paper px-3 py-1 font-semibold">
                {s.name} · {s.payment_terms}
              </span>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate("/api/production", {
                action: "create_supplier",
                payload: {
                  name: newSupName,
                  tax_id: newSupTaxId,
                  contact_name: "陳專員",
                  phone: "02-2351-9211",
                  address: "台北市大安區信義路二段",
                  payment_terms: newSupTerms,
                },
              });
            }}
            className="mt-3 grid grid-cols-[1fr_110px_100px_70px] gap-2 text-xs"
          >
            <input type="text" value={newSupName} onChange={(e) => setNewSupName(e.target.value)} placeholder="供應商名稱" className="px-input" />
            <input type="text" value={newSupTaxId} onChange={(e) => setNewSupTaxId(e.target.value)} placeholder="統一編號" className="px-input" />
            <input type="text" value={newSupTerms} onChange={(e) => setNewSupTerms(e.target.value)} placeholder="月結條件" className="px-input" />
            <button type="submit" disabled={busy} className="rounded-lg border border-px-ink bg-px-dark font-bold text-white">
              新增
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
