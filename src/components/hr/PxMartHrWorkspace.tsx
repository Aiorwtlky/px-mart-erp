"use client";

import React, { useState } from "react";
import "./px-hr.css";

type TabKey = "roster" | "schedule" | "payroll" | "finance";

interface Employee {
  id: string;
  name: string;
  home: string;
  type: "FULL_TIME" | "PART_TIME";
  base: number;
  rate: number;
  skills: string[];
  schedH: number;
  clockH: number;
  anomaly: boolean;
  late: number;
}

interface ShiftItem {
  id: string;
  name: string;
  need: number;
  staff: string[];
}

interface SupportItem {
  id: string;
  reqStore: string;
  supStore: string;
  empId: string;
  reason: string;
  hours: number;
  done: boolean;
  costTo: "REQUEST_STORE" | "SUPPORT_STORE";
}

interface StoreItem {
  code: string;
  name: string;
  gp: number;
  posted: boolean;
  at: string;
}

const SKILLS = ["收銀資格", "生鮮處理", "熟食烘焙", "堆高機證照"];

const INITIAL_EMPLOYEES: Employee[] = [
  {
    id: "E001",
    name: "林佳穎",
    home: "台北大安店",
    type: "FULL_TIME",
    base: 38000,
    rate: 0,
    skills: ["收銀資格", "生鮮處理", "熟食烘焙"],
    schedH: 168,
    clockH: 174,
    anomaly: false,
    late: 0,
  },
  {
    id: "E002",
    name: "陳志明",
    home: "台北大安店",
    type: "FULL_TIME",
    base: 41000,
    rate: 0,
    skills: ["收銀資格", "生鮮處理", "堆高機證照"],
    schedH: 168,
    clockH: 168,
    anomaly: false,
    late: 0,
  },
  {
    id: "E003",
    name: "黃子瑜",
    home: "台北大安店",
    type: "PART_TIME",
    base: 0,
    rate: 195,
    skills: ["收銀資格"],
    schedH: 96,
    clockH: 92,
    anomaly: true,
    late: 0,
  },
  {
    id: "E004",
    name: "張家豪",
    home: "台北信義店",
    type: "PART_TIME",
    base: 0,
    rate: 200,
    skills: ["收銀資格", "生鮮處理"],
    schedH: 88,
    clockH: 94,
    anomaly: false,
    late: 1,
  },
  {
    id: "E005",
    name: "吳雅婷",
    home: "新北板橋店",
    type: "FULL_TIME",
    base: 36500,
    rate: 0,
    skills: ["生鮮處理", "熟食烘焙", "堆高機證照"],
    schedH: 168,
    clockH: 168,
    anomaly: false,
    late: 0,
  },
];

const INITIAL_SHIFTS: ShiftItem[] = [
  { id: "S1", name: "早班 07:30-15:30", need: 2, staff: ["E001", "E002"] },
  { id: "S2", name: "晚班 15:30-23:00", need: 2, staff: ["E001", "E003"] },
  { id: "S3", name: "大夜／尖峰班 20:00-02:00", need: 2, staff: ["E004"] },
];

const INITIAL_SUPPORTS: SupportItem[] = [
  {
    id: "SP-101",
    reqStore: "台北大安店",
    supStore: "台北信義店",
    empId: "E004",
    reason: "晚間 18:00 結帳排隊逾 6 人",
    hours: 3,
    done: true,
    costTo: "REQUEST_STORE",
  },
  {
    id: "SP-102",
    reqStore: "台北大安店",
    supStore: "台北大安店",
    empId: "E002",
    reason: "生鮮理貨支援 2 號櫃台",
    hours: 2,
    done: false,
    costTo: "REQUEST_STORE",
  },
];

const INITIAL_STORES: StoreItem[] = [
  { code: "PX-001", name: "台北大安店", gp: 420000, posted: false, at: "" },
  { code: "PX-012", name: "台北信義店", gp: 385000, posted: true, at: "2026-12-14 21:10" },
  { code: "PX-028", name: "新北板橋店", gp: 340000, posted: false, at: "" },
];

export default function PxMartHrWorkspace() {
  const [tab, setTab] = useState<TabKey>("schedule");
  const [store, setStore] = useState("台北大安店");
  const [selectedEmpId, setSelectedEmpId] = useState("E001");
  const [statusFeed, setStatusFeed] = useState("目前檢視：台北大安店");

  const [employees, setEmployees] = useState<Employee[]>(INITIAL_EMPLOYEES);
  const [shifts, setShifts] = useState<ShiftItem[]>(INITIAL_SHIFTS);
  const [supports, setSupports] = useState<SupportItem[]>(INITIAL_SUPPORTS);
  const [stores, setStores] = useState<StoreItem[]>(INITIAL_STORES);

  // 新增員工表單開關與欄位狀態
  const [showAddEmpForm, setShowAddEmpForm] = useState(false);
  const [empNameInput, setEmpNameInput] = useState("");
  const [empHomeInput, setEmpHomeInput] = useState("台北大安店");
  const [empTypeInput, setEmpTypeInput] = useState<"FULL_TIME" | "PART_TIME">("PART_TIME");
  const [empBaseInput, setEmpBaseInput] = useState(36000);
  const [empRateInput, setEmpRateInput] = useState(195);
  const [empSchedHInput, setEmpSchedHInput] = useState(96);
  const [empSkillsInput, setEmpSkillsInput] = useState<string[]>(["收銀資格"]);

  // 新增班別開關與欄位
  const [showAddShiftForm, setShowAddShiftForm] = useState(false);
  const [newShiftName, setNewShiftName] = useState("假日加開班 11:00-19:00");
  const [newShiftNeed, setNewShiftNeed] = useState(2);

  // 請支援收銀表單欄位
  const [reqStoreInput, setReqStoreInput] = useState("台北大安店");
  const [supEmpInput, setSupEmpInput] = useState("E003");
  const [supHoursInput, setSupHoursInput] = useState(2);
  const [supCostInput, setSupCostInput] = useState<"REQUEST_STORE" | "SUPPORT_STORE">("REQUEST_STORE");
  const [supReasonInput, setSupReasonInput] = useState("晚間尖峰結帳排隊超過 6 人");

  const [bonusStd, setBonusStd] = useState(1500);
  const [supRateStd, setSupRateStd] = useState(60);

  const cashierEmployees = employees.filter((e) => e.skills.includes("收銀資格"));

  const onStoreChange = (val: string) => {
    setStore(val);
    setReqStoreInput(val);
    setEmpHomeInput(val);
    setStatusFeed(`目前檢視：${val}`);
  };

  const toggleNewEmpSkill = (sk: string) => {
    setEmpSkillsInput((prev) =>
      prev.includes(sk) ? prev.filter((x) => x !== sk) : [...prev, sk]
    );
  };

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = empNameInput.trim();
    if (!trimmed) {
      setStatusFeed("請先輸入新員工姓名");
      return;
    }

    const nextNum = employees.length + 1;
    const newId = `E${String(nextNum).padStart(3, "0")}`;
    const schedHours = Math.max(8, Number(empSchedHInput) || 96);

    const created: Employee = {
      id: newId,
      name: trimmed,
      home: empHomeInput,
      type: empTypeInput,
      base: empTypeInput === "FULL_TIME" ? Math.max(27470, Number(empBaseInput) || 36000) : 0,
      rate: empTypeInput === "PART_TIME" ? Math.max(183, Number(empRateInput) || 195) : 0,
      skills: empSkillsInput,
      schedH: schedHours,
      clockH: schedHours,
      anomaly: false,
      late: 0,
    };

    setEmployees((prev) => [...prev, created]);
    setSelectedEmpId(newId);
    if (created.skills.includes("收銀資格")) {
      setSupEmpInput(newId);
    }
    setEmpNameInput("");
    setShowAddEmpForm(false);
    setStatusFeed(`已新增員工「${created.name}（${created.id}）」至 ${created.home}`);
  };

  const handleAddShift = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newShiftName.trim();
    if (!trimmed) return;
    const createdShift: ShiftItem = {
      id: `S${shifts.length + 1}`,
      name: trimmed,
      need: Math.max(1, Number(newShiftNeed) || 2),
      staff: [],
    };
    setShifts((prev) => [...prev, createdShift]);
    setShowAddShiftForm(false);
    setStatusFeed(`已新增班別「${createdShift.name}」`);
  };

  const toggleSkill = (empId: string, sk: string) => {
    let updatedName = "";
    setEmployees((prev) =>
      prev.map((e) => {
        if (e.id !== empId) return e;
        updatedName = e.name;
        const nextSkills = e.skills.includes(sk)
          ? e.skills.filter((x) => x !== sk)
          : [...e.skills, sk];
        return { ...e, skills: nextSkills };
      })
    );
    if (updatedName) {
      setStatusFeed(`已更新 ${updatedName}「${sk}」資格`);
    }
  };

  const toggleShiftEmp = (shiftId: string, empId: string) => {
    const targetShift = shifts.find((x) => x.id === shiftId);
    const targetEmp = employees.find((x) => x.id === empId);
    const exists = targetShift?.staff.includes(empId);

    setShifts((prev) =>
      prev.map((s) => {
        if (s.id !== shiftId) return s;
        return {
          ...s,
          staff: exists ? s.staff.filter((id) => id !== empId) : [...s.staff, empId],
        };
      })
    );

    if (targetShift && targetEmp) {
      setStatusFeed(
        exists
          ? `已將 ${targetEmp.name} 從「${targetShift.name}」移除`
          : `已將 ${targetEmp.name} 排入「${targetShift.name}」`
      );
    }
  };

  const createSupport = () => {
    const hours = Math.max(1, Number(supHoursInput) || 1);
    const reason = supReasonInput.trim() || "尖峰支援收銀";
    const emp = employees.find((x) => x.id === supEmpInput);
    if (!emp) return;

    const newItem: SupportItem = {
      id: `SP-${103 + supports.length}`,
      reqStore: reqStoreInput,
      supStore: emp.home,
      empId: supEmpInput,
      reason,
      hours,
      done: false,
      costTo: supCostInput,
    };

    setSupports((prev) => [newItem, ...prev]);
    setEmployees((prev) =>
      prev.map((e) => (e.id === supEmpInput ? { ...e, clockH: e.clockH + hours } : e))
    );
    setStatusFeed(`支援呼叫已建立：${emp.name} 支援 ${reqStoreInput} ${hours}h，已同步工時`);
  };

  const finishSupport = (id: string) => {
    setSupports((prev) => prev.map((sp) => (sp.id === id ? { ...sp, done: true } : sp)));
  };

  const fixClock = (empId: string) => {
    let targetName = "";
    let targetSchedH = 0;
    setEmployees((prev) =>
      prev.map((e) => {
        if (e.id !== empId) return e;
        targetName = e.name;
        targetSchedH = e.schedH;
        return { ...e, clockH: e.schedH, anomaly: false };
      })
    );
    if (targetName) {
      setStatusFeed(`已核對 ${targetName} 打卡時數為 ${targetSchedH}h`);
    }
  };

  const calcEmp = (e: Employee) => {
    const bonusVal = Number(bonusStd) || 1500;
    const supRateVal = Number(supRateStd) || 60;
    const supH = supports.filter((x) => x.empId === e.id).reduce((a, b) => a + b.hours, 0);
    const basePay = e.type === "FULL_TIME" ? e.base : e.clockH * e.rate;
    const otH = Math.max(0, e.clockH - e.schedH);
    const otUnit =
      e.type === "FULL_TIME" ? Math.round((e.base / 240) * 1.34) : Math.round(e.rate * 1.34);
    const otPay = otH * otUnit;
    const supPay = supH * supRateVal;
    const bonus = e.late === 0 ? bonusVal : 0;
    return { supH, basePay, otH, otPay, supPay, bonus, total: basePay + otPay + supPay + bonus };
  };

  const postToFinance = (storeName: string) => {
    setStores((prev) =>
      prev.map((st) =>
        st.name === storeName ? { ...st, posted: true, at: "2026-12-15 21:00" } : st
      )
    );
    setStatusFeed(`已拋轉「${storeName}」薪資費用至財務會計`);
  };

  const selectedEmp = employees.find((e) => e.id === selectedEmpId) || employees[0];
  const selectedCalc = calcEmp(selectedEmp);
  const activeSupRate = Number(supRateStd) || 60;

  return (
    <div className="px-hr-scope">
      <div className="container">
        <div className="hero-card">
          <div className="hero-top">
            <div>
              <div className="hero-title" style={{ fontSize: 20 }}>門市排班與支援作業看板</div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <select
                id="storeFilter"
                className="px-field-select"
                style={{
                  width: "auto",
                  height: 30,
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 700,
                }}
                value={store}
                onChange={(e) => onStoreChange(e.target.value)}
              >
                <option value="台北大安店">台北大安店</option>
                <option value="台北信義店">台北信義店</option>
                <option value="新北板橋店">新北板橋店</option>
              </select>
            </div>
          </div>

          <div className="sub-tabs">
            <button
              type="button"
              className={`sub-tab ${tab === "roster" ? "active" : ""}`}
              onClick={() => setTab("roster")}
            >
              <div className="t-head">
                <span>員工主檔與技能標籤</span>

              </div>

            </button>

            <button
              type="button"
              className={`sub-tab ${tab === "schedule" ? "active" : ""}`}
              onClick={() => setTab("schedule")}
            >
              <div className="t-head">
                <span>早晚班排班與請支援收銀</span>

              </div>

            </button>

            <button
              type="button"
              className={`sub-tab ${tab === "payroll" ? "active" : ""}`}
              onClick={() => setTab("payroll")}
            >
              <div className="t-head">
                <span>打卡排班自動計薪</span>

              </div>

            </button>

            <button
              type="button"
              className={`sub-tab ${tab === "finance" ? "active" : ""}`}
              onClick={() => setTab("finance")}
            >
              <div className="t-head">
                <span>財務會計與門市淨利</span>

              </div>

            </button>
          </div>

          <div className="feed-bar">
            <span>
              <strong>跨模組串接線：</strong> 技能與排班 ↔ 打卡／支援接單 → 自動計薪 → 財務薪資費用／門市淨利
            </span>
            <span style={{ color: "#0A2472", fontWeight: 700 }}>{statusFeed}</span>
          </div>
        </div>

        {/* 1. 員工主檔與技能標籤 */}
        {tab === "roster" && (
          <div className="grid-2">
            <div className="panel-card">
              <div className="panel-header-row">
                <div>
                  <div className="panel-title">員工主檔與技能資格矩陣</div>
                </div>
                <button
                  type="button"
                  className="btn-add-emp"
                  onClick={() => setShowAddEmpForm((prev) => !prev)}
                >
                  {showAddEmpForm ? "收合表單 ×" : "+ 新增員工"}
                </button>
              </div>

              <div className="panel-desc">點選技能標籤可切換模擬認證狀態。</div>

              {showAddEmpForm && (
                <form className="add-emp-box" onSubmit={handleAddEmployee}>
                  <div className="item-title" style={{ marginBottom: 8 }}>
                    建立新員工資料
                  </div>
                  <div className="form-grid-2">
                    <div>
                      <span className="field-label">員工姓名</span>
                      <input
                        className="px-field-input"
                        placeholder="例如：王小明"
                        value={empNameInput}
                        onChange={(e) => setEmpNameInput(e.target.value)}
                      />
                    </div>
                    <div>
                      <span className="field-label">主門市</span>
                      <select
                        className="px-field-select"
                        value={empHomeInput}
                        onChange={(e) => setEmpHomeInput(e.target.value)}
                      >
                        <option value="台北大安店">台北大安店</option>
                        <option value="台北信義店">台北信義店</option>
                        <option value="新北板橋店">新北板橋店</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-grid-2">
                    <div>
                      <span className="field-label">聘僱型態</span>
                      <select
                        className="px-field-select"
                        value={empTypeInput}
                        onChange={(e) =>
                          setEmpTypeInput(e.target.value as "FULL_TIME" | "PART_TIME")
                        }
                      >
                        <option value="PART_TIME">PT 計時</option>
                        <option value="FULL_TIME">正職月薪</option>
                      </select>
                    </div>
                    <div>
                      <span className="field-label">每月排班時數 (hr)</span>
                      <input
                        className="px-field-input"
                        type="number"
                        min={8}
                        max={240}
                        value={empSchedHInput}
                        onChange={(e) => setEmpSchedHInput(Number(e.target.value))}
                      />
                    </div>
                  </div>

                  <div className="form-grid-2">
                    {empTypeInput === "FULL_TIME" ? (
                      <div>
                        <span className="field-label">正職底薪 (NT$)</span>
                        <input
                          className="px-field-input"
                          type="number"
                          step={500}
                          value={empBaseInput}
                          onChange={(e) => setEmpBaseInput(Number(e.target.value))}
                        />
                      </div>
                    ) : (
                      <div>
                        <span className="field-label">PT 時薪 (NT$/hr)</span>
                        <input
                          className="px-field-input"
                          type="number"
                          step={5}
                          value={empRateInput}
                          onChange={(e) => setEmpRateInput(Number(e.target.value))}
                        />
                      </div>
                    )}
                    <div>
                      <span className="field-label">初始狀態</span>
                      <input
                        className="px-field-input"
                        readOnly
                        value="全勤・出勤正常"
                      />
                    </div>
                  </div>

                  <span className="field-label">技能資格勾選</span>
                  <div className="skill-check-row">
                    {SKILLS.map((sk) => (
                      <label key={sk} className="skill-check-label">
                        <input
                          type="checkbox"
                          checked={empSkillsInput.includes(sk)}
                          onChange={() => toggleNewEmpSkill(sk)}
                        />
                        <span>{sk}</span>
                      </label>
                    ))}
                  </div>

                  <button type="submit" className="btn-black">
                    確認新增員工
                  </button>
                </form>
              )}

              <div style={{ overflowX: "auto" }}>
                <table className="px-matrix-table" style={{ minWidth: 520 }}>
                <thead>
                  <tr>
                    <th>人員</th>
                    <th>主門市</th>
                    <th>收銀資格</th>
                    <th>生鮮處理</th>
                    <th>熟食烘焙</th>
                    <th>堆高機證照</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <strong>{e.name}</strong>
                        <div style={{ fontSize: 10, color: "#6B7280" }}>
                          {e.type === "FULL_TIME" ? "正職" : "PT"}
                        </div>
                      </td>
                      <td>{e.home}</td>
                      {SKILLS.map((sk) => {
                        const ok = e.skills.includes(sk);
                        return (
                          <td key={sk}>
                            <button
                              type="button"
                              className={`tag ${ok ? "tag-blue" : "tag-gray"}`}
                              onClick={() => toggleSkill(e.id, sk)}
                            >
                              {ok ? "已認證" : "未認證"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>

            <div className="panel-card">
              <div className="panel-title">證照提醒</div>

              <div className="item-box">
                <div className="row-top">
                  <div>
                    <div className="item-title">陳志明・堆高機證照</div>
                    <div className="item-meta">主門市：台北大安店・12 天後到期</div>
                  </div>
                  <span className="tag tag-part">即將到期</span>
                </div>
                <div className="row-bottom" style={{ marginTop: 8, color: "#6B7280" }}>
                  <span>建議安排複訓與班表提醒</span>
                  <button
                    type="button"
                    className="tag tag-blue"
                    onClick={() => setTab("schedule")}
                  >
                    去排班 →
                  </button>
                </div>
              </div>

              <div className="item-box">
                <div className="row-top">
                  <div>
                    <div className="item-title">收銀資格人力池</div>
                    <div className="item-meta">支援櫃台尖峰結帳與跨店調度</div>
                  </div>
                  <span className="tag tag-paid">{cashierEmployees.length} 人具資格</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. 排班工作區 與 請支援收銀工作區（分開兩大工作區） */}
        {tab === "schedule" && (
          <div className="grid-2">
            {/* 左側工作區：早晚班排班中心 */}
            <div className="panel-card">
              <div className="panel-header-row">
                <div>
                  <div className="panel-title">早晚班排班作業</div>
                </div>
                <button
                  type="button"
                  className="btn-add-emp"
                  onClick={() => setShowAddShiftForm((prev) => !prev)}
                >
                  {showAddShiftForm ? "收合 ×" : "+ 新增班別"}
                </button>
              </div>
              <div className="panel-desc">點選已排班人員可移除班次。</div>

              {showAddShiftForm && (
                <form className="add-emp-box" onSubmit={handleAddShift}>
                  <div className="form-grid-2">
                    <div>
                      <span className="field-label">班別名稱與時段</span>
                      <input
                        className="px-field-input"
                        value={newShiftName}
                        onChange={(e) => setNewShiftName(e.target.value)}
                      />
                    </div>
                    <div>
                      <span className="field-label">需求收銀人數</span>
                      <input
                        className="px-field-input"
                        type="number"
                        min={1}
                        max={8}
                        value={newShiftNeed}
                        onChange={(e) => setNewShiftNeed(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn-black">
                    加入新班別
                  </button>
                </form>
              )}

              {shifts.map((s) => {
                const cashiers = s.staff.filter((id) =>
                  employees.find((e) => e.id === id)?.skills.includes("收銀資格")
                ).length;
                const pct = Math.min(100, Math.round((cashiers / s.need) * 100));
                const availableToAdd = employees.filter((e) => !s.staff.includes(e.id));

                return (
                  <div key={s.id} className="item-box">
                    <div className="row-top">
                      <div>
                        <div className="item-title">{s.name}</div>
                        <div className="item-meta">
                          已排 {s.staff.length} 人・收銀資格配置：{cashiers} / {s.need} 人
                        </div>
                      </div>
                      <span className={`tag ${cashiers >= s.need ? "tag-paid" : "tag-part"}`}>
                        {cashiers >= s.need ? "已達標" : "待補人力"}
                      </span>
                    </div>

                    <div className="prog-track">
                      <div className="prog-fill" style={{ width: `${pct}%` }} />
                    </div>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                      {s.staff.map((id) => {
                        const emp = employees.find((x) => x.id === id);
                        if (!emp) return null;
                        const hasCashier = emp.skills.includes("收銀資格");
                        return (
                          <button
                            key={id}
                            type="button"
                            className={`tag ${hasCashier ? "tag-blue" : "tag-gray"}`}
                            onClick={() => toggleShiftEmp(s.id, id)}
                            title="點擊移除此班別"
                          >
                            {emp.name}
                            {hasCashier ? " (收銀)" : ""} ×
                          </button>
                        );
                      })}
                    </div>

                    <div className="shift-assign-row">
                      <span className="item-meta" style={{ marginTop: 0 }}>
                        快速排班指派：
                      </span>
                      <select
                        className="px-shift-select"
                        value=""
                        onChange={(e) => {
                          if (e.target.value) {
                            toggleShiftEmp(s.id, e.target.value);
                          }
                        }}
                      >
                        <option value="">+ 選擇人員排入此班</option>
                        {availableToAdd.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name}（{emp.home}
                            {emp.skills.includes("收銀資格") ? "・收銀" : ""}）
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 右側工作區：請支援收銀工作區 */}
            <div className="panel-card">
              <div className="panel-title">請支援收銀調度</div>
              <div className="panel-desc">回報支援後自動計入工時與成本。</div>

              <div className="item-box" style={{ background: "#FAFAFA" }}>
                <div className="form-grid-2">
                  <div>
                    <span className="field-label">呼叫門市</span>
                    <select
                      className="px-field-select"
                      value={reqStoreInput}
                      onChange={(e) => setReqStoreInput(e.target.value)}
                    >
                      <option value="台北大安店">台北大安店</option>
                      <option value="台北信義店">台北信義店</option>
                      <option value="新北板橋店">新北板橋店</option>
                    </select>
                  </div>

                  <div>
                    <span className="field-label">支援人員（具收銀）</span>
                    <select
                      className="px-field-select"
                      value={supEmpInput}
                      onChange={(e) => setSupEmpInput(e.target.value)}
                    >
                      {cashierEmployees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}（{e.home}）
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-grid-2">
                  <div>
                    <span className="field-label">支援時數 (hr)</span>
                    <input
                      className="px-field-input"
                      type="number"
                      min={1}
                      max={8}
                      value={supHoursInput}
                      onChange={(e) => setSupHoursInput(Number(e.target.value))}
                    />
                  </div>

                  <div>
                    <span className="field-label">成本歸屬</span>
                    <select
                      className="px-field-select"
                      value={supCostInput}
                      onChange={(e) =>
                        setSupCostInput(e.target.value as "REQUEST_STORE" | "SUPPORT_STORE")
                      }
                    >
                      <option value="REQUEST_STORE">受援門市承擔</option>
                      <option value="SUPPORT_STORE">派出門市承擔</option>
                    </select>
                  </div>
                </div>

                <div style={{ marginBottom: 8 }}>
                  <span className="field-label">支援原因</span>
                  <input
                    className="px-field-input"
                    value={supReasonInput}
                    onChange={(e) => setSupReasonInput(e.target.value)}
                  />
                </div>

                <button type="button" className="btn-black" onClick={createSupport}>
                  送出請支援收銀呼叫
                </button>
                <button
                  type="button"
                  className="btn-slate"
                  onClick={() => setTab("payroll")}
                >
                  前往自動計薪核對工時
                </button>
              </div>

              {supports.map((sp) => {
                const emp = employees.find((e) => e.id === sp.empId);
                return (
                  <div key={sp.id} className="item-box">
                    <div className="row-top">
                      <div>
                        <div className="item-title">
                          {emp ? emp.name : sp.empId}（{sp.supStore} → {sp.reqStore}）
                        </div>
                        <div className="item-meta">
                          {sp.reason}・{sp.hours} 小時
                        </div>
                      </div>
                      <span className={`tag ${sp.done ? "tag-paid" : "tag-part"}`}>
                        {sp.done ? "已結算" : "支援中"}
                      </span>
                    </div>
                    <div className="row-bottom" style={{ marginTop: 8 }}>
                      <span style={{ color: "#0A2472" }}>
                        歸屬：{sp.costTo === "REQUEST_STORE" ? sp.reqStore : sp.supStore}
                      </span>
                      {!sp.done ? (
                        <button
                          type="button"
                          className="tag tag-blue"
                          onClick={() => finishSupport(sp.id)}
                        >
                          回報結束
                        </button>
                      ) : (
                        <span style={{ color: "#6B7280" }}>已入工時</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. 打卡排班自動計薪 */}
        {tab === "payroll" && (
          <div className="grid-2">
            <div className="panel-card">
              <div className="panel-title">出勤打卡核對與薪資總額</div>
              <div className="panel-desc">選擇員工查看薪資明細。</div>

              {employees.map((e) => {
                const c = calcEmp(e);
                const active = e.id === selectedEmp.id;
                return (
                  <div
                    key={e.id}
                    className={`item-box ${active ? "selected" : ""}`}
                    style={{ cursor: "pointer" }}
                    onClick={() => setSelectedEmpId(e.id)}
                  >
                    <div className="row-top">
                      <div>
                        <div className="item-title">
                          {e.name}（{e.home}）
                        </div>
                        <div className="item-meta">
                          排班 {e.schedH}h / 打卡 {e.clockH}h / 支援 {c.supH}h
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div className="item-title" style={{ color: "#0A2472" }}>
                          NT$ {c.total.toLocaleString()}
                        </div>
                        {e.anomaly ? (
                          <button
                            type="button"
                            className="tag tag-unpaid"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              fixClock(e.id);
                            }}
                          >
                            打卡落差・一鍵同步
                          </button>
                        ) : (
                          <span className="tag tag-paid">出勤正常</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="panel-card">
              <div className="panel-title">薪資明細與試算（{selectedEmp.name}）</div>


              <div className="item-box" style={{ background: "#FAFAFA" }}>
                <div className="form-grid-2">
                  <div>
                    <span className="field-label">全勤獎金標準 (NT$)</span>
                    <input
                      className="px-field-input"
                      type="number"
                      step={100}
                      value={bonusStd}
                      onChange={(e) => setBonusStd(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <span className="field-label">支援收銀津貼 (NT$/hr)</span>
                    <input
                      className="px-field-input"
                      type="number"
                      step={10}
                      value={supRateStd}
                      onChange={(e) => setSupRateStd(Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              <div className="item-box">
                <div className="row-bottom" style={{ padding: "6px 0" }}>
                  <span>本薪／時薪</span>
                  <span>NT$ {selectedCalc.basePay.toLocaleString()}</span>
                </div>
                <div className="row-bottom" style={{ padding: "6px 0" }}>
                  <span>加班費（超時 {selectedCalc.otH}h）</span>
                  <span>NT$ {selectedCalc.otPay.toLocaleString()}</span>
                </div>
                <div className="row-bottom" style={{ padding: "6px 0" }}>
                  <span>請支援收銀津貼（{selectedCalc.supH}h）</span>
                  <span>NT$ {selectedCalc.supPay.toLocaleString()}</span>
                </div>
                <div className="row-bottom" style={{ padding: "6px 0" }}>
                  <span>全勤獎金（{selectedEmp.late === 0 ? "符合" : "未達標"}）</span>
                  <span>NT$ {selectedCalc.bonus.toLocaleString()}</span>
                </div>
                <div
                  className="row-bottom"
                  style={{
                    paddingTop: 10,
                    marginTop: 6,
                    borderTop: "1px solid #E5E7EB",
                    fontSize: 14,
                    color: "#0A2472",
                  }}
                >
                  <span>本月應發總額</span>
                  <span>NT$ {selectedCalc.total.toLocaleString()}</span>
                </div>
              </div>

              <button
                type="button"
                className="btn-slate"
                onClick={() => setTab("finance")}
              >
                彙整各門市薪資總額並拋轉財務會計
              </button>
            </div>
          </div>
        )}

        {/* 4. 財務會計與門市淨利 */}
        {tab === "finance" && (
          <div className="panel-card">
            <div className="panel-title">各門市人事薪資總額拋轉財務會計</div>
            <div className="panel-desc">試算包含跨店支援費用。</div>

            <div className="grid-3">
              {stores.map((st) => {
                const homeSum = employees
                  .filter((e) => e.home === st.name)
                  .reduce((s, e) => s + calcEmp(e).total, 0);

                const supCost = supports.reduce((s, sp) => {
                  const target = sp.costTo === "REQUEST_STORE" ? sp.reqStore : sp.supStore;
                  return target === st.name ? s + sp.hours * (195 + activeSupRate) : s;
                }, 0);

                const hrTotal = homeSum + supCost;
                const net = st.gp - hrTotal;
                const pct = Math.min(100, Math.max(10, Math.round((net / st.gp) * 100)));

                return (
                  <div
                    key={st.code}
                    className="item-box"
                    style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 16 }}
                  >
                    <div className="row-top">
                      <div>
                        <div className="item-title">{st.name}</div>
                        <div className="item-meta">代碼 {st.code}</div>
                      </div>
                      <span className={`tag ${st.posted ? "tag-paid" : "tag-part"}`}>
                        {st.posted ? "已拋轉" : "未拋轉"}
                      </span>
                    </div>

                    <div className="prog-track">
                      <div className="prog-fill" style={{ width: `${pct}%` }} />
                    </div>

                    <div className="row-bottom" style={{ marginBottom: 4 }}>
                      <span>本門市薪資</span>
                      <span>NT$ {homeSum.toLocaleString()}</span>
                    </div>
                    <div className="row-bottom" style={{ marginBottom: 4 }}>
                      <span>支援分攤</span>
                      <span>NT$ {supCost.toLocaleString()}</span>
                    </div>
                    <div className="row-bottom" style={{ marginBottom: 4, color: "#0A2472" }}>
                      <span>人事薪資總額</span>
                      <span>NT$ {hrTotal.toLocaleString()}</span>
                    </div>
                    <div className="row-bottom" style={{ marginBottom: 4, color: "#6B7280" }}>
                      <span>參考毛利</span>
                      <span>NT$ {st.gp.toLocaleString()}</span>
                    </div>
                    <div
                      className="row-bottom"
                      style={{
                        marginTop: 8,
                        paddingTop: 8,
                        borderTop: "1px solid #E5E7EB",
                        color: "#065F46",
                      }}
                    >
                      <span>預估門市淨利</span>
                      <span>NT$ {net.toLocaleString()}</span>
                    </div>

                    {st.at && <div className="item-meta" style={{ marginTop: 6 }}>拋轉時間：{st.at}</div>}

                    <button
                      type="button"
                      className="btn-black"
                      style={{ marginTop: 10 }}
                      onClick={() => postToFinance(st.name)}
                    >
                      {st.posted ? "重新拋轉至財務會計" : "拋轉至財務會計"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
