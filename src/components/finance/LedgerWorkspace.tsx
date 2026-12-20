"use client";import {useUser} from "@/components/Session"

import { useMemo, useState } from "react";
import { useErpData } from "@/hooks/useErpData";
import { formatNtd, labelZh, roundMoney, todayDate } from "@/lib/formatters";
import { NoticeBanner } from "@/components/layout/NoticeBanner";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export function LedgerWorkspace() {
  const u=useUser();const { snapshot, busy, notice, clearNotice, mutate } = useErpData();

  const accounts = useMemo(()=>snapshot?.tables.chart_of_accounts??[],[snapshot]);
  const periods = useMemo(()=>snapshot?.tables.accounting_periods??[],[snapshot]);
  const entries = useMemo(()=>snapshot?.tables.journal_entries??[],[snapshot]);
  const lines = useMemo(()=>snapshot?.tables.journal_entry_lines??[],[snapshot]);

  const [voucherDate, setVoucherDate] = useState(todayDate());
  const [periodId, setPeriodId] = useState("AP-2026-12");
  const [description, setDescription] = useState("門市零用金補撥與營運調帳");
  const [debitAcc, setDebitAcc] = useState("COA-5120");
  const [creditAcc, setCreditAcc] = useState("COA-1101");
  const [debitAmt, setDebitAmt] = useState(1200);
  const [creditAmt, setCreditAmt] = useState(1200);

  const [accCode, setAccCode] = useState("6301");
  const [accName, setAccName] = useState("門市廣宣印刷費");
  const [accType, setAccType] = useState<"ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE">("EXPENSE");
  const [accTypeFilter, setAccTypeFilter] = useState<string>("ALL");

  const [voucherSourceFilter, setVoucherSourceFilter] = useState<string>("ALL");
  const [voucherQuery, setVoucherQuery] = useState("");

  const [confirmVoucherOpen, setConfirmVoucherOpen] = useState(false);
  const [periodToggleId, setPeriodToggleId] = useState<string | null>(null);
  const [accountToggleId, setAccountToggleId] = useState<string | null>(null);

  const isBalanced = debitAmt > 0 && roundMoney(debitAmt) === roundMoney(creditAmt);
  const selectedPeriod = periods.find((p) => p.id === periodId) ?? periods[0];
  const isPeriodClosed = selectedPeriod?.period_status === "CLOSED";

  const filteredAccounts = useMemo(
    () => accounts.filter((a) => accTypeFilter === "ALL" || a.account_type === accTypeFilter),
    [accounts, accTypeFilter]
  );

  const filteredEntries = useMemo(() => {
    const q = voucherQuery.trim().toLowerCase();
    return entries.filter((je) => {
      if (voucherSourceFilter !== "ALL" && je.source_type !== voucherSourceFilter) return false;
      if (!q) return true;
      return (
        je.voucher_no.toLowerCase().includes(q) ||
        je.description.toLowerCase().includes(q) ||
        je.voucher_date.includes(q)
      );
    });
  }, [entries, voucherSourceFilter, voucherQuery]);

  const periodToggleTarget = periods.find((p) => p.id === periodToggleId);
  const accountToggleTarget = accounts.find((a) => a.id === accountToggleId);
  const debitAccObj = accounts.find((a) => a.id === debitAcc);
  const creditAccObj = accounts.find((a) => a.id === creditAcc);

  return (
    <div>
      <NoticeBanner notice={notice} onClose={clearNotice} />
      <PageHeader
        title="總帳傳票與會計期間"
        description="開立複式簿記會計傳票、控管會計期間關帳狀態，並維護公司會計科目表。"
      />
      <FinanceSubNav />

      <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        {/* Double-entry Voucher Builder */}
        <section className="px-card p-6">
          <h2 className="text-base font-bold text-slate-900">開立會計傳票</h2>
          <p className="mt-0.5 text-xs text-slate-500">借貸平衡且會計期間開放時才能過帳。</p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!isBalanced || isPeriodClosed) return;
              setConfirmVoucherOpen(true);
            }}
            className="mt-4 space-y-4 text-sm"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">傳票日期</label>
                <input
                  type="date"
                  value={voucherDate}
                  onChange={(e) => setVoucherDate(e.target.value)}
                  className="px-input"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">會計期間</label>
                <select
                  value={selectedPeriod?.id ?? periodId}
                  onChange={(e) => setPeriodId(e.target.value)}
                  className="px-input"
                >
                  {periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.period_year} 年 {p.period_month} 月（{labelZh(p.period_status)}）
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">傳票摘要</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="px-input"
                required
              />
            </div>

            <div className="grid gap-3 border-t border-neutral-200 py-3 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-px-navy">借方科目與金額</div>
                <select value={debitAcc} onChange={(e) => setDebitAcc(e.target.value)} className="px-input">
                  {accounts
                    .filter((a) => a.is_active)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.account_code} {a.account_name}
                      </option>
                    ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={debitAmt}
                  onChange={(e) => setDebitAmt(Number(e.target.value))}
                  className="px-input tabular-nums"
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-rose-700">貸方科目與金額</div>
                <select value={creditAcc} onChange={(e) => setCreditAcc(e.target.value)} className="px-input">
                  {accounts
                    .filter((a) => a.is_active)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.account_code} {a.account_name}
                      </option>
                    ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={creditAmt}
                  onChange={(e) => setCreditAmt(Number(e.target.value))}
                  className="px-input tabular-nums"
                />
              </div>
            </div>

            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm font-semibold ${
                isPeriodClosed
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : isBalanced
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              <span className="tabular-nums">
                借方 {formatNtd(debitAmt)} / 貸方 {formatNtd(creditAmt)}
              </span>
              <span className="text-xs">
                {isPeriodClosed
                  ? "所選會計期間已關帳，無法開立傳票"
                  : isBalanced
                    ? "借貸平衡"
                    : "借貸金額不平衡"}
              </span>
            </div>

            <button
              type="submit"
              disabled={busy || !isBalanced || isPeriodClosed}
              className="px-btn px-btn-navy w-full"
            >
              {u.can("finance.approve") ? "開立並過帳傳票" : "建立草稿傳票"}
            </button>
          </form>
        </section>

        {/* Accounting Periods & Chart of Accounts */}
        <section className="px-card p-6">
          <h2 className="text-base font-bold text-slate-900">會計期間鎖帳控管</h2>
          <p className="mt-0.5 text-xs text-slate-500">關帳後，該期間不可再過帳。</p>

          <div className="mt-4 space-y-2.5">
            {periods.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 py-3"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {p.period_year} 年 {p.period_month} 月
                  </div>
                  <div className="font-mono text-xs text-slate-500">
                    {p.start_date} ~ {p.end_date}
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <StatusBadge status={p.period_status} />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPeriodToggleId(p.id)}
                    className={`px-btn !px-3 !py-1.5 text-xs ${
                      p.period_status === "OPEN" ? "px-btn-danger" : ""
                    }`}
                  >
                    {p.period_status === "OPEN" ? "執行關帳" : "重新開帳"}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 border-t border-slate-200 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                會計科目表（共 {filteredAccounts.length} 項）
              </h3>
              <select
                value={accTypeFilter}
                onChange={(e) => setAccTypeFilter(e.target.value)}
                className="px-input !h-8 !w-auto text-xs"
              >
                <option value="ALL">全部類別</option>
                <option value="ASSET">資產類</option>
                <option value="LIABILITY">負債類</option>
                <option value="EQUITY">權益類</option>
                <option value="REVENUE">收入類</option>
                <option value="EXPENSE">費用類</option>
              </select>
            </div>

            <div className="mt-3 max-h-60 overflow-y-auto border-y border-neutral-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">代碼</th>
                    <th className="px-3 py-2.5 font-semibold">科目名稱</th>
                    <th className="px-3 py-2.5 font-semibold">類別與餘額</th>
                    <th className="px-3 py-2.5 text-right font-semibold">狀態</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAccounts.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-mono font-semibold text-px-navy">{a.account_code}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">{a.account_name}</td>
                      <td className="px-3 py-2 text-slate-500">
                        {labelZh(a.account_type === "EXPENSE" ? "EXPENSE_TYPE" : a.account_type)} ·{" "}
                        {labelZh(a.normal_balance)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setAccountToggleId(a.id)}
                          className={`whitespace-nowrap rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${
                            a.is_active
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200"
                          }`}
                        >
                          {a.is_active ? "啟用中" : "已停用"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void mutate("/api/finance", {
                  action: "create_account",
                  payload: {
                    account_code: accCode,
                    account_name: accName,
                    account_type: accType,
                    parent_account_id: null,
                    normal_balance:
                      accType === "LIABILITY" || accType === "EQUITY" || accType === "REVENUE"
                        ? "CREDIT"
                        : "DEBIT",
                  },
                });
              }}
              className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
            >
              <input
                type="text"
                value={accCode}
                onChange={(e) => setAccCode(e.target.value)}
                placeholder="科目代碼"
                className="px-input"
                required
              />
              <input
                type="text"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder="科目名稱"
                className="px-input"
                required
              />
              <select
                value={accType}
                onChange={(e) =>
                  setAccType(e.target.value as "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE")
                }
                className="px-input"
              >
                <option value="EXPENSE">費用類</option>
                <option value="ASSET">資產類</option>
                <option value="LIABILITY">負債類</option>
                <option value="REVENUE">收入類</option>
                <option value="EQUITY">權益類</option>
              </select>
              <button type="submit" disabled={busy} className="px-btn px-btn-navy w-full">
                新增科目
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Journal Entries Ledger */}
      <section className="px-card mt-6 overflow-hidden">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-base font-bold text-slate-900">總帳傳票與分錄明細</h2>
            <p className="mt-0.5 text-xs text-slate-500">共 {filteredEntries.length} 張傳票</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={voucherQuery}
              onChange={(e) => setVoucherQuery(e.target.value)}
              placeholder="搜尋傳票號碼、摘要或日期..."
              className="px-input w-full sm:w-60"
            />
            <select
              value={voucherSourceFilter}
              onChange={(e) => setVoucherSourceFilter(e.target.value)}
              className="px-input !w-auto"
            >
              <option value="ALL">全部來源</option>
              <option value="SALES">銷貨收入</option>
              <option value="PURCHASE">採購應付</option>
              <option value="PAYROLL">薪資發放</option>
              <option value="EXPENSE">營業費用</option>
              <option value="CLOSING">門市日結</option>
              <option value="MANUAL">人工傳票</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {filteredEntries.map((je) => {
            const jeLines = lines.filter((l) => l.journal_entry_id === je.id);
            const totalD = roundMoney(jeLines.reduce((s, l) => s + l.debit_amount, 0));
            const totalC = roundMoney(jeLines.reduce((s, l) => s + l.credit_amount, 0));
            return (
              <div key={je.id} className="p-4 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-px-navy">{je.voucher_no}</span>
                    <StatusBadge status={je.source_type} />
                    <StatusBadge status={je.posting_status} />{u.can("finance.approve")&&je.created_by!==u.emp&&["DRAFT","APPROVED"].includes(je.posting_status)&&<button disabled={busy} className="px-btn" onClick={()=>mutate("/api/finance",{action:"transition_journal",payload:{id:je.id,next_status:je.posting_status==="DRAFT"?"APPROVED":"POSTED"}})}>{je.posting_status==="DRAFT"?"核准":"過帳"}</button>}
                    <span className="text-sm font-semibold text-slate-900">{je.description}</span>
                  </div>
                  <div className="font-mono text-xs text-slate-500 tabular-nums">
                    {je.voucher_date} · 借 {formatNtd(totalD)} / 貸 {formatNtd(totalC)}
                  </div>
                </div>

                <div className="mt-3 overflow-x-auto border-y border-neutral-200 bg-slate-50/70">
                  <table className="w-full min-w-[480px] text-left text-xs">
                    <tbody className="divide-y divide-slate-200/70">
                      {jeLines.map((line) => {
                        const acc = accounts.find((a) => a.id === line.account_id);
                        return (
                          <tr key={line.id}>
                            <td className="px-3.5 py-2.5">
                              <span className="font-mono font-semibold text-px-navy">
                                {acc?.account_code}
                              </span>{" "}
                              <span className="font-medium text-slate-900">{acc?.account_name}</span>
                              {line.line_description && (
                                <span className="text-slate-500"> — {line.line_description}</span>
                              )}
                            </td>
                            <td className="w-32 px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                              {line.debit_amount > 0 ? `借 ${formatNtd(line.debit_amount)}` : "—"}
                            </td>
                            <td className="w-32 px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-rose-700">
                              {line.credit_amount > 0 ? `貸 ${formatNtd(line.credit_amount)}` : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
          {filteredEntries.length === 0 && (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              查無符合條件的總帳傳票
            </div>
          )}
        </div>
      </section>

      {/* Confirm Post Voucher */}
      <ConfirmDialog
        open={confirmVoucherOpen}
        title={u.can("finance.approve") ? "確認開立並過帳會計傳票" : "確認建立草稿會計傳票"}
        description={u.can("finance.approve") ? "過帳後分錄將正式寫入總帳，請確認借貸科目與金額正確無誤。" : "儲存後交由其他財務人員核准。"}
        details={[
          { label: "傳票日期", value: voucherDate },
          { label: "摘要", value: description },
          {
            label: "借方科目",
            value: `${debitAccObj?.account_code ?? ""} ${debitAccObj?.account_name ?? debitAcc} (${formatNtd(debitAmt)})`,
          },
          {
            label: "貸方科目",
            value: `${creditAccObj?.account_code ?? ""} ${creditAccObj?.account_name ?? creditAcc} (${formatNtd(creditAmt)})`,
          },
        ]}
        confirmLabel={u.can("finance.approve") ? "確認過帳" : "儲存草稿"}
        busy={busy}
        onCancel={() => setConfirmVoucherOpen(false)}
        onConfirm={() => {
          setConfirmVoucherOpen(false);
          void mutate("/api/finance", {
            action: "create_journal",
            payload: {
              voucher_date: voucherDate,
              accounting_period_id: selectedPeriod?.id ?? periodId,
              store_id:u.store,
              source_type: "MANUAL",
              source_id: null,
              description,
              created_by: u.emp,
              post_immediately: u.can("finance.approve"),
              lines: [
                {
                  account_id: debitAcc,
                  debit_amount: Number(debitAmt),
                  credit_amount: 0,
                  line_description: `${description} 借方`,
                },
                {
                  account_id: creditAcc,
                  debit_amount: 0,
                  credit_amount: Number(creditAmt),
                  line_description: `${description} 貸方`,
                },
              ],
            },
          });
        }}
      />

      {/* Confirm Period Lock/Unlock */}
      <ConfirmDialog
        open={Boolean(periodToggleTarget)}
        title={
          periodToggleTarget?.period_status === "OPEN" ? "確認執行會計期間關帳" : "確認重新開啟會計期間"
        }
        description={
          periodToggleTarget?.period_status === "OPEN"
            ? "關帳後將禁止於此期間新增或修改任何傳票與收付款過帳，請確認所有帳務已核對完畢。"
            : "重新開帳後將允許補登該期間之會計傳票。"
        }
        details={
          periodToggleTarget
            ? [
                {
                  label: "會計期間",
                  value: `${periodToggleTarget.period_year} 年 ${periodToggleTarget.period_month} 月`,
                },
                { label: "起訖日期", value: `${periodToggleTarget.start_date} ~ ${periodToggleTarget.end_date}` },
                { label: "目前狀態", value: labelZh(periodToggleTarget.period_status) },
              ]
            : undefined
        }
        variant={periodToggleTarget?.period_status === "OPEN" ? "danger" : "primary"}
        confirmLabel={periodToggleTarget?.period_status === "OPEN" ? "確認關帳" : "確認開帳"}
        busy={busy}
        onCancel={() => setPeriodToggleId(null)}
        onConfirm={() => {
          if (!periodToggleTarget) return;
          const id = periodToggleTarget.id;
          setPeriodToggleId(null);
          void mutate("/api/finance", { action: "toggle_period", id, actor_id: u.emp });
        }}
      />

      {/* Confirm Account Active Toggle */}
      <ConfirmDialog
        open={Boolean(accountToggleTarget)}
        title={accountToggleTarget?.is_active ? "確認停用會計科目" : "確認啟用會計科目"}
        description={
          accountToggleTarget?.is_active
            ? "停用後新開立傳票將無法選用此科目，既有歷史分錄不受影響。"
            : "啟用後即可於開立傳票時選用此會計科目。"
        }
        details={
          accountToggleTarget
            ? [
                { label: "科目代碼", value: accountToggleTarget.account_code },
                { label: "科目名稱", value: accountToggleTarget.account_name },
              ]
            : undefined
        }
        variant={accountToggleTarget?.is_active ? "danger" : "primary"}
        confirmLabel={accountToggleTarget?.is_active ? "確認停用" : "確認啟用"}
        busy={busy}
        onCancel={() => setAccountToggleId(null)}
        onConfirm={() => {
          if (!accountToggleTarget) return;
          const id = accountToggleTarget.id;
          setAccountToggleId(null);
          void mutate("/api/finance", { action: "toggle_account", id });
        }}
      />
    </div>
  );
}
