"use client";import {useUser} from "@/components/Session"

import { useEffect, useMemo, useState } from "react";
import { useErpData } from "@/hooks/useErpData";
import { formatNtd, getStoreLabel, labelZh, roundMoney, todayDate } from "@/lib/formatters";
import { NoticeBanner } from "@/components/layout/NoticeBanner";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export function PayablesAndExpensesWorkspace() {
  const u=useUser();const { snapshot, busy, notice, clearNotice, mutate } = useErpData();

  const payables = useMemo(()=>snapshot?.tables.accounts_payable??[],[snapshot]);
  const apPayments = useMemo(()=>snapshot?.tables.accounts_payable_payments??[],[snapshot]);
  const suppliers = useMemo(()=>snapshot?.tables.suppliers??[],[snapshot]);
  const expenses = useMemo(()=>snapshot?.tables.expense_records??[],[snapshot]);
  const employees = useMemo(()=>snapshot?.tables.employees??[],[snapshot]);

  const unpaidOptions = payables.filter((ap) => ap.payable_status !== "PAID" && ap.payable_status !== "VOID");
  const [selectedApId, setSelectedApId] = useState("");
  const activeAp = unpaidOptions.find((a) => a.id === selectedApId) ?? unpaidOptions[0];

  const activeApRemaining = useMemo(() => {
    if (!activeAp) return 0;
    const paidSum = roundMoney(
      apPayments.filter((p) => p.payable_id === activeAp.id).reduce((s, p) => s + p.paid_amount, 0)
    );
    return roundMoney(Math.max(0, activeAp.invoice_amount - paidSum));
  }, [activeAp, apPayments]);

  const [payAmount, setPayAmount] = useState(1000);
  const [apMethod, setApMethod] = useState<"BANK_TRANSFER" | "CHECK" | "CASH">("BANK_TRANSFER");

  useEffect(() => {
    if (activeApRemaining > 0) {
      setPayAmount(activeApRemaining);
    }
  }, [activeAp?.id, activeApRemaining]);

  // New AP invoice form
  const [showCreateAp, setShowCreateAp] = useState(false);
  const [newApSupplierId, setNewApSupplierId] = useState("SUP-001");
  const [newApInvoiceNo, setNewApInvoiceNo] = useState(`INV-${new Date().getFullYear()}1209`);
  const [newApAmount, setNewApAmount] = useState(15000);
  const [newApDueDate, setNewApDueDate] = useState("2027-01-15");

  // Expense form & filters
  const [expStoreId, setExpStoreId] = useState(u.store);
  const [expCategory, setExpCategory] = useState("冷鏈設備維護費");
  const [expDesc, setExpDesc] = useState("乳品開放櫃冷媒壓力檢測");
  const [expAmount, setExpAmount] = useState(2400);
  const [expMethod, setExpMethod] = useState<"CASH" | "BANK_TRANSFER" | "CREDIT_CARD" | "PETTY_CASH">("PETTY_CASH");
  const [expStatusFilter, setExpStatusFilter] = useState("ALL");
  const [expQuery, setExpQuery] = useState("");

  // Confirmation dialog states
  const [confirmPayApOpen, setConfirmPayApOpen] = useState(false);
  const [expenseActionTarget, setExpenseActionTarget] = useState<{
    id: string;
    category: string;
    amount: number;
    nextStatus: "APPROVED" | "REJECTED" | "PAID";
  } | null>(null);

  const filteredExpenses = useMemo(() => {
    const q = expQuery.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (expStatusFilter !== "ALL" && exp.expense_status !== expStatusFilter) return false;
      if (!q) return true;
      return (
        exp.expense_category.toLowerCase().includes(q) ||
        exp.description.toLowerCase().includes(q) ||
        (exp.receipt_number ?? "").toLowerCase().includes(q)
      );
    });
  }, [expenses, expStatusFilter, expQuery]);

  return (
    <div>
      <NoticeBanner notice={notice} onClose={clearNotice} />
      <PageHeader
        title="應付帳款與營業費用"
        description="管理供應商貨款發票立帳與分期付款沖銷，並審核各門市與總部營業費用報銷申請。"
        actions={
          <button
            type="button"
            onClick={() => setShowCreateAp((prev) => !prev)}
            className="px-btn px-btn-navy"
          >
            {showCreateAp ? "收合立帳表單" : "新增應付發票"}
          </button>
        }
      />
      <FinanceSubNav />

      {showCreateAp && (
        <section className="px-card mb-6 p-5">
          <h2 className="text-base font-bold text-slate-900">建立供應商應付帳款發票</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate("/api/finance", {
                action: "create_ap",
                payload: {
                  supplier_id: newApSupplierId,
                  purchase_order_id: null,
                  invoice_number: newApInvoiceNo,
                  invoice_date: todayDate(),
                  due_date: newApDueDate,
                  invoice_amount: Number(newApAmount),
                },
              });
              setShowCreateAp(false);
            }}
            className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">供應商</label>
              <select
                value={newApSupplierId}
                onChange={(e) => setNewApSupplierId(e.target.value)}
                className="px-input"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">發票號碼</label>
              <input
                type="text"
                value={newApInvoiceNo}
                onChange={(e) => setNewApInvoiceNo(e.target.value)}
                className="px-input"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">發票金額</label>
              <input
                type="number"
                min={1}
                step="0.01"
                value={newApAmount}
                onChange={(e) => setNewApAmount(Number(e.target.value))}
                className="px-input tabular-nums"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">到期日</label>
              <input
                type="date"
                value={newApDueDate}
                onChange={(e) => setNewApDueDate(e.target.value)}
                className="px-input"
                required
              />
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={busy} className="px-btn px-btn-navy w-full">
                確認立帳
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
        {/* Accounts Payable List + Payment Action */}
        <section className="px-card p-6">
          <h2 className="text-base font-bold text-slate-900">供應商應付帳款與付款沖銷</h2>
          <p className="mt-0.5 text-xs text-slate-500">付款後自動產生沖銷傳票。</p>

          <div className="mt-4 space-y-3">
            {payables.map((ap) => {
              const sup = suppliers.find((s) => s.id === ap.supplier_id);
              const paidSum = roundMoney(
                apPayments.filter((p) => p.payable_id === ap.id).reduce((s, p) => s + p.paid_amount, 0)
              );
              const remaining = roundMoney(Math.max(0, ap.invoice_amount - paidSum));
              const pct = Math.min(100, Math.round((paidSum / ap.invoice_amount) * 100));

              return (
                <div
                  key={ap.id}
                  className="border-t border-neutral-200 py-3 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{sup?.name ?? ap.supplier_id}</div>
                      <div className="font-mono text-xs text-slate-500">
                        發票 {ap.invoice_number} · 到期日 {ap.due_date}
                      </div>
                    </div>
                    <StatusBadge status={ap.payable_status} />
                  </div>

                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-px-navy transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="mt-2.5 flex flex-wrap justify-between gap-2 text-xs tabular-nums">
                    <span className="text-slate-600">應付總額：{formatNtd(ap.invoice_amount)}</span>
                    <span className="text-slate-600">已付：{formatNtd(paidSum)}</span>
                    <span className="font-semibold text-rose-700">未付餘額：{formatNtd(remaining)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {activeAp && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setConfirmPayApOpen(true);
              }}
              className="mt-5 space-y-3 rounded-lg border border-blue-200 bg-blue-50/60 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-px-navy">登錄應付帳款付款</div>
                <span className="text-xs font-semibold text-slate-600 tabular-nums">
                  本筆未付餘額：{formatNtd(activeApRemaining)}
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <select
                  value={activeAp.id}
                  onChange={(e) => setSelectedApId(e.target.value)}
                  className="px-input"
                >
                  {unpaidOptions.map((ap) => (
                    <option key={ap.id} value={ap.id}>
                      {ap.invoice_number} · {labelZh(ap.payable_status)}
                    </option>
                  ))}
                </select>
                <select
                  value={apMethod}
                  onChange={(e) => setApMethod(e.target.value as "BANK_TRANSFER" | "CHECK" | "CASH")}
                  className="px-input"
                >
                  <option value="BANK_TRANSFER">銀行匯款</option>
                  <option value="CHECK">支票付款</option>
                  <option value="CASH">現金付款</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  min={1}
                  max={activeApRemaining || undefined}
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                  className="px-input tabular-nums"
                  required
                />
              </div>
              <button type="submit" disabled={busy || payAmount <= 0} className="px-btn px-btn-navy w-full">
                執行付款並立沖銷傳票
              </button>
            </form>
          )}
        </section>

        {/* Expense Records */}
        <section className="px-card p-6">
          <h2 className="text-base font-bold text-slate-900">門市與總部營業費用報銷</h2>
          <p className="mt-0.5 text-xs text-slate-500">主管核准後才可撥款。</p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate("/api/finance", {
                action: "create_expense",
                payload: {
                  store_id: expStoreId || null,
                  submitted_by: u.emp,
                  expense_date: todayDate(),
                  expense_category: expCategory,
                  description: expDesc,
                  amount: Number(expAmount),
                  payment_method: expMethod,
                  receipt_number: `REC-${Date.now().toString().slice(-6)}`,
                },
              });
            }}
            className="mt-4 space-y-3 border-t border-neutral-200 py-3"
          >
            <div className="text-xs font-bold text-slate-800">新增營業費用報銷申請</div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <select value={expStoreId} onChange={(e) => setExpStoreId(e.target.value)} className="px-input">
                <option value={u.store}>{getStoreLabel(u.store)}</option>
                <option value="">全聯總公司</option>
              </select>
              <input
                type="text"
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                placeholder="費用類別"
                className="px-input"
                required
              />
            </div>
            <input
              type="text"
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              placeholder="費用說明"
              className="px-input"
              required
            />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                type="number"
                min={1}
                value={expAmount}
                onChange={(e) => setExpAmount(Number(e.target.value))}
                className="px-input tabular-nums"
                required
              />
              <select
                value={expMethod}
                onChange={(e) =>
                  setExpMethod(e.target.value as "CASH" | "BANK_TRANSFER" | "CREDIT_CARD" | "PETTY_CASH")
                }
                className="px-input"
              >
                <option value="PETTY_CASH">門市零用金</option>
                <option value="BANK_TRANSFER">銀行轉帳</option>
                <option value="CASH">現金</option>
                <option value="CREDIT_CARD">公司信用卡</option>
              </select>
            </div>
            <button type="submit" disabled={busy} className="px-btn px-btn-navy w-full">
              送出費用申請
            </button>
          </form>

          {/* Expense filter bar */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={expQuery}
              onChange={(e) => setExpQuery(e.target.value)}
              placeholder="搜尋費用類別、說明或憑證號..."
              className="px-input flex-1 min-w-[180px]"
            />
            <select
              value={expStatusFilter}
              onChange={(e) => setExpStatusFilter(e.target.value)}
              className="px-input !w-auto"
            >
              <option value="ALL">全部狀態</option>
              <option value="PENDING">待審核</option>
              <option value="APPROVED">已核准</option>
              <option value="PAID">已撥款</option>
              <option value="REJECTED">已退回</option>
            </select>
          </div>

          <div className="mt-3 space-y-2.5">
            {filteredExpenses.map((exp) => {
              const submitter = employees.find((e) => e.id === exp.submitted_by)?.name ?? exp.submitted_by;
              return (
                <div key={exp.id} className="border-t border-neutral-200 py-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">{exp.expense_category}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {exp.description} · {getStoreLabel(exp.store_id)} · {submitter}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold tabular-nums text-px-navy">{formatNtd(exp.amount)}</div>
                      <div className="mt-1">
                        <StatusBadge status={exp.expense_status} />
                      </div>
                    </div>
                  </div>
                  {(exp.expense_status === "PENDING" || exp.expense_status === "APPROVED") && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5">
                      {exp.expense_status === "PENDING" && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              setExpenseActionTarget({
                                id: exp.id,
                                category: exp.expense_category,
                                amount: exp.amount,
                                nextStatus: "APPROVED",
                              })
                            }
                            className="px-btn !px-3 !py-1 text-xs"
                          >
                            核准
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              setExpenseActionTarget({
                                id: exp.id,
                                category: exp.expense_category,
                                amount: exp.amount,
                                nextStatus: "REJECTED",
                              })
                            }
                            className="px-btn px-btn-danger !px-3 !py-1 text-xs"
                          >
                            退回
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setExpenseActionTarget({
                            id: exp.id,
                            category: exp.expense_category,
                            amount: exp.amount,
                            nextStatus: "PAID",
                          })
                        }
                        className="px-btn px-btn-navy !px-3 !py-1 text-xs"
                      >
                        撥款並立傳票
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {filteredExpenses.length === 0 && (
              <div className="py-6 text-center text-sm text-slate-500">查無符合條件的費用紀錄</div>
            )}
          </div>
        </section>
      </div>

      {/* AP Payment History Table */}
      <section className="px-card mt-6 overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="text-base font-bold text-slate-900">應付帳款付款沖銷紀錄</h2>
        </div>
        <div className="px-table-wrap">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">付款單號</th>
                <th className="px-4 py-3 font-semibold">對應發票與供應商</th>
                <th className="px-4 py-3 font-semibold">付款日期</th>
                <th className="px-4 py-3 font-semibold">付款方式</th>
                <th className="px-4 py-3 text-right font-semibold">實付金額</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {apPayments.map((p) => {
                const ap = payables.find((a) => a.id === p.payable_id);
                const sup = suppliers.find((s) => s.id === ap?.supplier_id);
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-px-navy">{p.id}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{sup?.name ?? ap?.supplier_id ?? p.payable_id}</div>
                      <div className="font-mono text-xs text-slate-500">{ap?.invoice_number ?? p.payable_id}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.payment_date}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.payment_method} />
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                      {formatNtd(p.paid_amount)}
                    </td>
                  </tr>
                );
              })}
              {apPayments.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    尚無應付帳款付款紀錄
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Confirm AP Payment */}
      <ConfirmDialog
        open={confirmPayApOpen && Boolean(activeAp)}
        title="確認執行供應商貨款付款"
        description="付款確認後將扣減該筆應付帳款未付餘額，並自動產生總帳沖銷傳票。"
        details={
          activeAp
            ? [
                { label: "發票號碼", value: activeAp.invoice_number },
                { label: "付款方式", value: labelZh(apMethod) },
                { label: "本次付款金額", value: formatNtd(payAmount) },
                { label: "付款後剩餘餘額", value: formatNtd(Math.max(0, activeApRemaining - payAmount)) },
              ]
            : undefined
        }
        confirmLabel="確認付款"
        busy={busy}
        onCancel={() => setConfirmPayApOpen(false)}
        onConfirm={() => {
          if (!activeAp) return;
          setConfirmPayApOpen(false);
          void mutate("/api/finance", {
            action: "pay_ap",
            payload: {
              payable_id: activeAp.id,
              paid_by: u.emp,
              payment_date: todayDate(),
              payment_method: apMethod,
              paid_amount: Number(payAmount),
            },
          });
        }}
      />

      {/* Confirm Expense Status Transition */}
      <ConfirmDialog
        open={Boolean(expenseActionTarget)}
        title={
          expenseActionTarget?.nextStatus === "REJECTED"
            ? "確認退回費用申請"
            : expenseActionTarget?.nextStatus === "PAID"
              ? "確認核發費用撥款並立傳票"
              : "確認核准費用申請"
        }
        description={
          expenseActionTarget?.nextStatus === "REJECTED"
            ? "退回後申請人須重新提報費用單。"
            : expenseActionTarget?.nextStatus === "PAID"
              ? "撥款完成後將自動產生營業費用傳票並標記為已撥款。"
              : "核准後財務人員即可進行後續撥款作業。"
        }
        details={
          expenseActionTarget
            ? [
                { label: "費用單號", value: expenseActionTarget.id },
                { label: "費用類別", value: expenseActionTarget.category },
                { label: "申請金額", value: formatNtd(expenseActionTarget.amount) },
              ]
            : undefined
        }
        variant={expenseActionTarget?.nextStatus === "REJECTED" ? "danger" : "primary"}
        confirmLabel={
          expenseActionTarget?.nextStatus === "REJECTED"
            ? "確認退回"
            : expenseActionTarget?.nextStatus === "PAID"
              ? "確認撥款"
              : "確認核准"
        }
        busy={busy}
        onCancel={() => setExpenseActionTarget(null)}
        onConfirm={() => {
          if (!expenseActionTarget) return;
          const target = expenseActionTarget;
          setExpenseActionTarget(null);
          void mutate("/api/finance", {
            action: "transition_expense",
            payload: { id: target.id, next_status: target.nextStatus, actor_id: u.emp },
          });
        }}
      />
    </div>
  );
}
