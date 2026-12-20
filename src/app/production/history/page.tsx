"use client";
import { useErpData } from "@/hooks/useErpData";
import { useState } from "react";
export default function History() {
  const { snapshot, notice } = useErpData(),
    [q, set] = useState("");
  if (!snapshot) return <p>{notice?.text || "載入中…"}</p>;
  const d = snapshot.tables,
    rows: string[][] = [];
  function add(
    time: string,
    id: string,
    batch: string,
    type: string,
    n: number,
  ) {
    const b = d.product_batches.find((x) => x.id === batch);
    rows.push([
      time,
      type,
      id,
      d.products.find((x) => x.id === b?.product_id)?.name || batch,
      b?.batch_number || batch,
      (n > 0 ? "+" : "") + n,
    ]);
  }
  for (const r of d.receiving_records)
    add(r.received_at, r.id, r.batch_id, "驗收入庫", r.accepted_qty);
  for (const r of d.replenishment_records) {
    add(r.replenished_at, r.id, r.batch_id, "倉庫調出", -r.replenishment_qty);
    add(r.replenished_at, r.id, r.batch_id, "賣場調入", r.replenishment_qty);
  }
  for (const r of d.stock_count_items) {
    const c = d.stock_counts.find(
      (x) => x.id === r.stock_count_id && x.count_status === "APPROVED",
    );
    if (c)
      add(
        c.approved_at || c.count_date,
        c.id,
        d.inventory.find((x) => x.id === r.inventory_id)?.batch_id || "",
        "盤點調整",
        r.difference_qty,
      );
  }
  for (const r of d.sales_order_items)
    add(
      d.sales_orders.find((x) => x.id === r.order_id)?.created_at || "",
      r.order_id,
      r.batch_id || "",
      "銷售",
      -r.quantity,
    );
  for (const r of d.scrap_records)
    add(r.created_at, r.id, r.batch_id, "報廢", -r.scrap_qty);
  const visible = rows
    .filter((x) => x.join(" ").includes(q))
    .sort((a, b) => b[0].localeCompare(a[0]));
  return (
    <>
      <h1 className="mb-4">庫存異動</h1>
      <section className="panel">
        <div className="tools">
          <input
            type="search"
            className="px-input"
            placeholder="搜尋單號、商品、批號"
            value={q}
            onChange={(e) => set(e.target.value)}
          />
          <small>依可查閱的來源單據彙整</small>
        </div>
        <div className="overflow-auto">
          <table className="whitespace-nowrap">
            <thead>
              <tr>
                {["時間", "作業", "來源單號", "商品", "批號", "異動量"].map(
                  (x) => (
                    <th key={x}>{x}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {visible.map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j} className={j === 5 ? "text-right" : ""}>
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!visible.length && <p className="my-5 sub">無符合條件的異動紀錄</p>}
      </section>
    </>
  );
}
