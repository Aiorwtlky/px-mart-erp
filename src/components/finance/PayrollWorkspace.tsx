"use client";import {useUser} from "@/components/Session"

import { useMemo, useState } from "react";
import { useErpData } from "@/hooks/useErpData";
import { formatNtd, getStoreLabel, labelZh } from "@/lib/formatters";
import { NoticeBanner } from "@/components/layout/NoticeBanner";
import { FinanceSubNav } from "@/components/finance/FinanceSubNav";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export function PayrollWorkspace() {
  const u=useUser();const { snapshot, busy, notice, clearNotice, mutate } = useErpData();

  const salaries = useMemo(()=>snapshot?.tables.salary_records??[],[snapshot]);
  const payrollPayments = useMemo(()=>snapshot?.tables.payroll_payments??[],[snapshot]);
  const employees = useMemo(()=>snapshot?.tables.employees??[],[snapshot]);

  const [method, setMethod] = useState<"BANK_TRANSFER" | "CASH">("BANK_TRANSFER");
  const [query, setQuery] = useState("");
  const [payTargetId, setPayTargetId] = useState<string | null>(null);

  const filteredSalaries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return salaries;
    return salaries.filter((sal) => {
      const emp = employees.find((e) => e.id === sal.employee_id);
      return (
        sal.id.toLowerCase().includes(q) ||
        (emp?.name ?? "").toLowerCase().includes(q) ||
        getStoreLabel(sal.store_id).toLowerCase().includes(q)
      );
    });
  }, [salaries, employees, query]);

  const payTarget = salaries.find((s) => s.id === payTargetId);
  const payTargetEmp = payTarget ? employees.find((e) => e.id === payTarget.employee_id) : undefined;

  return (
    <div>
      <NoticeBanner notice={notice} onClose={clearNotice} />
      <PageHeader
        title="薪資撥款管理"
        description="核對人力資源部門已確認之薪資清冊，執行銀行轉帳或現金發放並自動產生薪資費用傳票。"
      />
      <FinanceSubNav />

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        {/* Confirmed HR Salary Records waiting for Finance disbursement */}
        <section className="px-card overflow-hidden">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center">
            <h2 className="text-base font-bold text-slate-900">門市薪資核發清冊</h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜尋員工姓名或門市..."
                className="px-input w-full sm:w-44"
              />
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as "BANK_TRANSFER" | "CASH")}
                className="px-input !w-auto"
              >
                <option value="BANK_TRANSFER">撥款方式：銀行轉帳</option>
                <option value="CASH">撥款方式：現金發放</option>
              </select>
            </div>
          </div>

          <div className="px-table-wrap">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">員工與門市</th>
                  <th className="px-4 py-3 font-semibold">薪資年月</th>
                  <th className="px-4 py-3 text-right font-semibold">應發淨額</th>
                  <th className="px-4 py-3 font-semibold">撥款作業</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSalaries.map((sal) => {
                  const emp = employees.find((e) => e.id === sal.employee_id);
                  return (
                    <tr key={sal.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{emp?.name ?? sal.employee_id}</div>
                        <div className="text-xs text-slate-500">
                          {emp ? labelZh(emp.employee_type) : ""} · {getStoreLabel(sal.store_id)}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                        {sal.salary_year}/{sal.salary_month} · {sal.total_work_hours} 小時
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-px-navy">
                        {formatNtd(sal.net_salary)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={sal.payment_status} />
                          {sal.payment_status === "CONFIRMED" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setPayTargetId(sal.id)}
                              className="px-btn px-btn-navy !px-2.5 !py-1 text-xs"
                            >
                              執行撥款
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredSalaries.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500">
                      查無符合條件的薪資清冊
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Payroll Payment Records */}
        <section className="px-card overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
            <h2 className="text-base font-bold text-slate-900">已完成撥款明細</h2>
          </div>
          <div className="divide-y divide-slate-100 p-5">
            {payrollPayments.map((pp) => (
              <div
                key={pp.id}
                className="flex items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-px-navy">{pp.id}</div>
                  <div className="mt-0.5 text-xs text-slate-700">
                    薪資單 {pp.salary_record_id} · {labelZh(pp.payment_method)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                    {pp.transaction_reference} · {pp.paid_at}
                  </div>
                </div>
                <div className="shrink-0 text-right font-bold tabular-nums text-slate-900">
                  {formatNtd(pp.paid_amount)}
                </div>
              </div>
            ))}
            {payrollPayments.length === 0 && (
              <div className="py-6 text-center text-sm text-slate-500">尚無薪資撥款紀錄</div>
            )}
          </div>
        </section>
      </div>

      {/* Confirm Payroll Disbursement */}
      <ConfirmDialog
        open={Boolean(payTarget)}
        title="確認執行薪資撥款並立傳票"
        description="撥款後將自動產生薪資費用總帳傳票，並同步更新人力資源薪資單為已撥款狀態。"
        details={
          payTarget
            ? [
                { label: "員工姓名", value: payTargetEmp?.name ?? payTarget.employee_id },
                { label: "薪資年月", value: `${payTarget.salary_year} 年 ${payTarget.salary_month} 月` },
                { label: "撥款方式", value: labelZh(method) },
                { label: "實發金額", value: formatNtd(payTarget.net_salary) },
              ]
            : undefined
        }
        confirmLabel="確認執行撥款"
        busy={busy}
        onCancel={() => setPayTargetId(null)}
        onConfirm={() => {
          if (!payTarget) return;
          const id = payTarget.id;
          setPayTargetId(null);
          void mutate("/api/finance", {
            action: "pay_payroll",
            payload: {
              salary_record_id: id,
              payment_method: method,
              actor_id: u.emp,
            },
          });
        }}
      />
    </div>
  );
}
