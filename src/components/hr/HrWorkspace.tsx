"use client";import {useUser} from "@/components/Session"

import Link from "next/link";
import {useEffect, useState } from "react";
import { useErpData } from "@/hooks/useErpData";
import { formatNtd, getStoreLabel, labelZh, roundMoney, todayDate } from "@/lib/formatters";
import { NoticeBanner } from "@/components/layout/NoticeBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export function HrWorkspace() {
  const u=useUser();const { snapshot, busy, notice, clearNotice, mutate } = useErpData();

  const employees = snapshot?.tables.employees ?? [];
  const schedules = snapshot?.tables.work_schedules ?? [];
  const attendance = snapshot?.tables.attendance_records ?? [];
  const supports = snapshot?.tables.support_records ?? [];
  const salaries = snapshot?.tables.salary_records ?? [];

  const [schEmpId, setSchEmpId] = useState("EMP-003");
  const [shiftType, setShiftType] = useState<"MORNING" | "EVENING">("EVENING");
  const [schDate, setSchDate] = useState(todayDate());

  const [destination,chooseStore]=useState(u.stores.find(x=>x!==u.store&&x!=="STORE-HQ-000")||"");const [supEmpId, setSupEmpId] = useState("EMP-002");
  const [supHours, setSupHours] = useState(4);

  const [salEmpId, setSalEmpId] = useState("EMP-003");
  const [salHours, setSalHours] = useState(104);
  const [salOvertimePay, setSalOvertimePay] = useState(0);
  const [salBonus, setSalBonus] = useState(500);
  const [salDeduction, setSalDeduction] = useState(420);

  const [newEmpName, setNewEmpName] = useState("周俊傑");
  const [newEmpType, setNewEmpType] = useState<"FULL_TIME" | "PART_TIME">("PART_TIME");
  const [attEmpId, setAttEmpId] = useState("EMP-003");
  const [attHours, setAttHours] = useState(9);

  const [recordTab, setRecordTab] = useState<"schedules" | "attendance" | "supports">("schedules");
  const [confirmSalaryOpen, setConfirmSalaryOpen] = useState(false);
  const [confirmSalaryRecordId, setConfirmSalaryRecordId] = useState<string | null>(null);

  const first=employees.find(e=>e.store_id===u.store)?.id;useEffect(()=>{if(first){setSchEmpId(first);setAttEmpId(first);setSalEmpId(first);setSupEmpId(first)}},[first]);const selectedSalEmp = employees.find((e) => e.id === salEmpId);
  const previewBase = selectedSalEmp?.employee_type === "FULL_TIME" ? 36000 : roundMoney(195 * salHours);
  const previewNet = roundMoney(previewBase + salOvertimePay + salBonus - salDeduction);
  const confirmTargetSalary = salaries.find((s) => s.id === confirmSalaryRecordId);

  return (
    <div className="space-y-6">
      <NoticeBanner notice={notice} onClose={clearNotice} />

      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-neutral-600 tabular-nums" role="group" aria-label="人事摘要">
        <span>在職 <strong className="text-px-ink">{snapshot?.kpis.active_employees_count ?? 0} 人</strong></span>
        <span>排班 <strong className="text-px-ink">{schedules.length} 筆</strong></span>
        <span>跨店支援累計 <strong className="text-px-ink">{snapshot?.kpis.total_support_hours ?? 0} 小時</strong></span>
        <span>本月薪資單 <strong className="text-px-ink">{salaries.length} 筆</strong></span>
      </div>

      {/* Employees + Scheduling/Attendance/Support Forms */}
      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <section className="px-card overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <h2 className="text-base font-bold text-slate-900">門市與總部員工名冊</h2>
          </div>
          <div className="px-table-wrap">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">編號與姓名</th>
                  <th className="px-4 py-3 font-semibold">聘僱別</th>
                  <th className="px-4 py-3 font-semibold">門市與部門</th>
                  <th className="px-4 py-3 font-semibold">技能認證</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{emp.name}</div>
                      <div className="font-mono text-xs text-slate-500">{emp.id}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={emp.employee_type} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-900">{getStoreLabel(emp.store_id)}</div>
                      <div className="text-xs text-slate-500">{emp.department}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{emp.skills}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="px-card space-y-4 p-5">
          <h2 className="text-base font-bold text-slate-900">排班、出勤與支援作業</h2>

          {/* Schedule form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate("/api/hr", {
                action: "create_schedule",
                payload: {
                  employee_id: schEmpId,
                  store_id: u.store,
                  work_date: schDate,
                  shift_type: shiftType,
                  start_time: shiftType === "MORNING" ? "07:30:00" : "14:00:00",
                  end_time: shiftType === "MORNING" ? "16:30:00" : "22:00:00",
                  department: "收銀課",
                },
              });
            }}
            className="space-y-2.5 border-t border-neutral-200 py-3"
          >
            <div className="text-xs font-bold text-slate-800">新增門市排班</div>
            <div className="grid gap-2 sm:grid-cols-3">
              <select value={schEmpId} onChange={(e) => setSchEmpId(e.target.value)} className="px-input">
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
              <select
                value={shiftType}
                onChange={(e) => setShiftType(e.target.value as "MORNING" | "EVENING")}
                className="px-input"
              >
                <option value="MORNING">早班</option>
                <option value="EVENING">晚班</option>
              </select>
              <input type="date" value={schDate} onChange={(e) => setSchDate(e.target.value)} className="px-input" />
            </div>
            <button type="submit" disabled={busy} className="px-btn px-btn-navy w-full">
              建立排班紀錄
            </button>
          </form>

          {/* Support form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate("/api/hr", {
                action: "create_support",
                payload: {
                  employee_id: supEmpId,
                  original_store_id: u.store,
                  support_store_id:destination,
                  original_department: "生鮮部",
                  support_department: "生鮮部",
                  support_date: todayDate(),
                  start_time: "13:00:00",
                  end_time: String(13+Number(supHours))+":00:00",
                  support_hours: Number(supHours),
                },
              });
            }}
            className="space-y-2.5 border-t border-neutral-200 py-3"
          >
            <div className="text-xs font-bold text-slate-800">跨店支援調度</div><select aria-label="支援門市" className="px-input" required value={destination} onChange={e=>chooseStore(e.target.value)}><option value="">選擇支援門市</option>{u.stores.filter(x=>x!==u.store).map(x=><option key={x} value={x}>{getStoreLabel(x)}</option>)}</select>
            <div className="grid gap-2 sm:grid-cols-2">
              <select value={supEmpId} onChange={(e) => setSupEmpId(e.target.value)} className="px-input">
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={8}
                value={supHours}
                onChange={(e) => setSupHours(Number(e.target.value))}
                className="px-input tabular-nums"
                placeholder="支援時數"
              />
            </div>
            <button type="submit" disabled={busy} className="px-btn w-full">
              核准跨店支援
            </button>
          </form>

          {/* Attendance form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const targetSch = schedules.find((s) => s.employee_id === attEmpId);
              if (!targetSch) return;
              void mutate("/api/hr", {
                action: "record_attendance",
                payload: {
                  employee_id: attEmpId,
                  schedule_id: targetSch.id,
                  clock_in: `${todayDate()} 08:30:00`,
                  clock_out: `${todayDate()} 17:30:00`,
                  actual_work_hours: Number(attHours),
                  attendance_status: "NORMAL",
                },
              });
            }}
            className="grid gap-2 border-t border-neutral-200 py-3 sm:grid-cols-3"
          >
            <select value={attEmpId} onChange={(e) => setAttEmpId(e.target.value)} className="px-input">
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  出勤：{e.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={14}
              value={attHours}
              onChange={(e) => setAttHours(Number(e.target.value))}
              className="px-input tabular-nums"
              placeholder="工時"
            />
            <button type="submit" disabled={busy} className="px-btn w-full">
              登錄出勤
            </button>
          </form>

          {/* New employee form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate("/api/hr", {
                action: "create_employee",
                payload: {
                  store_id: u.store,
                  name: newEmpName,
                  employee_type: newEmpType,
                  department: "收銀課",
                  phone: "0988-123-456",
                  skills: "POS收銀,賣場補貨",
                },
              });
            }}
            className="grid gap-2 border-t border-neutral-200 py-3 sm:grid-cols-3"
          >
            <input
              type="text"
              value={newEmpName}
              onChange={(e) => setNewEmpName(e.target.value)}
              placeholder="新員工姓名"
              className="px-input"
              required
            />
            <select
              value={newEmpType}
              onChange={(e) => setNewEmpType(e.target.value as "FULL_TIME" | "PART_TIME")}
              className="px-input"
            >
              <option value="PART_TIME">計時人員</option>
              <option value="FULL_TIME">正職人員</option>
            </select>
            <button type="submit" disabled={busy} className="px-btn px-btn-navy w-full">
              新增員工
            </button>
          </form>
        </section>
      </div>

      {/* Schedules / Attendance / Supports Detail Records */}
      <section className="px-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="text-base font-bold text-slate-900">排班、出勤與支援明細</h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "schedules", label: `排班紀錄 (${schedules.length})` },
                { id: "attendance", label: `出勤打卡 (${attendance.length})` },
                { id: "supports", label: `跨店支援 (${supports.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRecordTab(t.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  recordTab === t.id
                    ? "bg-px-navy text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="px-table-wrap">
          {recordTab === "schedules" && (
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">員工</th>
                  <th className="px-4 py-3 font-semibold">門市與課別</th>
                  <th className="px-4 py-3 font-semibold">日期</th>
                  <th className="px-4 py-3 font-semibold">班別與時段</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedules.map((s) => {
                  const emp = employees.find((e) => e.id === s.employee_id);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{emp?.name ?? s.employee_id}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {getStoreLabel(s.store_id)} · {s.department}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{s.work_date}</td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {labelZh(s.shift_type)} ({s.start_time.slice(0, 5)} - {s.end_time.slice(0, 5)})
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {recordTab === "attendance" && (
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">員工</th>
                  <th className="px-4 py-3 font-semibold">上班打卡</th>
                  <th className="px-4 py-3 font-semibold">下班打卡</th>
                  <th className="px-4 py-3 text-right font-semibold">實作工時</th>
                  <th className="px-4 py-3 font-semibold">狀態</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendance.map((a) => {
                  const emp = employees.find((e) => e.id === a.employee_id);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{emp?.name ?? a.employee_id}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{a.clock_in}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{a.clock_out ?? "—"}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{a.actual_work_hours} 小時</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={a.attendance_status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {recordTab === "supports" && (
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">支援員工</th>
                  <th className="px-4 py-3 font-semibold">原門市 → 支援門市</th>
                  <th className="px-4 py-3 font-semibold">日期</th>
                  <th className="px-4 py-3 text-right font-semibold">支援時數</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {supports.map((sp) => {
                  const emp = employees.find((e) => e.id === sp.employee_id);
                  return (
                    <tr key={sp.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">{emp?.name ?? sp.employee_id}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {getStoreLabel(sp.original_store_id)} → {getStoreLabel(sp.support_store_id)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{sp.support_date}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{sp.support_hours} 小時</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {u.can("salary.read")&&
      <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        <section className="px-card p-6">
          <h2 className="text-base font-bold text-slate-900">月結薪資試算與核發</h2>
          <p className="mt-0.5 text-xs text-slate-500">確認核發後，薪資單會送交財務撥款。</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmSalaryOpen(true);
            }}
            className="mt-4 space-y-3.5 text-sm"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">選擇計薪員工</label>
              <select value={salEmpId} onChange={(e) => setSalEmpId(e.target.value)} className="px-input">
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} · {labelZh(e.employee_type)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">計薪工時（小時）</label>
                <input
                  type="number"
                  min={1}
                  value={salHours}
                  onChange={(e) => setSalHours(Number(e.target.value))}
                  className="px-input tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">加班費</label>
                <input
                  type="number"
                  min={0}
                  value={salOvertimePay}
                  onChange={(e) => setSalOvertimePay(Number(e.target.value))}
                  className="px-input tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">全勤與津貼</label>
                <input
                  type="number"
                  min={0}
                  value={salBonus}
                  onChange={(e) => setSalBonus(Number(e.target.value))}
                  className="px-input tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">勞健保扣款</label>
                <input
                  type="number"
                  min={0}
                  value={salDeduction}
                  onChange={(e) => setSalDeduction(Number(e.target.value))}
                  className="px-input tabular-nums"
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm">
              <span className="font-medium text-slate-700">試算實發薪資</span>
              <span className="text-base font-bold tabular-nums text-px-navy">{formatNtd(previewNet)}</span>
            </div>
            <button type="submit" disabled={busy} className="px-btn px-btn-navy w-full">
              {u.can("salary.approve") ? "產生薪資單並確認核發" : "建立薪資草稿"}
            </button>
          </form>
        </section>

        <section className="px-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <h2 className="text-base font-bold text-slate-900">薪資核算清冊</h2>

          </div>
          <div className="px-table-wrap">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">員工與單號</th>
                  <th className="px-4 py-3 font-semibold">年月</th>
                  <th className="px-4 py-3 text-right font-semibold">工時</th>
                  <th className="px-4 py-3 text-right font-semibold">實發薪資</th>
                  <th className="px-4 py-3 font-semibold">撥款狀態</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {salaries.map((sal) => {
                  const emp = employees.find((e) => e.id === sal.employee_id);
                  return (
                    <tr key={sal.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{emp?.name ?? sal.employee_id}</div>
                        <div className="font-mono text-xs text-slate-500">{sal.id}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {sal.salary_year}/{sal.salary_month}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">{sal.total_work_hours}h</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-px-navy">
                        {formatNtd(sal.net_salary)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={sal.payment_status} />
                          {sal.payment_status === "DRAFT" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmSalaryRecordId(sal.id)}
                              className="px-btn !px-2.5 !py-1 text-xs"
                            >
                              確認核發
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>}
      <ConfirmDialog
        open={confirmSalaryOpen}
        title={u.can("salary.approve") ? "確認產生並核發薪資單" : "確認建立薪資草稿"}
        description={u.can("salary.approve") ? "薪資單確認後將列為待撥款狀態。" : "儲存後請於薪資清冊確認核發。"}
        details={[
          { label: "員工姓名", value: selectedSalEmp?.name ?? salEmpId },
          { label: "計薪工時", value: `${salHours} 小時` },
          { label: "實發薪資", value: formatNtd(previewNet) },
        ]}
        confirmLabel={u.can("salary.approve") ? "確認核發" : "建立草稿"}
        busy={busy}
        onCancel={() => setConfirmSalaryOpen(false)}
        onConfirm={() => {
          setConfirmSalaryOpen(false);
          void mutate("/api/hr", {
            action: "create_salary",
            payload: {
              employee_id: salEmpId,
              salary_year: 2026,
              salary_month: 12,
              base_salary: selectedSalEmp?.employee_type === "FULL_TIME" ? 36000 : null,
              hourly_rate: selectedSalEmp?.employee_type === "PART_TIME" ? 195 : null,
              total_work_hours: Number(salHours),
              overtime_hours: 0,
              overtime_pay: Number(salOvertimePay),
              attendance_bonus: Number(salBonus),
              other_allowance: 0,
              total_deduction: Number(salDeduction),
              confirm_immediately: u.can("salary.approve"),
            },
          });
        }}
      />

      {/* Confirm Existing Draft Salary */}
      <ConfirmDialog
        open={Boolean(confirmTargetSalary)}
        title="確認核發此筆薪資單"
        description="核發確認後財務中心即可針對此薪資單執行撥款作業。"
        details={
          confirmTargetSalary
            ? [
                { label: "薪資單號", value: confirmTargetSalary.id },
                { label: "實發薪資", value: formatNtd(confirmTargetSalary.net_salary) },
              ]
            : undefined
        }
        confirmLabel="確認核發"
        busy={busy}
        onCancel={() => setConfirmSalaryRecordId(null)}
        onConfirm={() => {
          if (!confirmTargetSalary) return;
          const id = confirmTargetSalary.id;
          setConfirmSalaryRecordId(null);
          void mutate("/api/hr", { action: "confirm_salary", id });
        }}
      />
    </div>
  );
}
