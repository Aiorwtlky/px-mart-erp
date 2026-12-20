"use client";

import { useUser } from "@/components/Session";
import { useEffect, useMemo, useState } from "react";
import { useErpData } from "@/hooks/useErpData";
import {
  formatNtd,
  getStoreLabel,
  labelZh,
  roundMoney,
  todayDate,
} from "@/lib/formatters";
import { NoticeBanner } from "@/components/layout/NoticeBanner";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ProductionSubNav } from "@/components/production/ProductionSubNav";

export default function ProductionOperationsPage() {
  const u = useUser();
  const { snapshot, busy, notice, clearNotice, mutate } = useErpData();

  const products = useMemo(()=>snapshot?.tables.products??[],[snapshot]);
  const batches = useMemo(()=>snapshot?.tables.product_batches??[],[snapshot]);
  const inventory = useMemo(()=>snapshot?.tables.inventory??[],[snapshot]);
  const replenishments = useMemo(()=>snapshot?.tables.replenishment_records??[],[snapshot]);
  const stockCounts = useMemo(()=>snapshot?.tables.stock_counts??[],[snapshot]);
  const stockCountItems = useMemo(()=>snapshot?.tables.stock_count_items??[],[snapshot]);

  // PR #3: Exclude expired batches and sort FEFO by expiry_date
  const warehouseOptions = useMemo(() => {
    const today = todayDate();
    return inventory
      .filter((i) => i.storage_location === "WAREHOUSE" && i.quantity > 0)
      .map((inv) => {
        const batch = batches.find((b) => b.id === inv.batch_id);
        const prod = products.find((p) => p.id === batch?.product_id);
        return { inv, batch, prod };
      })
      .filter(
        (x) =>
          x.batch &&
          x.prod &&
          (!x.batch.expiry_date || x.batch.expiry_date >= today),
      )
      .sort((a, b) =>
        (a.batch?.expiry_date ?? "9999").localeCompare(
          b.batch?.expiry_date ?? "9999",
        ),
      );
  }, [inventory, batches, products]);

  const [whInvId, setWhInvId] = useState("");
  const [repQty, setRepQty] = useState(1);
  const [confirmRepOpen, setConfirmRepOpen] = useState(false);
  const activeWh =
    warehouseOptions.find((x) => x.inv.id === whInvId) ?? warehouseOptions[0];

  const [scInvId, setScInvId] = useState("");
  const [actualQty, setActualQty] = useState(0);
  const [diffReason, setDiffReason] = useState("");
  const [confirmScOpen, setConfirmScOpen] = useState(false);
  const [approveScId, setApproveScId] = useState<string | null>(null);

  const activeScInv = inventory.find((i) => i.id === scInvId) ?? inventory[0];
  useEffect(() => {
    setActualQty(activeScInv?.quantity ?? 0);
    setDiffReason("");
  }, [activeScInv?.id, activeScInv?.quantity]);
  const activeScBatch = batches.find((b) => b.id === activeScInv?.batch_id);
  const activeScProd = products.find((p) => p.id === activeScBatch?.product_id);
  const scDiff = actualQty - (activeScInv?.quantity ?? 0);
  const scDiffValue = roundMoney(
    Math.abs(scDiff) * (activeScBatch?.unit_cost ?? 0),
  );
  const approveScTarget = stockCounts.find((c) => c.id === approveScId);

  async function submitReplenish() {
    if (!activeWh) return;
    const ok = await mutate("/api/production", {
      action: "replenish",
      payload: {
        store_id: activeWh.inv.store_id,
        warehouse_inventory_id: activeWh.inv.id,
        employee_id: u.emp,
        replenishment_qty: Number(repQty),
      },
    });
    if (ok) setConfirmRepOpen(false);
  }

  // PR #3: submit_only: true -> PENDING_APPROVAL, then manager approves via approve_count
  async function submitStockCount() {
    if (!activeScInv) return;
    const ok = await mutate("/api/production", {
      action: "stock_count",
      payload: {
        store_id: activeScInv.store_id,
        employee_id: u.emp,
        approved_by: u.emp,
        submit_only: true,
        inventory_id: activeScInv.id,
        actual_qty: Number(actualQty),
        difference_reason: diffReason || null,
      },
    });
    if (ok) setConfirmScOpen(false);
  }

  async function confirmApproveStockCount() {
    if (!approveScTarget) return;
    const ok = await mutate("/api/production", {
      action: "approve_count",
      payload: {
        id: approveScTarget.id,
        approved_by: u.emp,
      },
    });
    if (ok) setApproveScId(null);
  }

  return (
    <div>
      <NoticeBanner notice={notice} onClose={clearNotice} />
      <PageHeader
        title="補貨調撥與庫存盤點"
        description="執行門市倉庫至賣場陳列架先到期先出補貨，以及門市定期庫存盤點送審與主管覆核調帳。"
      />
      <ProductionSubNav />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Replenishment */}
        <section className="px-card min-w-0 p-5 sm:p-6">
          <h2 className="text-base font-bold text-slate-900">
            倉庫至賣場補貨調撥
          </h2>
          <p className="mt-1 text-xs text-slate-500">按效期排序，排除過期批號。調撥量不可超過倉庫庫存。</p>

          {activeWh && repQty <= activeWh.inv.quantity && (
            <p className="my-3 text-sm ink">
              補貨後倉庫 {activeWh.inv.quantity - repQty} 件　賣場{" "}
              {(inventory.find(
                (i) =>
                  i.batch_id === activeWh.inv.batch_id &&
                  i.storage_location === "SALES_FLOOR",
              )?.quantity ?? 0) + repQty}{" "}
              件
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmRepOpen(true);
            }}
            className="mt-4 space-y-4 text-sm"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                倉庫來源批號 *
              </label>
              <select
                value={activeWh?.inv.id ?? ""}
                onChange={(e) => setWhInvId(e.target.value)}
                className="px-input"
              >
                {!warehouseOptions.length && (
                  <option value="">沒有可補貨的未過期批號</option>
                )}
                {warehouseOptions.map(({ inv, batch, prod }) => (
                  <option key={inv.id} value={inv.id}>
                    {prod!.name} · 批號 {batch!.batch_number} · 效期{" "}
                    {batch!.expiry_date ?? "常溫"} · 倉庫餘 {inv.quantity}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                補貨數量 *
              </label>
              <input
                type="number"
                min={1}
                max={activeWh?.inv.quantity ?? 100}
                required
                value={repQty}
                onChange={(e) => setRepQty(Number(e.target.value))}
                className="px-input tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={
                repQty > (activeWh?.inv.quantity ?? 0) ||
                !u.can("move.create") ||
                busy ||
                !activeWh
              }
              className="px-btn px-btn-navy w-full"
            >
              執行補貨調撥
            </button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-4">
            <h3 className="mb-3 text-xs font-bold text-slate-700">
              補貨調撥紀錄
            </h3>
            <div className="space-y-2">
              {replenishments.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-mono font-semibold text-slate-900">
                      {r.id}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {getStoreLabel(r.store_id)} · 批號 {r.batch_id} ·{" "}
                      {r.replenished_at}
                    </div>
                  </div>
                  <span className="font-bold text-px-navy tabular-nums">
                    +{r.replenishment_qty} 件
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Stock Count */}
        <section className="px-card min-w-0 p-5 sm:p-6">
          <h2 className="text-base font-bold text-slate-900">
            門市庫存盤點送審與覆核
          </h2>
          <p className="mt-1 text-xs text-slate-500">主管核准後才會更新庫存並產生盤盈虧傳票。</p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmScOpen(true);
            }}
            className="mt-4 space-y-4 text-sm"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                選擇盤點項目 *
              </label>
              <select
                value={activeScInv?.id ?? ""}
                onChange={(e) => {
                  setScInvId(e.target.value);
                  const found = inventory.find((i) => i.id === e.target.value);
                  if (found) setActualQty(found.quantity);
                }}
                className="px-input"
              >
                {inventory.map((inv) => {
                  const batch = batches.find((b) => b.id === inv.batch_id);
                  const prod = products.find((p) => p.id === batch?.product_id);
                  return (
                    <option key={inv.id} value={inv.id}>
                      [{labelZh(inv.storage_location)}] {prod?.name} · 帳面{" "}
                      {inv.quantity}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  系統帳面數
                </label>
                <div className="px-input flex items-center bg-slate-50 font-semibold tabular-nums">
                  {activeScInv?.quantity ?? 0}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  實際盤點數 *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={actualQty}
                  onChange={(e) => setActualQty(Number(e.target.value))}
                  className="px-input tabular-nums"
                />
              </div>
            </div>

            <div
              className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs font-semibold ${
                scDiff === 0
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : scDiff < 0
                    ? "border-rose-200 bg-rose-50 text-rose-800"
                    : "border-blue-200 bg-blue-50 text-blue-800"
              }`}
            >
              <span>盤點差異：{scDiff > 0 ? `+${scDiff}` : scDiff} 件</span>
              <span className="tabular-nums">
                {scDiff === 0
                  ? "帳實相符"
                  : `${scDiff < 0 ? "盤損" : "盤盈"}金額 ${formatNtd(scDiffValue)}`}
              </span>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                差異原因說明 {scDiff !== 0 ? "*" : ""}
              </label>
              <input
                type="text"
                required={scDiff !== 0}
                value={diffReason}
                onChange={(e) => setDiffReason(e.target.value)}
                className="px-input"
              />
            </div>

            <button
              type="submit"
              disabled={!u.can("count.submit") || busy || !activeScInv}
              className="px-btn px-btn-navy w-full"
            >
              送出盤點待覆核
            </button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-4">
            <h3 className="mb-3 text-xs font-bold text-slate-700">
              盤點覆核紀錄
            </h3>
            <div className="space-y-2">
              {stockCountItems.map((sci) => {
                const sc = stockCounts.find((x) => x.id === sci.stock_count_id);
                return (
                  <div
                    key={sci.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-mono font-semibold text-slate-900">
                        {sci.stock_count_id}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {sci.difference_reason || ""}　帳面 {sci.book_qty} →
                        實盤 {sci.actual_qty}（差異 {sci.difference_qty}）
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {sc && <StatusBadge status={sc.count_status} />}
                      {sc &&
                        u.can("count.reject") &&
                        sc.employee_id !== u.emp &&
                        sc.count_status === "PENDING_APPROVAL" && (
                          <button
                            className="ink"
                            disabled={busy}
                            onClick={() =>
                              mutate("/api/production", {
                                action: "reject_count",
                                payload: { id: sc.id },
                              })
                            }
                          >
                            駁回
                          </button>
                        )}
                      {sc &&
                        u.can("count.approve") &&
                        sc.employee_id !== u.emp &&
                        sc.count_status === "PENDING_APPROVAL" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setApproveScId(sc.id)}
                            className="px-btn px-btn-navy !px-2.5 !py-1 text-[11px]"
                          >
                            主管覆核
                          </button>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmRepOpen}
        title="確認執行賣場補貨"
        description="將扣減門市倉庫庫存並等量增加至賣場陳列架。"
        details={[
          { label: "商品", value: activeWh?.prod?.name ?? "—" },
          { label: "批號", value: activeWh?.batch?.batch_number ?? "—" },
          { label: "調撥數量", value: `${repQty} 件` },
        ]}
        confirmLabel="確認補貨"
        busy={busy}
        onConfirm={() => void submitReplenish()}
        onCancel={() => setConfirmRepOpen(false)}
      />

      <ConfirmDialog
        open={confirmScOpen}
        title="確認送出庫存盤點單"
        description="送出後將進入待覆核狀態，須由具盤點核准權限之主管確認後方正式調帳。"
        details={[
          { label: "商品", value: activeScProd?.name ?? "—" },
          {
            label: "帳面數 → 實盤數",
            value: `${activeScInv?.quantity ?? 0} → ${actualQty}`,
          },
          { label: "差異數量", value: `${scDiff} 件` },
          { label: "預估調整金額", value: formatNtd(scDiffValue) },
        ]}
        confirmLabel="確認送審"
        busy={busy}
        onConfirm={() => void submitStockCount()}
        onCancel={() => setConfirmScOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(approveScTarget)}
        title="確認主管覆核並調整庫存"
        description="覆核後將正式覆寫系統帳面庫存，若有盤盈虧將自動拋轉總帳調整傳票。"
        details={
          approveScTarget
            ? [
                { label: "盤點單號", value: approveScTarget.id },
                {
                  label: "門市",
                  value: getStoreLabel(approveScTarget.store_id),
                },
                { label: "盤點日期", value: approveScTarget.count_date },
              ]
            : undefined
        }
        confirmLabel="確認覆核調帳"
        busy={busy}
        onConfirm={() => void confirmApproveStockCount()}
        onCancel={() => setApproveScId(null)}
      />
    </div>
  );
}
