"use client";

import {Team} from "@/components/Team";
import { useState } from "react";
import { HrWorkspace } from "@/components/hr/HrWorkspace";
import PxMartHrWorkspace from "@/components/hr/PxMartHrWorkspace";

export default function HrPage() {
  const [mode, setMode] = useState<"dashboard" | "db" | "team">("db");

  return (
    <div>


      <div className="workTabs mb-6">
        <button
          type="button"
          onClick={() => setMode("dashboard")}
          className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
            mode === "dashboard"
              ? "bg-px-navy text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          }`}
        >
          排班規劃（僅供試算）
        </button>
        <button
          type="button"
          onClick={() => setMode("db")}
          className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
            mode === "db"
              ? "bg-px-navy text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          }`}
        >
          人事、出勤與薪資
        </button>
        <button className="px-3 py-2 text-sm font-semibold" aria-pressed={mode==="team"} onClick={()=>setMode("team")}>員工建檔與帳號</button>
      </div>

      {mode==="team"?<Team/>:mode === "dashboard" ? <PxMartHrWorkspace /> : <HrWorkspace onEnroll={()=>setMode("team")}/>}
    </div>
  );
}
