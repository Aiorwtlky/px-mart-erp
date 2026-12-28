"use client";
import { useUser } from "@/components/Session";

import Image from "next/image";
import { useRef, useState } from "react";
import { useErpData } from "@/hooks/useErpData";
import { formatNtd, getProductImage, labelZh } from "@/lib/formatters";
import { NoticeBanner } from "@/components/layout/NoticeBanner";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProductionSubNav } from "@/components/production/ProductionSubNav";

export default function ProductionMasterPage() {
  const u = useUser();
  const { snapshot, busy, notice, clearNotice, mutate } = useErpData();

  const [q, search] = useState(""),
    [selected, pick] = useState<any>(),
    [address, setAddress] = useState(""),
    dlg = useRef<HTMLDialogElement>(null);
  const products = (snapshot?.tables.products ?? []).filter((x) =>
    (x.name + x.id + x.barcode).includes(q),
  );
  const suppliers = (snapshot?.tables.suppliers ?? []).filter((x) =>
    (x.name + x.id + x.tax_id).includes(q),
  );
  const fields = selected?.barcode
    ? {
        name: "商品名稱",
        unit: "單位",
        category: "分類",
        selling_price: "售價",
        shelf_life_days: "效期天數",
      }
    : {
        name: "供應商名稱",
        contact_name: "聯絡人",
        phone: "電話",
        address: "地址",
        payment_terms: "付款天數",
      };
  function view(x: object) {
    clearNotice();
    pick(x);
    dlg.current?.showModal();
  }

  const [newProdName, setNewProdName] = useState("");
  const [newProdBarcode, setNewProdBarcode] = useState("");
  const [newProdCategory, setNewProdCategory] = useState("冷藏飲品");
  const [newProdStorage, setNewProdStorage] = useState<
    "AMBIENT" | "CHILLED" | "FROZEN"
  >("CHILLED");
  const [life,setLife]=useState(7),[unit,setUnit]=useState("件");
  const [newProdPrice, setNewProdPrice] = useState(45);

  const [newSupName, setNewSupName] = useState("");
  const [newSupTaxId, setNewSupTaxId] = useState("");
  const [newSupContact, setNewSupContact] = useState("");
  const [newSupPhone, setNewSupPhone] = useState("");
  const [newSupTerms, setNewSupTerms] = useState("30");

  return (
    <div>
      <NoticeBanner notice={notice} onClose={clearNotice} />
      <PageHeader
        title="商品與供應商主檔"
        description="維護全聯商品基本資料、溫層與定價，以及合作供應商統一編號與付款條件。"
      />
      <div className="tools">
        <input
          className="px-input"
          type="search"
          placeholder="搜尋名稱、條碼、統編"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <dialog ref={dlg} onClose={() => pick(null)}>
        {selected && (
          <form
            key={selected.id}
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await mutate("/api/production", {
                  action: selected.barcode ? "edit_product" : "edit_supplier",
                  payload: {
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                    id: selected.id,
                  },
                })
              )
                dlg.current?.close();
            }}
          >
            <h2>
              {selected.id} · {selected.name}
            </h2>
            <NoticeBanner notice={notice} onClose={clearNotice} />
            <div className="fields">
              {Object.entries(fields).map(([k, v]) => (
                <label key={k}>
                  {v}
                  <input
                    className="px-input"
                    name={k}
                    required
                    readOnly={!u.can("master.edit")}
                    defaultValue={
                      k === "payment_terms"
                        ? String(selected[k]).match(/\d+/)?.[0]
                        : selected[k]
                    }
                  />
                </label>
              ))}
            </div>
            <div className="tools mt-4">
              <button
                type="button"
                className="px-btn"
                onClick={() => dlg.current?.close()}
              >
                關閉
              </button>
              {u.can("master.edit") && (
                <button disabled={busy} className="px-btn px-btn-navy">
                  儲存變更
                </button>
              )}
            </div>
          </form>
        )}
      </dialog>

      <div className="space-y-6">
        {/* Products Master */}
        <section className="px-card overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">
              商品主檔清單（共 {products.length} 項）
            </h2>
          </div>

          <div className="px-table-wrap">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">
                    商品名稱
                  </th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">
                    國際條碼
                  </th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">
                    分類 / 溫層
                  </th>
                  <th className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">
                    效期天數
                  </th>
                  <th className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">
                    門市售價
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Image
                          src={getProductImage(p.id,p.name)}
                          alt={p.name}
                          width={34}
                          height={34}
                          className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 bg-white object-contain"
                        />
                        <button onClick={() => view(p)}>{p.name}</button>
                        {p.is_active&&u.can("procure.create")&&<a className="text-sm text-blue-800 underline" href={"/production/procurement?product="+encodeURIComponent(p.id)}>開採購單</a>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600">
                      {p.barcode}{" "}
                      {u.can("master.edit") && (
                        <button
                          onClick={() =>
                            mutate("/api/production", {
                              action: "toggle_product",
                              payload: { id: p.id },
                            })
                          }
                        >
                          {p.is_active ? "停用" : "啟用"}
                        </button>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {p.category} ·{" "}
                      <span className="text-slate-500">
                        {labelZh(p.storage_type)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                      {p.shelf_life_days} 天
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-px-navy tabular-nums">
                      {formatNtd(p.selling_price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {u.can("master.create") && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newProdName.trim() || !newProdBarcode.trim()) return;
                const ok = await mutate("/api/production", {
                  action: "create_product",
                  payload: {
                    barcode: newProdBarcode.trim(),
                    name: newProdName.trim(),
                    category: newProdCategory,
                    unit:unit.trim(),
                    storage_type: newProdStorage,
                    shelf_life_days:life,
                    selling_price: Number(newProdPrice),
                  },
                });
                if (ok) {
                  setNewProdName("");
                  setNewProdBarcode("");
                }
              }}
              className="border-t border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="mb-2.5 text-xs font-bold text-slate-700">
                新增商品主檔
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                <input
                  type="text"
                  required
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  placeholder="商品名稱 *"
                  className="px-input lg:col-span-2"
                />
                <input
                  type="text"
                  required
                  value={newProdBarcode}
                  onChange={(e) => setNewProdBarcode(e.target.value)}
                  placeholder="國際條碼 *"
                  className="px-input"
                />
                <input
                  className="px-input"
                  value={newProdCategory}
                  required
                  onChange={(e) => setNewProdCategory(e.target.value)}
                  placeholder="商品分類"
                />
                <select
                  value={newProdStorage}
                  onChange={(e) =>
                    setNewProdStorage(
                      e.target.value as "AMBIENT" | "CHILLED" | "FROZEN",
                    )
                  }
                  className="px-input"
                >
                  <option value="CHILLED">冷藏</option>
                  <option value="AMBIENT">常溫</option>
                  <option value="FROZEN">冷凍</option>
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  value={newProdPrice}
                  onChange={(e) => setNewProdPrice(Number(e.target.value))}
                  placeholder="售價"
                  className="px-input tabular-nums"
                />
                <label>計量單位<input className="px-input" required maxLength={8} value={unit} onChange={e=>setUnit(e.target.value)}/></label>
                <label>保存天數<input className="px-input" type="number" required min={1} max={3650} value={life||""} onChange={e=>setLife(+e.target.value)}/></label>
                <div className="lg:col-span-3 self-center">每批商品的有效日期於<a className="underline" href="/production/procurement">到貨驗收</a>時依包裝登錄。</div>
                <button type="submit" disabled={busy} className="px-btn px-btn-navy w-full">
                  新增商品
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Suppliers Directory */}
        <section className="px-card overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">
              合作供應商名冊（共 {suppliers.length} 家）
            </h2>
          </div>

          <div className="px-table-wrap">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">
                    供應商名稱
                  </th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">
                    統一編號
                  </th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">
                    聯絡窗口與電話
                  </th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">
                    付款條件
                  </th>
                  <th className="whitespace-nowrap px-4 py-2.5 font-semibold">
                    狀態
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      <button onClick={() => view(s)}>{s.name}</button>{" "}
                      {u.can("master.edit") && (
                        <button
                          onClick={() =>
                            mutate("/api/production", {
                              action: "toggle_supplier",
                              payload: { id: s.id },
                            })
                          }
                        >
                          {s.supplier_status === "ACTIVE" ? "停用" : "啟用"}
                        </button>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600">
                      {s.tax_id}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {s.contact_name} · {s.phone}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {s.payment_terms}
                      {typeof s.payment_terms === "number" ? " 天" : ""}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge
                        status={s.supplier_status}
                        label={
                          s.supplier_status === "ACTIVE" ? "合作中" : "停用"
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {u.can("master.create") && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newSupName.trim() || !newSupTaxId.trim()) return;
                const ok = await mutate("/api/production", {
                  action: "create_supplier",
                  payload: {
                    name: newSupName.trim(),
                    tax_id: newSupTaxId.trim(),
                    contact_name: newSupContact.trim(),
                    phone: newSupPhone.trim(),
                    address,
                    payment_terms: newSupTerms,
                  },
                });
                if (ok) {
                  setNewSupName("");
                  setNewSupTaxId("");
                  setNewSupContact("");
                  setNewSupPhone("");
                  setAddress("");
                }
              }}
              className="border-t border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="mb-2.5 text-xs font-bold text-slate-700">
                新增合作供應商
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                <input
                  type="text"
                  required
                  value={newSupName}
                  onChange={(e) => setNewSupName(e.target.value)}
                  placeholder="供應商名稱 *"
                  className="px-input lg:col-span-2"
                />
                <input
                  type="text"
                  required
                  value={newSupTaxId}
                  onChange={(e) => setNewSupTaxId(e.target.value)}
                  placeholder="統一編號 *"
                  className="px-input"
                />
                <input
                  type="text"
                  value={newSupContact}
                  onChange={(e) => setNewSupContact(e.target.value)}
                  placeholder="聯絡人"
                  required
                  className="px-input"
                />
                <input
                  required
                  className="px-input"
                  value={newSupPhone}
                  onChange={(e) => setNewSupPhone(e.target.value)}
                  placeholder="電話"
                />
                <input
                  required
                  className="px-input"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="地址"
                />
                <input
                  type="number"
                  min="0"
                  required
                  value={newSupTerms}
                  onChange={(e) => setNewSupTerms(e.target.value)}
                  placeholder="付款天數"
                  aria-label="付款天數"
                  className="px-input"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-btn px-btn-navy w-full"
                >
                  新增供應商
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
