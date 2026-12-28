"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import { useUser } from "@/components/Session";
import { useErpData } from "@/hooks/useErpData";
import {
  formatNtd,
  todayDate,
  PRODUCT_IMAGE_MAP,
  labelZh,
} from "@/lib/formatters";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { NoticeBanner } from "@/components/layout/NoticeBanner";
import "./shelf.css";

import { pxCatalog, pxProduct } from "@/lib/pxCatalog";
export default function Inventory() {
  const user = useUser(),
    { snapshot, notice, refresh, clearNotice, mutate, busy } = useErpData();
  const [q, query] = useState(""),
    [temp, setTemp] = useState(""),
    [expiry, filter] = useState(""),
    [loc, place] = useState(""),
    [key, pick] = useState(""),
    [qty, setQty] = useState(1),
    [confirm, ask] = useState(false);
  const [preview, setPreview] = useState(false);
  const [moved, move] = useState<Record<string, number>>({});
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    query(params.get("q") || "");
    setPreview(params.get("catalog") === "pxbox");
  }, []);
  const d = snapshot?.tables,
    t = todayDate();
  const sample = pxCatalog.map(
    ({
      id,
      name,
      image,
      sample: [spec, unit, storage_type, warehouse, sales, unit_cost, days],
    }) => {
      const n = moved[id] || 0;
      return {
        p: { id: String(id), name, barcode: spec, unit, storage_type },
        b: {
          id: String(id),
          batch_number: "PX-" + id.slice(-3),
          unit_cost,
          expiry_date: new Date(Date.parse(t) + days * 86400000)
            .toISOString()
            .slice(0, 10),
        },
        w: warehouse - n,
        f: sales + n,
        days,
        wh: { id: "" },
        floor: { id: "" },
        image,
      };
    },
  );
  const rows = preview
    ? sample
    : (d?.product_batches || [])
        .flatMap((b) => {
          const p = d?.products.find((x) => x.id === b.product_id),
            stock = d?.inventory.filter((x) => x.batch_id === b.id) || [];
          if (!p || !stock.length) return [];
          const wh = stock.find((i) => i.storage_location === "WAREHOUSE"),
            floor = stock.find((i) => i.storage_location === "SALES_FLOOR"),
            w = wh?.quantity ?? 0,
            f = floor?.quantity ?? 0;
          const days = b.expiry_date
            ? (Date.parse(b.expiry_date) - Date.parse(t)) / 86400000
            : Infinity;
          return [
            {
              p,
              b,
              w,
              f,
              wh,
              floor,
              days,
              image: pxProduct(p.id, p.name)?.image ?? PRODUCT_IMAGE_MAP[p.id],
            },
          ];
        })
        .sort(
          (a, b) =>
            Number(a.days < 0) - Number(b.days < 0) ||
            a.days - b.days ||
            b.w - a.w,
        );
  const shown = rows.filter(
    ({ p, b, days, wh, floor }) =>
      (!temp || p.storage_type === temp) &&
      (!loc || (loc === "wh" ? wh : floor)) &&
      (!expiry || (expiry === "past" ? days < 0 : days >= 0 && days <= 3)) &&
      [p.name, p.id, p.barcode, b.batch_number, b.id]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const entries = shown.flatMap((r) => [
    ...(r.wh && loc !== "floor"
      ? [{ r, quantity: r.w, storage_location: "WAREHOUSE" }]
      : []),
    ...(r.floor && loc !== "wh"
      ? [{ r, quantity: r.f, storage_location: "SALES_FLOOR" }]
      : []),
  ]);
  const loading = !preview && !d;
  const x = shown.find((r) => r.b.id === key) || shown[0];
  const source = x && pxProduct(x.p.id, x.p.name)?.url;
  function reset() {
    pick("");
    setQty(1);
    ask(false);
  }
  function csv() {
    const matrix = [
      [
        "商品編號",
        "品名",
        preview ? "規格" : "條碼",
        "批號",
        "效期",
        "倉庫",
        "賣場",
        "進貨單價",
        "存貨成本",
      ],
      ...shown.map(({ p, b, w, f }) => [
        p.id,
        p.name,
        p.barcode,
        b.batch_number,
        b.expiry_date,
        w,
        f,
        b.unit_cost,
        (w + f) * b.unit_cost,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        [
          "\ufeff" +
            matrix
              .map((r) =>
                r
                  .map(
                    (s) =>
                      '"' +
                      String(s ?? "")
                        .replace(/^[=+@-]/, " ")
                        .replaceAll('"', '""') +
                      '"',
                  )
                  .join(","),
              )
              .join("\r\n"),
        ],
        { type: "text/csv" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = (preview ? "全聯展示庫存-" : "門市庫存-") + t + ".csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className={preview ? "shelf catalogView" : "shelf"}>
      <NoticeBanner notice={notice} onClose={clearNotice} />

      <div className="grid items-start gap-6 lg:grid-cols-[1.22fr_1fr]">
        <section className="px-card p-4 sm:p-6">
          <div className="flex flex-wrap justify-between items-center gap-2 mt-1">
            <h2 className="font-bold text-xl">庫存清單</h2>
            <div className="flex gap-3 text-xs font-semibold">
              <a href={preview ? "/production" : "/production?catalog=pxbox"}>
                {preview ? "結束預覽" : "商品預覽"}
              </a>
              <button
                onClick={() => (preview ? location.reload() : void refresh())}
              >
                重新整理
              </button>
              {user.can("inventory.export") && (
                <button disabled={!entries.length} onClick={csv}>
                  匯出 CSV
                </button>
              )}
            </div>
          </div>
          <p className="text-xs text-neutral-600 mt-2 mb-4">
            {shown.length} 批　共 {entries.reduce((n, i) => n + i.quantity, 0)}{" "}
            件　存貨成本{" "}
            {formatNtd(
              entries.reduce((n, i) => n + i.r.b.unit_cost * i.quantity, 0),
            )}
          </p>
          <div className="grid grid-cols-3 gap-2 mb-4">
            <input
              style={{ gridColumn: "1/-1" }}
              className="px-input"
              type="search"
              aria-label="搜尋庫存"
              placeholder="商品名稱、編號或批號"
              value={q}
              onChange={(e) => {
                query(e.target.value);
                reset();
              }}
            />
            <select
              className="px-input"
              aria-label="溫層"
              value={temp}
              onChange={(e) => {
                setTemp(e.target.value);
                reset();
              }}
            >
              <option value="">全部溫層</option>
              <option value="CHILLED">冷藏</option>
              <option value="FROZEN">冷凍</option>
              <option value="AMBIENT">常溫</option>
            </select>
            <select
              className="px-input"
              aria-label="儲位"
              value={loc}
              onChange={(e) => {
                place(e.target.value);
                reset();
              }}
            >
              <option value="">全部儲位</option>
              <option value="wh">倉庫</option>
              <option value="floor">賣場</option>
            </select>
            <select
              className="px-input"
              aria-label="效期"
              value={expiry}
              onChange={(e) => {
                filter(e.target.value);
                reset();
              }}
            >
              <option value="">全部效期</option>
              <option value="soon">三日內到期</option>
              <option value="past">已過期</option>
            </select>
          </div>

          <div className="grid divide-y divide-neutral-200">
            {shown.map((r) => {
              const units =
                (loc === "floor" ? 0 : r.w) + (loc === "wh" ? 0 : r.f);
              return (
                <button
                  type="button"
                  key={r.b.id}
                  aria-pressed={x === r}
                  className="batchRow px-3 py-3 text-left hover:bg-neutral-50"
                  onClick={() => {
                    pick(r.b.id);
                    setQty(1);
                    if (innerWidth < 1024)
                      document
                        .getElementById("slip")
                        ?.scrollIntoView({ block: "start" });
                  }}
                >
                  <div className="flex items-center gap-3">
                    {r.image && (
                      <Image
                        width={48}
                        height={48}
                        className="object-contain w-12 h-12"
                        src={r.image}
                        alt=""
                      />
                    )}
                    <div className="flex-1">
                      <b className="text-sm">{r.p.name}</b>
                      <div className="text-xs text-neutral-600">
                        {r.b.batch_number}　{r.b.expiry_date || "無期限"}
                      </div>
                    </div>
                    <span
                      className={
                        "rounded-full border border-px-ink text-[11px] px-2 py-1 " +
                        (r.days <= 3 ? "bg-px-yellow" : "bg-px-mint")
                      }
                    >
                      {r.days < 0
                        ? "已過期"
                        : r.days <= 3
                          ? "即期"
                          : labelZh(r.p.storage_type)}
                    </span>
                  </div>
                  <div className="mt-2 flex justify-between text-xs">
                    <span>
                      門市倉庫　{r.w} {r.p.unit}
                    </span>
                    <span>
                      賣場　{r.f} {r.p.unit}
                    </span>
                    <b className="text-px-navy">
                      {formatNtd(units * r.b.unit_cost)}
                    </b>
                  </div>
                </button>
              );
            })}
            {!x && <p>{loading ? "載入中…" : "查無符合條件的庫存"}</p>}
          </div>
        </section>
        {x && (
          <section id="slip" className="slip px-card p-6">
            <h2 className="text-xl font-bold mt-1">批次明細</h2>
            {source ? (
              <a
                className="photoLink"
                href={source}
                target="_blank"
                rel="noreferrer"
              >
                <Image
                  className="photo"
                  src={x.image}
                  alt={x.p.name}
                  width={720}
                  height={480}
                  priority
                />
                <span>商品來源 ↗</span>
              </a>
            ) : (
              x.image && (
                <Image
                  className="photo"
                  src={x.image}
                  alt={x.p.name}
                  width={720}
                  height={480}
                  priority
                />
              )
            )}
            <div className="ticket">
              <div>
                {preview ? (
                  <strong className="specLabel">商品規格</strong>
                ) : (
                  <span className="bars" />
                )}
                {x.p.barcode}
              </div>
              <span>現有庫存</span>
              <b>{x.w + x.f}</b>
              {x.p.unit}
            </div>
            <div className="tear">
              <h3 className="font-bold text-lg mt-4">{x.p.name}</h3>
              <p>
                {x.b.batch_number}　·　進貨單價 {formatNtd(x.b.unit_cost)}
              </p>
              <div className="transfer">
                <span>
                  倉庫 <b>{x.w}</b> {x.p.unit}
                </span>
                →
                <span>
                  賣場 <b>{x.f}</b> {x.p.unit}
                </span>
              </div>
              {!preview && user.can("master.edit") && <details key={x.b.id+String(x.b.expiry_date)} className="my-3">
                <summary className="cursor-pointer font-bold text-blue-900">更正批號效期</summary>
                <form className="grid gap-2 py-2" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;
                  if(await mutate("/api/production",{action:"correct_expiry",payload:{id:x.b.id,previous:x.b.expiry_date,...Object.fromEntries(new FormData(form))}}))form.closest("details")?.removeAttribute("open")}}>
                  <label>包裝有效日期<input className="px-input" required type="date" name="expiry_date" defaultValue={x.b.expiry_date??""} min={"manufacture_date" in x.b?x.b.manufacture_date??undefined:undefined}/></label>
                  <label>更正原因<input className="px-input" required maxLength={60} name="reason"/></label>
                  <button className="px-btn px-btn-navy" disabled={busy}>儲存更正</button>
                </form></details>}
              {x.days < 0 ? (
                <p className="expiry">已過期，禁止補貨</p>
              ) : !x.w ? (
                <p>倉庫無庫存</p>
              ) : user.can("move.create") ? (
                <>
                  <div className="step">
                    <button
                      aria-label="減少"
                      disabled={qty <= 1}
                      onClick={() => setQty(qty - 1)}
                    >
                      −
                    </button>
                    <input
                      aria-label="補貨數量"
                      type="number"
                      min={1}
                      max={x.w}
                      value={qty || ""}
                      onChange={(e) => setQty(+e.target.value)}
                    />
                    <button
                      aria-label="增加"
                      disabled={qty >= x.w}
                      onClick={() => setQty(qty + 1)}
                    >
                      ＋
                    </button>
                    <button
                      disabled={
                        busy || qty < 1 || qty > x.w || !Number.isInteger(qty)
                      }
                      onClick={() => ask(true)}
                    >
                      {preview ? "模擬補貨" : "確認補貨"}
                    </button>
                  </div>
                  {qty >= 1 && qty <= x.w && (
                    <p>
                      補貨後　倉庫 {x.w - qty} {x.p.unit}　賣場 {x.f + qty}{" "}
                      {x.p.unit}
                    </p>
                  )}
                </>
              ) : (
                <p>有效日期　{x.b.expiry_date}</p>
              )}
            </div>
            <ConfirmDialog
              open={confirm}
              title={preview ? "模擬補貨（僅本頁）" : "確認補貨"}
              description={
                x.p.name +
                " · " +
                x.b.batch_number +
                "，從倉庫移至賣場 " +
                qty +
                " " +
                x.p.unit
              }
              busy={busy}
              onCancel={() => ask(false)}
              onConfirm={async () => {
                ask(false);
                if (preview) {
                  move((prev) => ({
                    ...prev,
                    [x.p.id]: (prev[x.p.id] || 0) + qty,
                  }));
                  setQty(1);
                  return;
                }
                if (
                  await mutate("/api/production", {
                    action: "replenish",
                    payload: {
                      warehouse_inventory_id: x.wh?.id,
                      replenishment_qty: qty,
                      store_id: user.store,
                    },
                  })
                )
                  setQty(1);
              }}
            />
          </section>
        )}
      </div>
    </div>
  );
}
