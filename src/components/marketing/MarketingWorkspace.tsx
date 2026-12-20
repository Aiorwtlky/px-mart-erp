"use client";import {useUser} from "@/components/Session"

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useErpData } from "@/hooks/useErpData";
import {
  formatNtd,
  getProductImage,
  getStoreLabel,
  labelZh,
  roundMoney,
} from "@/lib/formatters";
import { NoticeBanner } from "@/components/layout/NoticeBanner";
import type {
  Inventory,
  Product,
  ProductBatch,
  Promotion,
  PromotionPromoType,
} from "@/types/erp";

type MarketingTab = "replenishment" | "promotions" | "pos" | "finance";
type NearExpiryTier = "EXPIRED" | "XSG_60" | "XSG_80" | "NORMAL";

interface CartLine {
  inventory_id: string;
  product_id: string;
  batch_id: string;
  quantity: number;
}

const CLOCK_PRESETS = [
  {
    label: "12/13 10:00 早班",
    sublabel: "當日品剩 13h（8 折區間）",
    iso: "2026-12-13T10:00:00",
  },
  {
    label: "12/13 16:30 惜食光尖峰",
    sublabel: "當日品 ≤ 8h（6 折）/ 次日品 8~24h（8 折）",
    iso: "2026-12-13T16:30:00",
  },
  {
    label: "12/15 16:30 次批檢核",
    sublabel: "模擬 12/15 麵包 ≤ 8h（6 折）與前批過期",
    iso: "2026-12-15T16:30:00",
  },
];

function computeRemainingHours(
  expiryDate: string | null,
  referenceIso: string
): number {
  if (!expiryDate) return 9999;
  const refDate = new Date(referenceIso);
  const refDay = referenceIso.slice(0, 10);
  const [y, m, d] = expiryDate.split("-").map(Number);
  const [ry, rm, rd] = refDay.split("-").map(Number);
  const dayDiff = Math.round(
    (Date.UTC(y, m - 1, d) - Date.UTC(ry, rm - 1, rd)) / 86400000
  );
  const cutoff = new Date(
    dayDiff === 1 ? `${expiryDate}T12:00:00` : `${expiryDate}T23:00:00`
  );
  return Math.round(((cutoff.getTime() - refDate.getTime()) / 3600000) * 10) / 10;
}

function classifyNearExpiry(
  hours: number,
  product: Product
): NearExpiryTier {
  if (hours <= 0) return "EXPIRED";
  const isFresh =
    product.storage_type === "CHILLED" || product.shelf_life_days <= 7;
  if (!isFresh) return "NORMAL";
  if (hours <= 8) return "XSG_60";
  if (hours <= 24) return "XSG_80";
  return "NORMAL";
}

function parseTaggedBatches(cond: string | null): string[] {
  if (!cond) return [];
  const m = cond.match(/BATCHES:([^;]+)/);
  return m && m[1]
    ? m[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
}

function findXsgPromoForBatch(
  batchId: string,
  tier: NearExpiryTier,
  promotions: Promotion[]
): Promotion | null {
  if (tier === "EXPIRED") return null;
  const activeXsg = promotions.filter(
    (p) =>
      p.is_active &&
      p.promo_type === "DISCOUNT_RATE" &&
      (p.id === "PROMO-XSG-60" || p.id === "PROMO-XSG-80")
  );
  // 1. Explicit batch tag via one-click tagging
  const explicitlyTagged = activeXsg
    .filter((p) => parseTaggedBatches(p.target_condition).includes(batchId))
    .sort((a, b) => a.discount_value - b.discount_value);
  if (explicitlyTagged[0]) return explicitlyTagged[0];

  // 2. Auto-match default seed rule if no BATCHES: filter set yet
  if (tier === "XSG_60") {
    const p60 = activeXsg.find(
      (p) => p.id === "PROMO-XSG-60" && !(p.target_condition ?? "").includes("BATCHES:")
    );
    if (p60) return p60;
  }
  if (tier === "XSG_80") {
    const p80 = activeXsg.find(
      (p) => p.id === "PROMO-XSG-80" && !(p.target_condition ?? "").includes("BATCHES:")
    );
    if (p80) return p80;
  }
  return null;
}

export function MarketingWorkspace() {
  const { snapshot, loading, busy, notice, clearNotice, mutate } = useErpData();

  const u=useUser();const [activeTab, setActiveTab] = useState<MarketingTab>(u.can("promo.read")?"promotions":"pos");
  const [storeId, setStoreId] = useState(u.store);
  const [clockIso, setClockIso] = useState(CLOCK_PRESETS[1].iso);

  // Tab 01: FEFO Replenishment
  const [repProductId, setRepProductId] = useState("PROD-MK-002");
  const [repQty, setRepQty] = useState(10);
  const [repEmpId, setRepEmpId] = useState("EMP-003");

  // Tab 02: Member Promotions Creator
  const [promoTemplate, setPromoTemplate] = useState<
    "POINTS" | "BOGO" | "SECOND_50"
  >("POINTS");
  const [promoName, setPromoName] = useState(
    "會員滿額贈點：單筆滿 NT$200 福利點數 3 倍送"
  );
  const [promoMinSpend, setPromoMinSpend] = useState(200);
  const [promoMultiplier, setPromoMultiplier] = useState(3);
  const [promoProductId, setPromoProductId] = useState("PROD-FZ-005");

  // Tab 03: POS / PX Go Multi-Item Cart & Scrap
  const [channel, setChannel] = useState<"POS_STORE" | "PX_GO_DELIVERY">(
    "POS_STORE"
  );
  const [memberId, setMemberId] = useState("MEM-880123");
  const [paymentMethod, setPaymentMethod] = useState<
    "CASH" | "CREDIT_CARD" | "PX_PAY" | "E_PAYMENT"
  >("PX_PAY");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [scrapInvId, setScrapInvId] = useState("");
  const [scrapQty, setScrapQty] = useState(1);
  const [scrapReason, setScrapReason] = useState("過期報廢（冷藏鮮度到期）");

  const products = useMemo(()=>snapshot?.tables.products??[],[snapshot]);
  const batches = useMemo(()=>snapshot?.tables.product_batches??[],[snapshot]);
  const inventory = useMemo(()=>snapshot?.tables.inventory??[],[snapshot]);
  const promotions = useMemo(()=>snapshot?.tables.promotions??[],[snapshot]);
  const orders = useMemo(()=>snapshot?.tables.sales_orders??[],[snapshot]);
  const orderItems = useMemo(()=>snapshot?.tables.sales_order_items??[],[snapshot]);
  const scraps = useMemo(()=>snapshot?.tables.scrap_records??[],[snapshot]);
  const employees = useMemo(()=>snapshot?.tables.employees??[],[snapshot]);
  const replenishments = useMemo(()=>snapshot?.tables.replenishment_records??[],[snapshot]);
  const journalEntries = useMemo(()=>snapshot?.tables.journal_entries??[],[snapshot]);
  const journalLines = useMemo(()=>snapshot?.tables.journal_entry_lines??[],[snapshot]);
  const coaList = useMemo(()=>snapshot?.tables.chart_of_accounts??[],[snapshot]);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );
  const batchMap = useMemo(
    () => new Map(batches.map((b) => [b.id, b])),
    [batches]
  );
  const coaMap = useMemo(
    () => new Map(coaList.map((c) => [c.id, c])),
    [coaList]
  );

  // Enriched store inventory (both WAREHOUSE & SALES_FLOOR)
  const enrichedInventory = useMemo(() => {
    return inventory
      .filter((inv) => inv.store_id === storeId && inv.quantity > 0)
      .map((inv) => {
        const batch = batchMap.get(inv.batch_id);
        const prod = batch ? productMap.get(batch.product_id) : undefined;
        if (!batch || !prod) return null;
        const remainingHours = computeRemainingHours(batch.expiry_date, clockIso);
        const tier = classifyNearExpiry(remainingHours, prod);
        const xsgPromo = findXsgPromoForBatch(batch.id, tier, promotions);
        const effectivePrice = xsgPromo
          ? roundMoney(prod.selling_price * xsgPromo.discount_value)
          : prod.selling_price;
        return {
          inv,
          batch,
          prod,
          remainingHours,
          tier,
          xsgPromo,
          effectivePrice,
        };
      })
      .filter(
        (
          x
        ): x is {
          inv: Inventory;
          batch: ProductBatch;
          prod: Product;
          remainingHours: number;
          tier: NearExpiryTier;
          xsgPromo: Promotion | null;
          effectivePrice: number;
        } => x !== null
      )
      .sort((a, b) => a.remainingHours - b.remainingHours);
  }, [inventory, storeId, batchMap, productMap, clockIso, promotions]);

  const salesFloorStock = useMemo(
    () =>
      enrichedInventory.filter((x) => x.inv.storage_location === "SALES_FLOOR"),
    [enrichedInventory]
  );
  const warehouseStock = useMemo(
    () =>
      enrichedInventory.filter((x) => x.inv.storage_location === "WAREHOUSE"),
    [enrichedInventory]
  );

  // Tab 01 FEFO allocation preview
  const fefoPlan = useMemo(() => {
    const refDate = clockIso.slice(0, 10);
    const eligible = warehouseStock
      .filter((x) => x.prod.id === repProductId)
      .filter((x) => !x.batch.expiry_date || x.batch.expiry_date >= refDate)
      .sort((a, b) =>
        (a.batch.expiry_date ?? "9999-12-31").localeCompare(
          b.batch.expiry_date ?? "9999-12-31"
        )
      );
    const totalAvailable = eligible.reduce((s, x) => s + x.inv.quantity, 0);
    let rem = Math.max(0, Math.floor(repQty));
    const steps: Array<{
      batch: ProductBatch;
      available: number;
      allocated: number;
    }> = [];
    for (const x of eligible) {
      if (rem <= 0) break;
      const alloc = Math.min(x.inv.quantity, rem);
      steps.push({ batch: x.batch, available: x.inv.quantity, allocated: alloc });
      rem -= alloc;
    }
    return { steps, totalAvailable, unfulfilled: rem };
  }, [warehouseStock, repProductId, repQty, clockIso]);

  // Tab 02 Near-expiry batches
  const monitoredNearExpiry = useMemo(
    () =>
      salesFloorStock.filter(
        (x) =>
          x.tier === "XSG_60" || x.tier === "XSG_80" || x.tier === "EXPIRED"
      ),
    [salesFloorStock]
  );
  const xsg60List = monitoredNearExpiry.filter((x) => x.tier === "XSG_60");
  const xsg80List = monitoredNearExpiry.filter((x) => x.tier === "XSG_80");
  const expiredList = monitoredNearExpiry.filter((x) => x.tier === "EXPIRED");

  // Tab 03 Multi-item cart calculation
  const cartSummary = useMemo(() => {
    const activePromos = promotions.filter((p) => p.is_active);
    let subtotal = 0;
    let totalDiscount = 0;
    let hasExpired = false;

    const lines = cart
      .map((item) => {
        const stockRow = salesFloorStock.find(
          (s) => s.inv.id === item.inventory_id
        );
        if (!stockRow) return null;
        if (stockRow.tier === "EXPIRED") hasExpired = true;

        const orig = roundMoney(stockRow.prod.selling_price * item.quantity);
        const cands: Array<{ id: string; name: string; disc: number }> = [];

        if (stockRow.xsgPromo && stockRow.tier !== "EXPIRED") {
          const discUnit = roundMoney(
            stockRow.prod.selling_price * stockRow.xsgPromo.discount_value
          );
          const disc = roundMoney(orig - roundMoney(discUnit * item.quantity));
          if (disc > 0) {
            cands.push({
              id: stockRow.xsgPromo.id,
              name: stockRow.xsgPromo.name,
              disc,
            });
          }
        }

        for (const p of activePromos) {
          const cond = p.target_condition ?? "";
          if (!cond.includes(`PRODUCT:${stockRow.prod.id}`)) continue;
          if (p.promo_type === "BOGO" && item.quantity >= 2) {
            const disc = roundMoney(
              Math.floor(item.quantity / 2) * stockRow.prod.selling_price
            );
            if (disc > 0) cands.push({ id: p.id, name: p.name, disc });
          } else if (
            p.promo_type === "DISCOUNT_RATE" &&
            cond.includes("SECOND_ITEM_50_OFF") &&
            item.quantity >= 2
          ) {
            const disc = roundMoney(
              Math.floor(item.quantity / 2) *
                stockRow.prod.selling_price *
                (1 - p.discount_value)
            );
            if (disc > 0) cands.push({ id: p.id, name: p.name, disc });
          }
        }

        cands.sort((a, b) => b.disc - a.disc);
        const best = cands[0] ?? null;
        const disc = best ? best.disc : 0;
        const lineFinal = roundMoney(orig - disc);
        subtotal = roundMoney(subtotal + orig);
        totalDiscount = roundMoney(totalDiscount + disc);

        return {
          ...item,
          stockRow,
          orig,
          disc,
          lineFinal,
          unitPrice: roundMoney(lineFinal / item.quantity),
          appliedPromoId: best?.id ?? null,
          appliedPromoName: best?.name ?? null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const finalAmount = roundMoney(subtotal - totalDiscount);
    let pointsMultiplier = 1;
    if (memberId.trim() && finalAmount >= 100) {
      const mp = activePromos
        .filter((p) => p.promo_type === "POINTS_MULTIPLIER")
        .filter((p) => {
          const m = (p.target_condition ?? "").match(/MIN_SPEND:(\d+)/);
          return finalAmount >= (m ? Number(m[1]) : 0);
        })
        .sort((a, b) => b.discount_value - a.discount_value)[0];
      if (mp) pointsMultiplier = mp.discount_value;
    }
    const earnedPoints = memberId.trim()
      ? Math.round(Math.floor(finalAmount / 100) * 3 * pointsMultiplier)
      : 0;

    return {
      lines,
      subtotal,
      totalDiscount,
      finalAmount,
      earnedPoints,
      pointsMultiplier,
      hasExpired,
    };
  }, [cart, salesFloorStock, promotions, memberId]);

  const activeScrapOption =
    enrichedInventory.find((x) => x.inv.id === scrapInvId) ??
    enrichedInventory.find((x) => x.tier === "EXPIRED") ??
    enrichedInventory[0];

  // Tab 04 Finance Linkage Summary
  const financeSummary = useMemo(() => {
    const storeOrders = orders.filter((o) => o.store_id === storeId);
    const storeScraps = scraps.filter((s) => s.store_id === storeId);
    const grossSales = roundMoney(
      storeOrders.reduce((s, o) => s + o.subtotal_amount, 0)
    );
    const totalDiscount = roundMoney(
      storeOrders.reduce((s, o) => s + o.discount_amount, 0)
    );
    const netSales = roundMoney(
      storeOrders.reduce((s, o) => s + o.final_amount, 0)
    );
    const totalScrapLoss = roundMoney(
      storeScraps.reduce((s, r) => s + r.cost_loss, 0)
    );
    const totalScrapQty = storeScraps.reduce((s, r) => s + r.scrap_qty, 0);
    const marketingEntries = journalEntries.filter(
      (j) =>
        (j.source_type === "SALES" || j.source_type === "SCRAP") &&
        (!j.store_id || j.store_id === storeId)
    );
    return {
      orderCount: storeOrders.length,
      posCount: storeOrders.filter((o) => o.channel === "POS_STORE").length,
      pxGoCount: storeOrders.filter((o) => o.channel === "PX_GO_DELIVERY")
        .length,
      grossSales,
      totalDiscount,
      netSales,
      totalScrapLoss,
      totalScrapQty,
      marketingEntries,
    };
  }, [orders, scraps, journalEntries, storeId]);

  // Handlers
  function addToCart(row: (typeof salesFloorStock)[number]) {
    if (row.tier === "EXPIRED") return;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.inventory_id === row.inv.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: Math.min(row.inv.quantity, next[idx].quantity + 1),
        };
        return next;
      }
      return [
        ...prev,
        {
          inventory_id: row.inv.id,
          product_id: row.prod.id,
          batch_id: row.batch.id,
          quantity: 1,
        },
      ];
    });
  }

  function updateCartQty(invId: string, nextQty: number, maxQty: number) {
    setCart((prev) => {
      if (nextQty <= 0) return prev.filter((c) => c.inventory_id !== invId);
      return prev.map((c) =>
        c.inventory_id === invId
          ? { ...c, quantity: Math.min(maxQty, nextQty) }
          : c
      );
    });
  }

  async function handleFefoReplenish(e: React.FormEvent) {
    e.preventDefault();
    if (fefoPlan.steps.length === 0 || fefoPlan.unfulfilled > 0) return;
    await mutate("/api/marketing", {
      action: "fefo_replenish",
      payload: {
        store_id: storeId,
        product_id: repProductId,
        requested_qty: Number(repQty),
        employee_id: repEmpId,
        reference_date: clockIso.slice(0, 10),
      },
    });
  }

  async function handleApplyXsgAll() {
    if (xsg60List.length > 0) {
      await mutate("/api/marketing", {
        action: "apply_xsg_tags",
        payload: {
          batch_ids: xsg60List.map((x) => x.batch.id),
          discount_rate: 0.6,
        },
      });
    }
    if (xsg80List.length > 0) {
      await mutate("/api/marketing", {
        action: "apply_xsg_tags",
        payload: {
          batch_ids: xsg80List.map((x) => x.batch.id),
          discount_rate: 0.8,
        },
      });
    }
  }

  function switchPromoTemplate(tpl: "POINTS" | "BOGO" | "SECOND_50") {
    setPromoTemplate(tpl);
    const p = productMap.get(promoProductId) ?? products[0];
    if (tpl === "POINTS") {
      setPromoName(
        `會員滿額贈點：單筆滿 NT$${promoMinSpend} 福利點數 ${promoMultiplier} 倍送`
      );
    } else if (tpl === "BOGO" && p) {
      setPromoName(`會員專享：${p.name} 買一送一`);
    } else if (p) {
      setPromoName(`限時促銷：${p.name} 第二件五折`);
    }
  }

  async function handleCreatePromo(e: React.FormEvent) {
    e.preventDefault();
    if (!promoName.trim()) return;
    let promo_type: PromotionPromoType = "POINTS_MULTIPLIER";
    let discount_value = Number(promoMultiplier);
    let target_condition = `MIN_SPEND:${promoMinSpend};MEMBER_ONLY:true`;
    if (promoTemplate === "BOGO") {
      promo_type = "BOGO";
      discount_value = 0.5;
      target_condition = `PRODUCT:${promoProductId};RULE:BOGO`;
    } else if (promoTemplate === "SECOND_50") {
      promo_type = "DISCOUNT_RATE";
      discount_value = 0.5;
      target_condition = `PRODUCT:${promoProductId};RULE:SECOND_ITEM_50_OFF`;
    }
    await mutate("/api/marketing", {
      action: "create_promo",
      payload: {
        name: promoName.trim(),
        promo_type,
        discount_value,
        target_condition,
        start_date: "2026-12-01 00:00:00",
        end_date: "2026-12-31 23:59:59",
      },
    });
  }

  async function handleCheckout() {
    if (!u.can("sales.create")||cartSummary.lines.length === 0 || cartSummary.hasExpired) return;
    const ok = await mutate("/api/marketing", {
      action: "checkout",
      payload: {
        store_id: storeId,
        channel,
        member_id: memberId.trim() || null,
        payment_method: paymentMethod,
        reference_date: clockIso.slice(0, 10),
        items: cartSummary.lines.map((l) => ({
          inventory_id: l.inventory_id,
          quantity: l.quantity,
          applied_promo_id: l.appliedPromoId,
        })),
      },
    });
    if (ok) setCart([]);
  }

  async function handleScrap(e: React.FormEvent) {
    e.preventDefault();
    if (!activeScrapOption) return;
    const ok = await mutate("/api/marketing", {
      action: "scrap",
      payload: {
        store_id: storeId,
        inventory_id: activeScrapOption.inv.id,
        scrap_qty: Number(scrapQty),
        reason: scrapReason,
      },
    });
    if (ok) {
      setScrapQty(1);
      setCart((prev) =>
        prev.filter((c) => c.inventory_id !== activeScrapOption.inv.id)
      );
    }
  }

  function handleExportFinanceJson() {
    const payload = {
      exported_at: new Date().toISOString(),
      store_id: storeId,
      daily_summary: {
        gross_sales_subtotal: financeSummary.grossSales,
        total_discount_amount: financeSummary.totalDiscount,
        net_sales_final_amount: financeSummary.netSales,
        total_scrap_qty: financeSummary.totalScrapQty,
        total_scrap_cost_loss: financeSummary.totalScrapLoss,
      },
      journal_entries: financeSummary.marketingEntries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `px-mart-marketing-finance-${storeId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <NoticeBanner notice={notice} onClose={clearNotice} />

      {/* Enterprise Header & Store / Clock Controls */}
      <div className="mb-6"><div className="workTabs"><select
              aria-label="門市營業時段"
              value={clockIso}
              onChange={(e) => setClockIso(e.target.value)}
              className="px-input !w-auto text-xs font-semibold"
            >
              {CLOCK_PRESETS.map((c) => (
                <option key={c.iso} value={c.iso}>
                  時段：{c.label}（{c.sublabel}）
                </option>
              ))}
            </select>
          {(
            [
              { id: "replenishment", label: "門市調撥與上架" },
              {
                id: "promotions",
                label: `惜食光與促銷管理（${xsg60List.length + xsg80List.length} 批即期）`,
              },
              {
                id: "pos",
                label: `門市收銀與報廢（購物車 ${cart.reduce((s, c) => s + c.quantity, 0)}）`,
              },
              { id: "finance", label: "銷貨與報廢財務彙總" },
            ] as const
          ).filter(t=>u.can(({pos:"sales",promotions:"promo",replenishment:"move",finance:"finance"}[t.id])+".read")).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                activeTab === t.id
                  ? "bg-px-navy text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 01: FEFO Replenishment                                         */}
      {/* ================================================================= */}
      {activeTab === "replenishment" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="px-card p-6 lg:col-span-5">
            <h2 className="text-base font-bold text-slate-900">
              門市向倉庫申請要貨與上架（先到期先出）
            </h2>
            <p className="mt-1 text-xs text-slate-500">優先調撥即期商品，過期品禁止上架。</p>

            <form onSubmit={handleFefoReplenish} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold">
                  申請要貨商品
                </label>
                <select
                  value={repProductId}
                  onChange={(e) => setRepProductId(e.target.value)}
                  className="px-input"
                >
                  {products.map((p) => {
                    const wh = warehouseStock
                      .filter((w) => w.prod.id === p.id)
                      .reduce((s, w) => s + w.inv.quantity, 0);
                    const sf = salesFloorStock
                      .filter((w) => w.prod.id === p.id)
                      .reduce((s, w) => s + w.inv.quantity, 0);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name}（倉庫 {wh} / 賣場 {sf} {p.unit}）
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">
                    調撥上架數量（可用上限 {fefoPlan.totalAvailable}）
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, fefoPlan.totalAvailable)}
                    value={repQty}
                    onChange={(e) =>
                      setRepQty(Math.max(1, Number(e.target.value) || 1))
                    }
                    className="px-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">
                    執行補貨員工
                  </label>
                  <select
                    value={repEmpId}
                    onChange={(e) => setRepEmpId(e.target.value)}
                    className="px-input"
                  >
                    {employees
                      .filter((e) => e.store_id === storeId)
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name}（{emp.department}）
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  busy ||
                  loading ||
                  fefoPlan.steps.length === 0 ||
                  fefoPlan.unfulfilled > 0
                }
                className="px-btn px-btn-navy w-full"
              >
                確認依 FEFO 原則調撥上架
              </button>
            </form>
          </section>

          <section className="px-card p-6 lg:col-span-7">
            <h3 className="text-lg font-bold">
              即時 FEFO 自動配批預覽（WAREHOUSE → SALES_FLOOR）
            </h3>
            {fefoPlan.steps.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-px-ink/40 bg-px-paper/60 p-6 text-center text-xs text-neutral-600">
                門市倉庫沒有可用批號，請先驗收入庫或改選其他商品。
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {fefoPlan.steps.map((s, idx) => (
                  <div
                    key={s.batch.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-px-ink/30 bg-px-ice/50 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-px-navy font-bold text-white">
                        {idx + 1}
                      </span>
                      <div>
                        <div className="font-mono font-bold">{s.batch.id}</div>
                        <div className="text-neutral-600">
                          有效期限：<strong>{s.batch.expiry_date}</strong> · 批號{" "}
                          {s.batch.batch_number}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-px-navy">
                        本次調撥 +{s.allocated}
                      </div>
                      <div className="text-neutral-500">
                        倉庫 {s.available} → {s.available - s.allocated}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6 border-t border-px-ink/20 pt-4">
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-600">
                近期門市補貨紀錄
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-px-ink/30 bg-px-paper">
                    <tr>
                      <th className="px-3 py-2">單號</th>
                      <th className="px-3 py-2">商品／批號</th>
                      <th className="px-3 py-2 text-right">數量</th>
                      <th className="px-3 py-2">時間</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {replenishments.slice(0, 6).map((r) => {
                      const b = batchMap.get(r.batch_id);
                      const p = b ? productMap.get(b.product_id) : undefined;
                      return (
                        <tr key={r.id}>
                          <td className="px-3 py-2 font-mono">{r.id}</td>
                          <td className="px-3 py-2">
                            <span className="font-bold">
                              {p?.name ?? r.batch_id}
                            </span>{" "}
                            <span className="font-mono text-neutral-500">
                              ({r.batch_id})
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-px-navy">
                            +{r.replenishment_qty}
                          </td>
                          <td className="px-3 py-2 font-mono text-neutral-500">
                            {r.replenished_at.slice(5, 16)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 02: 惜食光 & Member Promotions Engine (Highlight)             */}
      {/* ================================================================= */}
      {activeTab === "promotions" && (
        <div className="space-y-6">
          <section className="px-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  即期生鮮惜食光促銷管理（距離到期 ≤ 24 小時）
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">8 小時內建議 6 折，8 至 24 小時建議 8 折。過期品須報廢。</p>
              </div>
              <button
                type="button"
                disabled={busy || xsg60List.length + xsg80List.length === 0}
                onClick={handleApplyXsgAll}
                className="px-btn px-btn-navy"
              >
                全部套用惜食光標籤（{xsg60List.length + xsg80List.length} 批）
              </button>
            </div>

            <div className="p-6">
              {monitoredNearExpiry.length === 0 ? (
                <div className="rounded-xl border border-dashed border-px-ink/40 bg-px-paper/50 p-6 text-center text-xs text-neutral-600">
                  目前時段賣場內無 24 小時內即期生鮮（請由頁首切換「門市模擬時鐘」測試不同時段）。
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {monitoredNearExpiry.map((item) => {
                    const isExp = item.tier === "EXPIRED";
                    const is60 = item.xsgPromo?.id === "PROMO-XSG-60";
                    const is80 = item.xsgPromo?.id === "PROMO-XSG-80";
                    return (
                      <div
                        key={item.inv.id}
                        className={`flex flex-col justify-between rounded-xl border-[1.5px] border-slate-200 p-4 ${
                          isExp
                            ? "bg-px-blush/60"
                            : is60 || is80
                              ? "bg-px-yellow/25"
                              : "bg-white"
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <Image
                                src={getProductImage(item.prod.id,item.prod.name)}
                                alt={item.prod.name}
                                width={44}
                                height={44}
                                className="h-11 w-11 rounded-lg border border-slate-200 object-contain"
                              />
                              <div>
                                <div className="text-sm font-bold">
                                  {item.prod.name}
                                </div>
                                <div className="font-mono text-[11px] text-neutral-600">
                                  {item.batch.id} · 效期 {item.batch.expiry_date}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-bold ${
                                isExp
                                  ? "bg-px-red text-white"
                                  : "bg-px-yellow text-px-ink"
                              }`}
                            >
                              {isExp ? "已過期" : `剩 ${item.remainingHours}h`}
                            </span>
                          </div>

                          {/* ESL Electronic Shelf Label */}
                          <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-neutral-900 px-3 py-2 text-white">
                            <div>
                              <div className="text-[10px] text-neutral-400">
                                電子價籤 ESL
                              </div>
                              <div className="text-xs font-bold">
                                {isExp
                                  ? "禁止結帳・請下架報廢"
                                  : is60
                                    ? "★ 惜食光 6 折已貼標"
                                    : is80
                                      ? "★ 惜食光 8 折已貼標"
                                      : "原價販售中"}
                              </div>
                            </div>
                            <div className="text-right font-mono">
                              {item.xsgPromo && !isExp ? (
                                <>
                                  <div className="text-[10px] text-neutral-400 line-through">
                                    {formatNtd(item.prod.selling_price)}
                                  </div>
                                  <div className="text-base font-bold text-px-yellow">
                                    {formatNtd(item.effectivePrice)}
                                  </div>
                                </>
                              ) : (
                                <div className="text-base font-bold">
                                  {formatNtd(item.prod.selling_price)}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="mt-2 flex justify-between text-xs text-neutral-600">
                            <span>
                              賣場庫存：
                              <strong>
                                {item.inv.quantity} {item.prod.unit}
                              </strong>
                            </span>
                            <span>批次進價 NT${item.batch.unit_cost}</span>
                          </div>
                        </div>

                        <div className="mt-3 pt-3 border-t border-px-ink/15">
                          {isExp ? (
                            <button
                              type="button"
                              onClick={() => {
                                if(!u.can("sales.edit"))return;setScrapInvId(item.inv.id);
                                setScrapQty(item.inv.quantity);
                                setScrapReason("過期報廢（惜食光偵測逾效期）");
                                setActiveTab("pos");
                              }}
                              disabled={!u.can("sales.edit")} className="w-full rounded-lg border border-slate-200 bg-red-50 py-1.5 text-xs font-medium text-red-800"
                            >
                              {u.can("sales.edit")?"建立報廢單":"已過期 · 請通知倉管"}
                            </button>
                          ) : (
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  mutate("/api/marketing", {
                                    action: "apply_xsg_tags",
                                    payload: {
                                      batch_ids: [item.batch.id],
                                      discount_rate: 0.6,
                                    },
                                  })
                                }
                                className={`rounded-lg border border-slate-200 py-1.5 text-xs font-bold ${
                                  is60
                                    ? "bg-px-navy text-white"
                                    : "bg-white hover:bg-px-paper"
                                }`}
                              >
                                {is60
                                  ? "✓ 已貼 6 折"
                                  : `6 折 ($${roundMoney(item.prod.selling_price * 0.6)})`}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  mutate("/api/marketing", {
                                    action: "apply_xsg_tags",
                                    payload: {
                                      batch_ids: [item.batch.id],
                                      discount_rate: 0.8,
                                    },
                                  })
                                }
                                className={`rounded-lg border border-slate-200 py-1.5 text-xs font-bold ${
                                  is80
                                    ? "bg-px-navy text-white"
                                    : "bg-white hover:bg-px-paper"
                                }`}
                              >
                                {is80
                                  ? "✓ 已貼 8 折"
                                  : `8 折 ($${roundMoney(item.prod.selling_price * 0.8)})`}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Member Promotions */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="px-card p-6 lg:col-span-5">
              <h3 className="text-lg font-bold">
                新增會員促銷活動
              </h3>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "POINTS", label: "滿額贈點" },
                    { id: "BOGO", label: "買一送一" },
                    { id: "SECOND_50", label: "第二件五折" },
                  ] as const
                ).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => switchPromoTemplate(tpl.id)}
                    className={`rounded-lg border border-slate-200 py-2 text-xs font-bold ${
                      promoTemplate === tpl.id
                        ? "bg-px-navy text-white"
                        : "bg-white hover:bg-px-paper"
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleCreatePromo} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold">
                    活動名稱
                  </label>
                  <input
                    type="text"
                    required
                    value={promoName}
                    onChange={(e) => setPromoName(e.target.value)}
                    className="px-input"
                  />
                </div>
                {promoTemplate === "POINTS" ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        滿額門檻 (NT$)
                      </label>
                      <input
                        type="number"
                        min={100}
                        step={50}
                        value={promoMinSpend}
                        onChange={(e) =>
                          setPromoMinSpend(Number(e.target.value) || 100)
                        }
                        className="px-input"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        點數倍率
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={10}
                        value={promoMultiplier}
                        onChange={(e) =>
                          setPromoMultiplier(Number(e.target.value) || 2)
                        }
                        className="px-input"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-bold">
                      指定活動商品
                    </label>
                    <select
                      value={promoProductId}
                      onChange={(e) => {
                        setPromoProductId(e.target.value);
                        const p = productMap.get(e.target.value);
                        if (p) {
                          setPromoName(
                            promoTemplate === "BOGO"
                              ? `會員專享：${p.name} 買一送一`
                              : `限時促銷：${p.name} 第二件五折`
                          );
                        }
                      }}
                      className="px-input"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}（原價 NT${p.selling_price}）
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="px-btn px-btn-navy w-full"
                >
                  建立並立即啟用促銷活動
                </button>
              </form>
            </section>

            <section className="px-card p-6 lg:col-span-7">
              <h3 className="text-lg font-bold">促銷活動主檔</h3>
              <div className="mt-3 space-y-2">
                {promotions.map((promo) => (
                  <div
                    key={promo.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-px-ink/30 bg-px-paper/60 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold">{promo.name}</div>
                      <div className="font-mono text-[11px] text-neutral-600 break-all">
                        {promo.id} · {labelZh(promo.promo_type)} · 數值{" "}
                        {promo.discount_value} · {promo.target_condition ?? "無"}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        mutate("/api/marketing", {
                          action: "toggle_promo",
                          id: promo.id,
                        })
                      }
                      className={`shrink-0 rounded-md border border-slate-200 px-3 py-1 font-bold ${
                        promo.is_active
                          ? "bg-px-mint"
                          : "bg-white text-neutral-500"
                      }`}
                    >
                      {promo.is_active ? "啟用中" : "已停用"}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 03: POS / PX Go Multi-Item Checkout + Scrap Records           */}
      {/* ================================================================= */}
      {activeTab === "pos" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left Catalog */}
            <section className="px-card p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    賣場商品批號清單（依效期排序，過期自動鎖定）
                  </h2>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setChannel("POS_STORE")}
                    className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      channel === "POS_STORE"
                        ? "border-px-navy bg-px-navy text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    門市 POS
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannel("PX_GO_DELIVERY")}
                    className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      channel === "PX_GO_DELIVERY"
                        ? "border-px-navy bg-px-navy text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    全聯小時達
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {salesFloorStock.map((row) => {
                  const isExp = row.tier === "EXPIRED";
                  const inCart =
                    cart.find((c) => c.inventory_id === row.inv.id)?.quantity ??
                    0;
                  return (
                    <div
                      key={row.inv.id}
                      className={`flex flex-col justify-between border-t border-neutral-200 py-3 ${
                        isExp
                          ? "bg-px-blush/50"
                          : inCart > 0
                            ? "bg-px-ice/70"
                            : "bg-white"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <Image
                          src={getProductImage(row.prod.id,row.prod.name)}
                          alt={row.prod.name}
                          width={44}
                          height={44}
                          className="h-11 w-11 rounded-lg border border-slate-200 object-contain"
                        />
                        <div className="min-w-0 flex-1 text-xs">
                          <div className="font-bold">{row.prod.name}</div>
                          <div className="font-mono text-[11px] text-neutral-500">
                            {row.batch.id} · 效期 {row.batch.expiry_date}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-px-navy">
                              {formatNtd(row.effectivePrice)}
                            </span>
                            {row.xsgPromo && !isExp && (
                              <span className="rounded bg-px-yellow px-1.5 py-0.5 text-[10px] font-bold">
                                惜食光 {row.xsgPromo.discount_value * 10} 折
                              </span>
                            )}
                            <span className="text-[11px] text-neutral-600">
                              餘 {row.inv.quantity} {row.prod.unit}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="mt-3">
                        {isExp ? (
                          <button
                            type="button"
                            onClick={() => {
                              if(!u.can("sales.edit"))return;setScrapInvId(row.inv.id);
                              setScrapQty(row.inv.quantity);
                              setScrapReason("過期報廢（POS 攔截逾效期品）");
                            }}
                            disabled={!u.can("sales.edit")} className="w-full rounded-lg border border-slate-200 bg-red-50 py-1.5 text-xs font-medium text-red-800"
                          >
                            {u.can("sales.edit")?"已過期 · 帶入報廢單":"已過期 · 禁止結帳"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!u.can("sales.create")||inCart >= row.inv.quantity}
                            onClick={() => addToCart(row)}
                            className="w-full rounded-lg border border-slate-200 bg-px-navy py-1.5 text-xs font-bold text-white disabled:opacity-40"
                          >
                            {inCart > 0
                              ? `再加 1 件（購物車已有 ${inCart}）`
                              : "+ 加入結帳車"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Right Cart & Scrap */}
            <div className="space-y-6 lg:col-span-5">
              <section className="px-card p-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold">
                    {channel === "PX_GO_DELIVERY"
                      ? "全聯小時達結帳車"
                      : "門市 POS 收銀結帳車"}
                  </h3>
                  {cart.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCart([])}
                      className="text-xs font-bold text-px-red"
                    >
                      清空
                    </button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="mb-1 block font-bold">會員編號</label>
                    <input
                      type="text"
                      value={memberId}
                      onChange={(e) => setMemberId(e.target.value)}
                      placeholder="留空為非會員"
                      className="px-input"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold">付款方式</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(
                          e.target.value as
                            | "CASH"
                            | "CREDIT_CARD"
                            | "PX_PAY"
                            | "E_PAYMENT"
                        )
                      }
                      className="px-input"
                    >
                      <option value="PX_PAY">PX Pay</option>
                      <option value="CASH">現金</option>
                      <option value="CREDIT_CARD">信用卡</option>
                      <option value="E_PAYMENT">全支付／電子支付</option>
                    </select>
                  </div>
                </div>

                {cartSummary.lines.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-px-ink/40 bg-px-paper/60 p-5 text-center text-xs text-neutral-600">
                    請由左側點選未過期賣場商品加入購物車，系統將自動套用惜食光／買一送一／第二件五折並試算福利點數。
                  </div>
                ) : (
                  <div className="mt-4 space-y-2">
                    {cartSummary.lines.map((l) => (
                      <div
                        key={l.inventory_id}
                        className="rounded-xl border border-px-ink/30 bg-px-paper/60 p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold">
                              {l.stockRow.prod.name}
                            </div>
                            {l.appliedPromoName && (
                              <div className="text-[11px] font-bold text-emerald-700">
                                ✓ {l.appliedPromoName} (-{formatNtd(l.disc)})
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQty(
                                  l.inventory_id,
                                  l.quantity - 1,
                                  l.stockRow.inv.quantity
                                )
                              }
                              className="h-6 w-6 rounded border border-slate-200 bg-white font-bold"
                            >
                              -
                            </button>
                            <span className="w-5 text-center font-mono font-bold">
                              {l.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQty(
                                  l.inventory_id,
                                  l.quantity + 1,
                                  l.stockRow.inv.quantity
                                )
                              }
                              className="h-6 w-6 rounded border border-slate-200 bg-white font-bold"
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <div className="mt-1 flex justify-between font-mono text-[11px]">
                          <span>均價 {formatNtd(l.unitPrice)}</span>
                          <span className="font-bold">
                            {formatNtd(l.lineFinal)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4 space-y-1.5 border-t border-neutral-200 py-3 text-xs font-mono">
                  <div className="flex justify-between">
                    <span>原價小計</span>
                    <span>{formatNtd(cartSummary.subtotal)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-emerald-700">
                    <span>促銷折讓</span>
                    <span>-{formatNtd(cartSummary.totalDiscount)}</span>
                  </div>
                  <div className="flex justify-between border-t border-px-ink/20 pt-1.5 text-base font-bold text-px-navy">
                    <span>實收總金額</span>
                    <span>{formatNtd(cartSummary.finalAmount)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] font-bold text-amber-800">
                    <span>
                      贈送福利點數
                      {cartSummary.pointsMultiplier > 1
                        ? ` (${cartSummary.pointsMultiplier}倍送!)`
                        : ""}
                    </span>
                    <span>+{cartSummary.earnedPoints} 點</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={
                    !u.can("sales.create")||busy ||
                    loading ||
                    cartSummary.lines.length === 0 ||
                    cartSummary.hasExpired
                  }
                  onClick={handleCheckout}
                  className="px-btn px-btn-navy mt-4 w-full"
                >
                  確認結帳
                </button>
              </section>

              {u.can("sales.edit")&&
              <section className="px-card p-6">

                <h3 className="mt-1 text-lg font-bold">
                  生鮮／過期商品報廢單
                </h3>
                <form onSubmit={handleScrap} className="mt-3 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold">
                      選擇報廢批號
                    </label>
                    <select
                      value={activeScrapOption?.inv.id ?? ""}
                      onChange={(e) => setScrapInvId(e.target.value)}
                      className="px-input"
                    >
                      {enrichedInventory.map(({ inv, batch, prod, tier }) => (
                        <option key={inv.id} value={inv.id}>
                          {tier === "EXPIRED" ? "[已過期] " : ""}[
                          {labelZh(inv.storage_location)}] {prod.name} ·{" "}
                          {batch.batch_number} · 進價 NT${batch.unit_cost} · 餘{" "}
                          {inv.quantity}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        報廢數量
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={activeScrapOption?.inv.quantity ?? 10}
                        value={scrapQty}
                        onChange={(e) => setScrapQty(Number(e.target.value))}
                        className="px-input"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        成本損失（進價 × 數量）
                      </label>
                      <div className="px-input bg-px-blush font-bold text-px-red">
                        {formatNtd(
                          roundMoney(
                            (activeScrapOption?.batch.unit_cost ?? 0) * scrapQty
                          )
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">
                      報廢原因
                    </label>
                    <input
                      type="text"
                      value={scrapReason}
                      onChange={(e) => setScrapReason(e.target.value)}
                      className="px-input"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !activeScrapOption}
                    className="px-btn px-btn-dark w-full"
                  >
                    確認報廢
                  </button>
                </form>
              </section>}</div></div>{/* Orders & Scraps History */}
          <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
            <section className="px-card overflow-hidden">
              <div className="border-b-[1.5px] border-slate-200 bg-px-paper px-5 py-3.5">
                <h3 className="font-bold">門市銷售訂單紀錄</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-px-ink/30 bg-px-ice/60">
                    <tr>
                      <th className="px-4 py-2.5">訂單編號</th>
                      <th className="px-4 py-2.5">通路 / 商品</th>
                      <th className="px-4 py-2.5 text-right">原價</th>
                      <th className="px-4 py-2.5 text-right">折讓</th>
                      <th className="px-4 py-2.5 text-right">實收</th>
                      <th className="px-4 py-2.5 text-right">點數</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {orders.slice(0, 10).map((ord) => {
                      const items = orderItems.filter(
                        (i) => i.order_id === ord.id
                      );
                      const firstProd = productMap.get(
                        items[0]?.product_id ?? ""
                      );
                      return (
                        <tr key={ord.id}>
                          <td className="px-4 py-3 font-mono font-bold text-px-navy">
                            {ord.id}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold">
                              {firstProd?.name ?? "門市商品"}{" "}
                              {items.length > 1 ? `等 ${items.length} 項` : ""}
                            </div>
                            <div className="text-[11px] text-neutral-500">
                              {labelZh(ord.channel)} · {ord.member_id ?? "非會員"}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {formatNtd(ord.subtotal_amount)}
                          </td>
                          <td className="px-4 py-3 text-right text-px-red">
                            -{formatNtd(ord.discount_amount)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold">
                            {formatNtd(ord.final_amount)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">
                            {ord.earned_points} 點
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="px-card overflow-hidden">
              <div className="border-b-[1.5px] border-slate-200 bg-px-blush px-5 py-3.5">
                <h3 className="font-bold">商品報廢紀錄</h3>
              </div>
              <div className="divide-y divide-neutral-200 p-4">
                {scraps.map((s) => {
                  const prod = productMap.get(s.product_id);
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 text-xs"
                    >
                      <div>
                        <div className="font-bold">
                          {prod?.name ?? s.product_id}
                        </div>
                        <div className="text-neutral-600">
                          {s.scrap_qty} 件 · {s.reason}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-px-red">
                        -{formatNtd(s.cost_loss)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 04: Daily Finance Sync & Balanced Journal Entries             */}
      {/* ================================================================= */}
      {activeTab === "finance" && (
        <div className="space-y-6">
          <section className="px-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  每日銷售總額、折扣折讓與報廢損耗財務彙總
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">結帳與報廢後自動產生傳票。</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportFinanceJson}
                  className="px-btn"
                >
                  匯出財務對帳資料
                </button>
                <Link
                  href="/finance/ledger"
                  className="px-btn px-btn-navy inline-flex items-center"
                >
                  前往財務總帳查核
                </Link>
              </div>
            </div>

            <div role="group" aria-label="銷售與報廢摘要" className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-neutral-600 tabular-nums">
        <span>銷售原價 <strong className="text-px-ink">{formatNtd(financeSummary.grossSales)}</strong></span>
        <span>折扣折讓 <strong className="text-px-ink">{formatNtd(financeSummary.totalDiscount)}</strong></span>
        <span>實收淨額 <strong className="text-px-ink">{formatNtd(financeSummary.netSales)}</strong></span>
        <span>報廢損耗 <strong className="text-px-ink">{formatNtd(financeSummary.totalScrapLoss)}</strong></span>
      </div>
            <p className="mt-2 text-xs text-neutral-600">門市 {financeSummary.posCount} 筆 · 小時達 {financeSummary.pxGoCount} 筆 · 報廢 {financeSummary.totalScrapQty} 件（按進價計算）</p>
          </section>

          <section className="px-card overflow-hidden">
            <div className="border-b-[1.5px] border-slate-200 bg-px-paper px-5 py-3.5">
              <h3 className="font-bold">
                行銷模組拋轉生成之財務會計傳票明細
              </h3>
            </div>
            <div className="divide-y divide-neutral-200 p-5 space-y-5">
              {financeSummary.marketingEntries.slice(0, 6).map((je) => {
                const lines = journalLines.filter(
                  (l) => l.journal_entry_id === je.id
                );
                const dSum = roundMoney(
                  lines.reduce((s, l) => s + l.debit_amount, 0)
                );
                const cSum = roundMoney(
                  lines.reduce((s, l) => s + l.credit_amount, 0)
                );
                return (
                  <div key={je.id} className="pt-4 first:pt-0">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-slate-200 bg-px-navy px-2 py-0.5 font-mono font-bold text-white">
                          {je.voucher_no}
                        </span>
                        <span className="rounded border border-slate-200 bg-px-yellow px-2 py-0.5 font-bold">
                          {labelZh(je.source_type)}
                        </span>
                        <span className="font-bold">{je.description}</span>
                      </div>
                      <span className="rounded-full border border-slate-200 bg-px-mint px-2.5 py-0.5 font-bold">
                        ✓ 借貸平衡（{formatNtd(dSum)} = {formatNtd(cSum)}）·{" "}
                        {labelZh(je.posting_status)}
                      </span>
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-px-ink/30 text-neutral-500">
                        <tr>
                          <th className="py-1.5">會計科目</th>
                          <th className="py-1.5">分錄說明</th>
                          <th className="py-1.5 text-right">借方</th>
                          <th className="py-1.5 text-right">貸方</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 font-mono">
                        {lines.map((l) => {
                          const acc = coaMap.get(l.account_id);
                          return (
                            <tr key={l.id}>
                              <td className="py-1.5 font-sans font-semibold">
                                {acc
                                  ? `${acc.account_code} ${acc.account_name}`
                                  : l.account_id}
                              </td>
                              <td className="py-1.5 font-sans text-neutral-600">
                                {l.line_description}
                              </td>
                              <td className="py-1.5 text-right">
                                {l.debit_amount > 0
                                  ? formatNtd(l.debit_amount)
                                  : "—"}
                              </td>
                              <td className="py-1.5 text-right">
                                {l.credit_amount > 0
                                  ? formatNtd(l.credit_amount)
                                  : "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
