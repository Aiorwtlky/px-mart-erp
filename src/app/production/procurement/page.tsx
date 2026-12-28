"use client";
import { useState, useEffect, useRef } from "react";
import { useUser } from "@/components/Session";
import { useErpData } from "@/hooks/useErpData";
import { todayDate, formatNtd } from "@/lib/formatters";
import { NoticeBanner } from "@/components/layout/NoticeBanner";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
const status: Record<string, string> = {
  DRAFT: "草稿",
  SUBMITTED: "待審核",
  APPROVED: "待到貨",
  PARTIALLY_RECEIVED: "部分到貨",
  RECEIVED: "已驗收",
  CANCELLED: "已取消",
};
const empty = { product_id: "", ordered_qty: 1, unit_cost: 0 };
export default function Orders() {
  const u = useUser(),
    { snapshot, mutate, notice, clearNotice, busy } = useErpData();
  const [q, search] = useState(""),
    [filter, select] = useState(""),
    [id, pick] = useState(""),
    [line, receive] = useState(""),
    [items, set] = useState([empty]),
    [confirm, ask] = useState<any>(),
    [page, go] = useState(0),
    [qty, change] = useState(1),
    [reject, refuse] = useState(0);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    search(p.get("q") || "");
    select(p.get("status") || "");
  }, []);
  useEffect(() => {
    if (id) dlg.current?.showModal();
    else dlg.current?.close();
  }, [id]);
  useEffect(()=>{
    const product=new URLSearchParams(location.search).get("product");
    if(product&&snapshot&&u.can("procure.create")&&snapshot.tables.products.some(p=>p.id===product&&p.is_active)){
      history.replaceState(null,"",location.pathname);
      set([{...empty,product_id:product}]);pick("new");
    }
  },[snapshot,u]);
  if (!snapshot) return <p>{notice?.text || "載入中…"}</p>;
  const d = snapshot.tables,
    open = (s: string) => ["APPROVED", "PARTIALLY_RECEIVED"].includes(s),
    supplier = (id: string) => d.suppliers.find((x) => x.id === id)?.name,
    product = (id: string) => d.products.find((x) => x.id === id)?.name;
  const rows = d.purchase_orders.filter(
    (x) =>
      (!filter ||
        (filter === "open"
          ? open(x.order_status)
          : filter === x.order_status)) &&
      (x.id + supplier(x.supplier_id) + x.employee_id)
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const po = d.purchase_orders.find((x) => x.id === id),
    lines = d.purchase_order_items.filter((x) => x.purchase_order_id === id);
  const arrived = (i: string) =>
    d.receiving_records
      .filter((x) => x.purchase_order_item_id === i)
      .reduce((n, x) => n + x.received_qty, 0);
  const send = async (action: string, payload: object) => {
    if (await mutate("/api/production", { action, payload })) {
      pick("");
      receive("");
      set([empty]);
      go(0);
    }
    ask(null);
  };
  const buttons = (a: string, label: string) => (
    <button
      type="button"
      className="px-btn"
      disabled={busy}
      onClick={() => {
        dlg.current?.close();
        ask({ a, label });
      }}
    >
      {label}
    </button>
  );
  const banner = <NoticeBanner notice={notice} onClose={clearNotice} />;
  return (
    <>
      <div className="tools">
        <h1 className="mr-auto">採購與到貨驗收</h1>
        {u.can("procure.create") && (
          <button
            className="px-btn px-btn-navy"
            onClick={() => {
              clearNotice();
              pick("new");
            }}
          >
            ＋ 新增採購單
          </button>
        )}
      </div>
      {!id && banner}
      <section className="panel">
        <div className="tools">
          <input
            type="search"
            className="px-input"
            placeholder="單號、供應商或員工編號"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              go(0);
            }}
          />
          <select
            className="px-input"
            aria-label="採購狀態"
            value={filter}
            onChange={(e) => {
              select(e.target.value);
              go(0);
            }}
          >
            <option value="">全部狀態</option>
            <option value="open">尚待交貨</option>
            {Object.entries(status).map(([s, v]) => (
              <option key={s} value={s}>
                {v}
              </option>
            ))}
          </select>
          <button
            className="ink"
            onClick={() => {
              search("");
              select("");
              go(0);
            }}
          >
            清除
          </button>
        </div>
        <div className="overflow-auto">
          <table className="whitespace-nowrap">
            <thead>
              <tr>
                {[
                  "採購單號",
                  "供應商",
                  "建立人",
                  "預計到貨",
                  "採購金額",
                  "狀態",
                  "操作",
                ].map((n) => (
                  <th className={n === "採購金額" ? "text-right" : ""} key={n}>
                    {n}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(page * 15, page * 15 + 15).map((x) => (
                <tr key={x.id}>
                  <td>
                    <b>{x.id}</b>
                    <small className="block sub">{x.order_date}</small>
                  </td>
                  <td>{supplier(x.supplier_id)}</td>
                  <td>{x.employee_id}</td>
                  <td>{x.expected_delivery_date}</td>
                  <td className="text-right">{formatNtd(x.total_amount)}</td>
                  <td
                    className={
                      open(x.order_status)
                        ? "ink"
                        : x.order_status === "SUBMITTED"
                          ? "text-amber-700"
                          : "text-slate-600"
                    }
                  >
                    {status[x.order_status]}
                  </td>
                  <td>
                    <button
                      onClick={() => {
                        clearNotice();
                        pick(x.id);
                        receive("");
                      }}
                    >
                      {open(x.order_status) && u.can("receive.create")
                        ? "驗收"
                        : "明細"}{" "}
                      ›
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="tools mt-4">
          <span className="mr-auto sub">
            {rows.length ? "共 " + rows.length + " 筆" : "查無符合條件的採購單"}
          </span>
          <button disabled={!page} onClick={() => go(page - 1)}>
            上一頁
          </button>
          {page + 1}
          <button
            disabled={(page + 1) * 15 >= rows.length}
            onClick={() => go(page + 1)}
          >
            下一頁
          </button>
        </div>
      </section>
      <dialog ref={dlg} onCancel={() => pick("")}>
        <div className="tools">
          <h2 className="mr-auto">
            {po ? po.id + "　" + status[po.order_status] : "新增採購單"}
          </h2>
          <button type="button" onClick={() => pick("")}>
            關閉 ×
          </button>
        </div>
        {banner}
        {id === "new" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const submit = (e.nativeEvent as SubmitEvent)
                .submitter as HTMLButtonElement;
              void send(submit.value, {
                ...Object.fromEntries(new FormData(e.currentTarget)),
                items,
              });
            }}
          >
            <div className="fields">
              <label>
                供應商
                <select required name="supplier_id" className="px-input">
                  <option value="">選擇供應商</option>
                  {d.suppliers
                    .filter((x) => x.supplier_status === "ACTIVE")
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                預計到貨日
                <input
                  name="expected_delivery_date"
                  type="date"
                  required
                  min={todayDate()}
                  defaultValue={todayDate()}
                  className="px-input"
                />
              </label>
            </div>
            {items.map((x, i) => (
              <div key={i} className="rowline">
                <label className="flex-1">
                  商品
                  <select
                    required
                    className="px-input"
                    value={x.product_id}
                    onChange={(e) =>
                      set(
                        items.map((y) =>
                          y === x ? { ...x, product_id: e.target.value } : y,
                        ),
                      )
                    }
                  >
                    <option value="">請選擇</option>
                    {d.products
                      .filter((y) => y.is_active)
                      .map((y) => (
                        <option key={y.id} value={y.id}>
                          {y.name}
                        </option>
                      ))}
                  </select>
                </label>
                {(["ordered_qty", "unit_cost"] as const).map((k) => (
                  <label className="w-24" key={k}>
                    {k === "ordered_qty" ? "數量" : "進貨單價"}
                    <input
                      className="px-input"
                      type="number"
                      required
                      step={k === "ordered_qty" ? 1 : 0.01}
                      min={k === "ordered_qty" ? 1 : 0.01}
                      value={x[k] || ""}
                      onChange={(e) =>
                        set(
                          items.map((y) =>
                            y === x ? { ...x, [k]: +e.target.value } : y,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <button
                  type="button"
                  disabled={items.length === 1}
                  onClick={() => set(items.filter((y) => x !== y))}
                >
                  移除
                </button>
              </div>
            ))}
            <div className="rowline">
              <button
                type="button"
                className="ink"
                onClick={() => set([...items, { ...empty }])}
              >
                ＋ 新增商品
              </button>
              <b>
                合計{" "}
                {formatNtd(
                  items.reduce((n, x) => n + x.ordered_qty * x.unit_cost, 0),
                )}
              </b>
            </div>
            <div className="tools mt-6 justify-end">
              <button disabled={busy} className="px-btn" value="save_purchase">
                儲存草稿
              </button>
              {u.can("procure.submit") && (
                <button
                  value="submit_purchase"
                  disabled={busy}
                  className="px-btn px-btn-navy"
                >
                  送出審核
                </button>
              )}
            </div>
          </form>
        )}
        {po && (
          <>
            <p>
              {supplier(po.supplier_id)}　預計到貨 {po.expected_delivery_date}
              　合計 {formatNtd(po.total_amount)}
            </p>
            {lines.map((x) => {
              const left = x.ordered_qty - arrived(x.id);
              return (
                <div key={x.id}>
                  <div className="rowline">
                    <strong>{product(x.product_id)}</strong>
                    <span>
                      {formatNtd(x.unit_cost)} × {x.ordered_qty}
                    </span>
                    <span>
                      已到 {arrived(x.id)}　未到 {left}
                    </span>
                    {left > 0 &&
                      open(po.order_status) &&
                      u.can("receive.create") && (
                        <button
                          className="ink"
                          onClick={() => {
                            receive(x.id);
                            change(left);
                            refuse(0);
                          }}
                        >
                          登錄驗收
                        </button>
                      )}
                  </div>
                  {d.receiving_records
                    .filter((y) => y.purchase_order_item_id === x.id)
                    .map((y) => (
                      <p className="sub my-2" key={y.id}>
                        {y.received_at}　{y.batch_id}　合格 {y.accepted_qty}
                        　拒收 {y.rejected_qty} {y.rejection_reason}
                      </p>
                    ))}
                  {line === x.id && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void send("purchase_receive", {
                          ...Object.fromEntries(new FormData(e.currentTarget)),
                          purchase_order_id: id,
                          item_id: x.id,
                          ordered_qty: qty,
                          rejected_qty: reject,
                          accepted_qty: qty - reject,
                        });
                      }}
                    >
                      <div className="fields">
                        <label>
                          到貨數
                          <input
                            type="number"
                            min={1}
                            max={left}
                            required
                            className="px-input"
                            value={qty}
                            onChange={(e) => change(+e.target.value)}
                          />
                        </label>
                        <label>
                          拒收數
                          <input
                            type="number"
                            min={0}
                            max={qty}
                            required
                            className="px-input"
                            value={reject}
                            onChange={(e) => refuse(+e.target.value)}
                          />
                        </label>
                        <label>
                          製造日期
                          <input
                            type="date"
                            className="px-input"
                            name="manufacture_date"
                            required
                            max={todayDate()}
                          />
                        </label>
                        <label>
                          商品批號
                          <input
                            name="batch_number"
                            className="px-input"
                            placeholder="留空自動編號"
                            maxLength={40}
                          />
                        </label>
                        <label>
                          有效日期（依包裝）
                          <small className="block">當日到期的冷藏或短效商品，補貨上架後會列入惜食光。</small>
                          <input
                            className="px-input"
                            type="date"
                            required
                            min={todayDate()}
                            name="expiry_date"
                          />
                            <button type="button" className="text-sm underline text-blue-800" onClick={e=>{
                              const form=e.currentTarget.form!;
                              const made=form.elements.namedItem("manufacture_date") as HTMLInputElement;
                              if(!made.value||!made.reportValidity()){made.focus();return}
                              const life=d.products.find(y=>y.id===x.product_id)?.shelf_life_days;
                              if(life)(form.elements.namedItem("expiry_date") as HTMLInputElement).value=new Date(Date.parse(made.value)+(life-1)*86400000).toISOString().slice(0,10);
                            }}>依保存天數試算（含製造日）</button>
                        </label>
                      </div>
                      {!!reject && (
                        <label>
                          拒收原因
                          <input
                            className="px-input"
                            name="rejection_reason"
                            required
                          />
                        </label>
                      )}
                      <p className="sub mb-3">
                        拒收品計入到貨量，不入庫。補送須另開採購單。
                      </p>
                      <button className="px-btn px-btn-navy" disabled={busy}>
                        確認驗收 · 入庫 {qty - reject} 件
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
            <div className="tools mt-4">
              {po.employee_id === u.emp && po.order_status === "SUBMITTED" && (
                <span className="sub">已送審，請由同門市的其他人員覆核。</span>
              )}
              {po.employee_id === u.emp ? (
                <>
                  {po.order_status === "DRAFT" &&
                    u.can("procure.submit") &&
                    buttons("send_purchase", "送出審核")}
                  {["DRAFT", "SUBMITTED"].includes(po.order_status) &&
                    u.can("procure.void") &&
                    buttons("cancel_purchase", "作廢")}
                </>
              ) : (
                po.order_status === "SUBMITTED" && (
                  <>
                    {u.can("procure.reject") &&
                      buttons("reject_purchase", "駁回並取消")}
                    {u.can("procure.approve") &&
                      buttons("approve_purchase", "核准採購")}
                  </>
                )
              )}
            </div>
          </>
        )}
      </dialog>
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.label || ""}
        description={"確認對 " + id + " 執行此操作？"}
        busy={busy}
        onCancel={() => {
          ask(null);
          dlg.current?.showModal();
        }}
        onConfirm={() => void send(confirm.a, { id }).then(() => pick(""))}
      />
    </>
  );
}
