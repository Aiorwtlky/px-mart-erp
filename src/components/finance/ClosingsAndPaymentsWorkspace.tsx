"use client";import {useUser} from "@/components/Session"

import Image from "next/image";
import { useMemo, useState } from "react";
import { useErpData } from "@/hooks/useErpData";
import { formatNtd, getProductImage, getStoreLabel, labelZh, roundMoney, todayDate } from "@/lib/formatters";
import { NoticeBanner } from "@/components/layout/NoticeBanner";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export function ClosingsAndPaymentsWorkspace() {
  const u=useUser();const { snapshot, busy, notice, clearNotice, mutate } = useErpData();

  const closings = useMemo(()=>snapshot?.tables.store_daily_closings??[],[snapshot]);
  const salesPayments = useMemo(()=>snapshot?.tables.sales_payments??[],[snapshot]);
  const orders = useMemo(()=>snapshot?.tables.sales_orders??[],[snapshot]);
  const orderItems = useMemo(()=>snapshot?.tables.sales_order_items??[],[snapshot]);
  const products = useMemo(()=>snapshot?.tables.products??[],[snapshot]);
  const employees = useMemo(()=>snapshot?.tables.employees??[],[snapshot]);

  const [storeId, setStoreId] = useState(u.store);
  const [businessDate, setBusinessDate] = useState(todayDate());
  const [openingCash, setOpeningCash] = useState(10000);
  const [systemCash, setSystemCash] = useState(11250);
  const [countedCash, setCountedCash] = useState(11250);
  const [systemCard, setSystemCard] = useState(270);
  const [actualCard, setActualCard] = useState(270);
  const [systemEpay, setSystemEpay] = useState(128.2);
  const [actualEpay, setActualEpay] = useState(128.2);

  const [methodFilter, setMethodFilter] = useState<string>("ALL");
  const [paymentQuery, setPaymentQuery] = useState("");

  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);
  const [reviewTargetId, setReviewTargetId] = useState<string | null>(null);

  const cashDiff = roundMoney(countedCash - systemCash);
  const cardDiff = roundMoney(actualCard - systemCard);
  const epayDiff = roundMoney(actualEpay - systemEpay);
  const hasVariance = cashDiff !== 0 || cardDiff !== 0 || epayDiff !== 0;

  const fillFromSystemPayments = () => {
    const storeOrderIds = new Set(
      orders.filter((o) => o.store_id === storeId).map((o) => o.id)
    );
    let cashSum = 0;
    let cardSum = 0;
    let epaySum = 0;
    for (const sp of salesPayments) {
      if (!storeOrderIds.has(sp.order_id)) continue;
      const sign = sp.transaction_type === "REFUND" ? -1 : 1;
      if (sp.payment_method === "CASH") cashSum += sign * sp.amount;
      else if (sp.payment_method === "CREDIT_CARD") cardSum += sign * sp.amount;
      else epaySum += sign * sp.amount;
    }
    const nextCash = roundMoney(openingCash + cashSum);
    const nextCard = roundMoney(cardSum);
    const nextEpay = roundMoney(epaySum);
    setSystemCash(nextCash);
    setCountedCash(nextCash);
    setSystemCard(nextCard);
    setActualCard(nextCard);
    setSystemEpay(nextEpay);
    setActualEpay(nextEpay);
  };

  const filteredPayments = useMemo(() => {
    const q = paymentQuery.trim().toLowerCase();
    return salesPayments.filter((p) => {
      if (methodFilter !== "ALL" && p.payment_method !== methodFilter) return false;
      if (!q) return true;
      const items = orderItems.filter((i) => i.order_id === p.order_id);
      const prodNames = items
        .map((i) => products.find((pr) => pr.id === i.product_id)?.name ?? "")
        .join(" ")
        .toLowerCase();
      return (
        p.id.toLowerCase().includes(q) ||
        p.order_id.toLowerCase().includes(q) ||
        (p.transaction_reference ?? "").toLowerCase().includes(q) ||
        prodNames.includes(q)
      );
    });
  }, [salesPayments, methodFilter, paymentQuery, orderItems, products]);

  const reviewTarget = closings.find((c) => c.id === reviewTargetId);

  return (
    <div>
      <NoticeBanner notice={notice} onClose={clearNotice} />
      <PageHeader
        title="門市日結與銷售收款"
        description="核對各門市每日現金、信用卡與電子支付收款金額，完成主管覆核並查閱銷售收款明細。"
      />
      <FinanceSubNav />

      <div role="group" aria-label="財務摘要" className="mb-6 flex flex-wrap gap-x-6 gap-y-1 text-sm text-neutral-600 tabular-nums">
        <span>銷售實收 <strong className="text-px-ink">{formatNtd(snapshot?.kpis.total_sales_collected ?? 0)}</strong></span>
        <span>已過帳傳票 <strong className="text-px-ink">{snapshot?.kpis.posted_vouchers_count ?? 0} 張</strong></span>
        <span>待覆核日結 <strong className="text-px-ink">{snapshot?.kpis.pending_closings_count ?? 0} 筆</strong></span>
        <span>應付未付餘額 <strong className="text-px-ink">{formatNtd(snapshot?.kpis.total_ap_outstanding ?? 0)}</strong></span>
      </div>

      {/* Store Daily Closing Form + List */}
      <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        <section className="px-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">新增門市日結對帳</h2>
              <p className="mt-0.5 text-xs text-slate-500">現金有差額時須由主管覆核。</p>
            </div>
            <button
              type="button"
              onClick={fillFromSystemPayments}
              className="px-btn text-xs"
            >
              帶入系統收款
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmCreateOpen(true);
            }}
            className="mt-4 space-y-4 text-sm"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">門市</label>
                <select value={storeId} onChange={(e) => setStoreId(e.target.value)} className="px-input">
                  <option value={u.store}>{getStoreLabel(u.store)}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">營業日期</label>
                <input
                  type="date"
                  value={businessDate}
                  onChange={(e) => setBusinessDate(e.target.value)}
                  className="px-input"
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">期初備用金</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={openingCash}
                  onChange={(e) => setOpeningCash(Number(e.target.value))}
                  className="px-input tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">系統應有現金</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={systemCash}
                  onChange={(e) => setSystemCash(Number(e.target.value))}
                  className="px-input tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">實際清點現金</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={countedCash}
                  onChange={(e) => setCountedCash(Number(e.target.value))}
                  className="px-input tabular-nums"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="border-t border-neutral-200 py-3">
                <div className="mb-2 text-xs font-semibold text-slate-700">信用卡對帳</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500">系統金額</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={systemCard}
                      onChange={(e) => setSystemCard(Number(e.target.value))}
                      className="px-input tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500">實際請款</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={actualCard}
                      onChange={(e) => setActualCard(Number(e.target.value))}
                      className="px-input tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-neutral-200 py-3">
                <div className="mb-2 text-xs font-semibold text-slate-700">電子支付對帳</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500">系統金額</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={systemEpay}
                      onChange={(e) => setSystemEpay(Number(e.target.value))}
                      className="px-input tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500">實際入帳</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={actualEpay}
                      onChange={(e) => setActualEpay(Number(e.target.value))}
                      className="px-input tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm font-semibold ${
                hasVariance
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-900"
              }`}
            >
              <span className="tabular-nums">現金短溢額：{formatNtd(cashDiff)}</span>
              <span className="text-xs">
                {hasVariance ? "存在對帳差異，送出後將轉入主管覆核" : "帳實相符，送出後將自動關帳並立傳票"}
              </span>
            </div>

            <button type="submit" disabled={busy} className="px-btn px-btn-navy w-full">
              提交門市日結單
            </button>
          </form>
        </section>

        {/* Daily Closing Table */}
        <section className="px-card overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <h2 className="text-base font-bold text-slate-900">門市日結與覆核清單</h2>
          </div>
          <div className="px-table-wrap">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">門市與營業日期</th>
                  <th className="px-4 py-3 text-right font-semibold">現金實點 / 系統</th>
                  <th className="px-4 py-3 text-right font-semibold">短溢差</th>
                  <th className="px-4 py-3 text-right font-semibold">刷卡與電支</th>
                  <th className="px-4 py-3 font-semibold">狀態與作業</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {closings.map((c) => {
                  const closer = employees.find((e) => e.id === c.closed_by)?.name ?? c.closed_by;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{getStoreLabel(c.store_id)}</div>
                        <div className="text-xs text-slate-500">
                          {c.business_date} · 經手 {closer}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-slate-700">
                        <div>{formatNtd(c.counted_cash_amount)}</div>
                        <div className="text-slate-400">{formatNtd(c.system_cash_amount)}</div>
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold tabular-nums ${
                          c.cash_difference !== 0 ? "text-rose-700" : "text-slate-700"
                        }`}
                      >
                        {formatNtd(c.cash_difference)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                        {formatNtd(c.actual_card_amount + c.actual_e_payment_amount)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={c.closing_status} />
                          {c.closing_status !== "CLOSED" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setReviewTargetId(c.id)}
                              className="px-btn px-btn-navy !px-2.5 !py-1 text-xs"
                            >
                              覆核入帳
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {closings.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                      尚無門市日結紀錄
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Sales Payments with Product Previews */}
      <section className="px-card mt-6 overflow-hidden">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-base font-bold text-slate-900">銷售收款與訂單對帳明細</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              共 {filteredPayments.length} 筆收款紀錄
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={paymentQuery}
              onChange={(e) => setPaymentQuery(e.target.value)}
              placeholder="搜尋收款編號、訂單號、交易序號或商品..."
              className="px-input w-full sm:w-64"
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: "ALL", text: "全部" },
                { key: "PX_PAY", text: "PX Pay" },
                { key: "CREDIT_CARD", text: "信用卡" },
                { key: "CASH", text: "現金" },
                { key: "E_PAYMENT", text: "電子支付" },
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMethodFilter(m.key)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    methodFilter === m.key
                      ? "bg-px-navy text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {m.text}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="px-table-wrap">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">收款編號</th>
                <th className="px-4 py-3 font-semibold">關聯訂單與商品</th>
                <th className="px-4 py-3 font-semibold">收款方式</th>
                <th className="px-4 py-3 font-semibold">交易序號</th>
                <th className="px-4 py-3 text-right font-semibold">金額</th>
                <th className="px-4 py-3 font-semibold">狀態與時間</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPayments.map((sp) => {
                const order = orders.find((o) => o.id === sp.order_id);
                const items = orderItems.filter((i) => i.order_id === sp.order_id);
                const firstProd = products.find((p) => p.id === items[0]?.product_id);
                return (
                  <tr key={sp.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-px-navy">
                      {sp.id}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {firstProd && (
                          <Image
                            src={getProductImage(firstProd.id,firstProd.name)}
                            alt={firstProd.name}
                            width={36}
                            height={36}
                            className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-contain"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900">
                            {firstProd?.name ?? sp.order_id}
                            {items.length > 1 ? ` 等 ${items.length} 項` : ""}
                          </div>
                          <div className="text-xs text-slate-500">
                            {sp.order_id} · {order ? labelZh(order.channel) : "門市結帳"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={sp.payment_method} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {sp.transaction_reference}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-px-navy">
                      {sp.transaction_type === "REFUND" ? "-" : ""}
                      {formatNtd(sp.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={sp.payment_status} />
                      <div className="mt-1 font-mono text-[11px] text-slate-500">{sp.paid_at}</div>
                    </td>
                  </tr>
                );
              })}
              {filteredPayments.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    查無符合條件的收款紀錄
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Confirm Create Daily Closing */}
      <ConfirmDialog
        open={confirmCreateOpen}
        title="確認提交門市日結單"
        description={
          hasVariance
            ? "目前清點金額與系統金額存在差異，送出後將進入主管待覆核清單。"
            : "核對金額與系統一致，送出後將自動完成日結並產生總帳傳票。"
        }
        details={[
          { label: "門市", value: getStoreLabel(storeId) },
          { label: "營業日期", value: businessDate },
          { label: "實際清點現金", value: formatNtd(countedCash) },
          { label: "現金短溢差", value: formatNtd(cashDiff) },
          { label: "刷卡與電支合計", value: formatNtd(actualCard + actualEpay) },
        ]}
        confirmLabel="確認提交"
        busy={busy}
        onCancel={() => setConfirmCreateOpen(false)}
        onConfirm={() => {
          setConfirmCreateOpen(false);
          void mutate("/api/finance", {
            action: "create_closing",
            payload: {
              store_id: storeId,
              business_date: businessDate,
              opening_cash_amount: Number(openingCash),
              system_cash_amount: Number(systemCash),
              counted_cash_amount: Number(countedCash),
              system_card_amount: Number(systemCard),
              actual_card_amount: Number(actualCard),
              system_e_payment_amount: Number(systemEpay),
              actual_e_payment_amount: Number(actualEpay),
              closed_by: u.emp,
            },
          });
        }}
      />

      {/* Confirm Review Closing */}
      <ConfirmDialog
        open={Boolean(reviewTarget)}
        title="確認覆核門市日結並入帳"
        description="覆核確認後，該筆門市日結單將正式結帳並拋轉總帳傳票，完成後無法任意退回。"
        details={
          reviewTarget
            ? [
                { label: "日結單號", value: reviewTarget.id },
                { label: "門市", value: getStoreLabel(reviewTarget.store_id) },
                { label: "營業日期", value: reviewTarget.business_date },
                { label: "現金短溢差", value: formatNtd(reviewTarget.cash_difference) },
              ]
            : undefined
        }
        confirmLabel="確認覆核入帳"
        busy={busy}
        onCancel={() => setReviewTargetId(null)}
        onConfirm={() => {
          if (!reviewTarget) return;
          const id = reviewTarget.id;
          setReviewTargetId(null);
          void mutate("/api/finance", {
            action: "review_closing",
            id,
            reviewer_id: u.emp,
          });
        }}
      />
    </div>
  );
}
