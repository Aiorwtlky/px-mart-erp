"use client";

import Link from "next/link";
import { useState } from "react";
import { useErpData } from "@/hooks/useErpData";
import { formatNtd } from "@/lib/formatters";
import { NoticeBanner } from "@/components/layout/NoticeBanner";
import { PageHeader } from "@/components/ui/PageHeader";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

const FLOWS = [
  {
    code: "流程一",
    title: "門市 POS 與小時達結帳作業",
    from: "銷售與行銷",
    to: "生產製造與庫存、財務會計、人力資源",
    summary: "收銀完成後自動扣減賣場陳列庫存，建立銷售收款明細與銷貨傳票，並提供尖峰單量作為排班依據。",
    href: "/marketing",
  },
  {
    code: "流程二",
    title: "生鮮與即期品報廢損失認列",
    from: "銷售與行銷",
    to: "生產製造與庫存、財務會計",
    summary: "門市登記報廢數量後，依商品批號進貨單價計算成本損失，同步扣減庫存並產生報廢損失傳票。",
    href: "/marketing",
  },
  {
    code: "流程三",
    title: "採購到貨驗收與應付帳款立帳",
    from: "生產與庫存",
    to: "財務會計",
    summary: "供應商到貨驗收合格入庫後，自動依允收數量與進價建立應付帳款發票，供財務沖銷付款。",
    href: "/production/procurement",
  },
  {
    code: "流程四",
    title: "門市庫存盤點與盤盈虧調帳",
    from: "生產與庫存",
    to: "財務會計",
    summary: "主管核准門市盤點差異後，自動調整帳面庫存並依進價成本認列盤盈收入或盤損費用傳票。",
    href: "/production/operations",
  },
  {
    code: "流程五",
    title: "排班出勤核算與薪資撥款",
    from: "人力資源",
    to: "財務會計",
    summary: "人力資源試算正職與計時薪資並確認清冊後，拋轉財務中心執行銀行轉帳撥款並入帳薪資費用。",
    href: "/hr",
  },
  {
    code: "流程六",
    title: "門市日結對帳與會計期間關帳",
    from: "財務會計",
    to: "全公司帳務控管",
    summary: "彙總門市每日現金、信用卡與電子支付收款，覆核現金短溢後自動立帳，並支援月結期間鎖帳。",
    href: "/finance/ledger",
  },
  {
    code: "流程七",
    title: "營業費用報銷與審核撥款",
    from: "財務會計",
    to: "總帳總表",
    summary: "門市與總公司提報冷鏈維修、耗材等費用申請，經主管核准撥款後自動立帳營業費用傳票。",
    href: "/finance/payables",
  },
];

export default function IntegrationPage() {
  const { snapshot, busy, notice, clearNotice, mutate } = useErpData();
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  return (
    <div>
      <NoticeBanner notice={notice} onClose={clearNotice} />

      <PageHeader
        title="部門概況"
        description="檢視銷售與行銷、生產製造與庫存、人力資源與財務會計四大部門之間的資料串接與總帳拋轉流程。"
        actions={
          <>
            <Link href="/finance/ledger" className="px-btn px-btn-navy">
              檢視已過帳傳票（{snapshot?.kpis.posted_vouchers_count ?? 0} 張）
            </Link>

          </>
        }
      />

      <div role="group" aria-label="部門摘要" className="mb-6 flex flex-wrap gap-x-6 gap-y-1 text-sm text-neutral-600 tabular-nums">
        <span>銷售額 <strong className="text-px-ink">{formatNtd(snapshot?.kpis.total_sales_revenue ?? 0)}</strong></span>
        <span>庫存 <strong className="text-px-ink">{snapshot?.kpis.total_inventory_units ?? 0} 件</strong></span>
        <span>在職 <strong className="text-px-ink">{snapshot?.kpis.active_employees_count ?? 0} 人</strong></span>
        <span>已過帳傳票 <strong className="text-px-ink">{snapshot?.kpis.posted_vouchers_count ?? 0} 張</strong></span>
      </div>

      {/* 7 Cross-Module Flows */}
      <section className="px-card p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">單據流向</h2>

          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {FLOWS.map((flow) => (
            <div
              key={flow.code}
              className="flex flex-col justify-between border-t border-neutral-200 py-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">{flow.title}</h3>
                  <Link
                    href={flow.href}
                    className="whitespace-nowrap text-xs font-semibold text-px-navy hover:underline"
                  >
                    開啟作業
                  </Link>
                </div>

                <div className="mt-1.5 text-xs text-slate-500">

                  {flow.from} → {flow.to}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{flow.summary}</p>
              </div>
            </div>
          ))}
        </div>
      </section>


    </div>
  );
}
