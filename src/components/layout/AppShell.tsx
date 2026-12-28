"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode, useState } from "react";

import { Session, useUser, auth } from "@/components/Session";
import { type Identity, access } from "@/lib/policy";
import { getStoreLabel } from "@/lib/formatters";
import "./workspace.css";
const NAV_ITEMS = [
  { href: "/", label: "營運總覽" },
  { href: "/marketing", label: "銷售與行銷" },
  { href: "/production", label: "生產製造與庫存" },
  { href: "/hr", label: "人力資源" },
  { href: "/finance", label: "財務會計" },
  { href: "/admin", label: "系統管理" },
  { href: "/integration", label: "流程整合" },
];

export function SiteHeader() {
  const u = useUser();
  const pathname = usePathname();
  const items = NAV_ITEMS.map((i) => {
    if (access(u, i.href)) return i.href==="/marketing"&&u.roleId==="cashier"?{...i,label:"櫃台結帳"}:i;
    const child = [...PROD_TABS, ...FINANCE_TABS].find(
      (t) => t.href.startsWith(i.href + "/") && access(u, t.href),
    );
    return child ? { ...i, href: child.href } : null;
  }).filter((i) => i !== null);
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-30 border-b-2 border-[#0c1659] bg-px-navy text-white shadow-sm">
      <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between px-4 sm:px-[4.2%]">
        <Link
          href="/"
          onClick={() => setMenuOpen(false)}
          className="flex items-center gap-3 focus-visible:outline-white"
          aria-label="全聯福利中心企業營運系統首頁"
        >
          <Image
            src="/images/pxmart-logo-white.svg"
            alt="全聯福利中心 PX Mart"
            width={172}
            height={20}
            className="h-7 w-auto sm:h-8 max-w-[34vw] lg:max-w-[22vw]"
            priority
          />
          <span className="hidden rounded-full border border-white/30 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-px-sky 2xl:inline-block">
            門市營運系統
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="主選單" className="hidden items-center gap-4 lg:flex">
          {items.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "text-px-sky font-bold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-px-sky"
                    : "text-white/85 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            href="/profile" className="text-sm font-bold text-px-sky underline-offset-4 hover:underline">{u.name}</Link>

          <button
            className="text-xs"
            onClick={async () => {
              await auth("logout");
              location.replace("/login");
            }}
          >
            登出
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            aria-label={menuOpen ? "關閉選單" : "開啟選單"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/60 bg-white/10 text-lg text-white hover:bg-white/20 lg:hidden"
          >
            {menuOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation */}
      {menuOpen && (
        <nav
          id="mobile-navigation"
          aria-label="手機版選單"
          className="border-t border-white/20 bg-px-navy-dark px-5 py-5 lg:hidden"
        >
          <div className="flex flex-col gap-3">
            {items.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`flex items-center justify-between rounded-xl px-4 py-3 text-base font-semibold transition-colors ${
                    active
                      ? "bg-px-sky text-px-ink"
                      : "bg-white/10 text-white hover:bg-white/15"
                  }`}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}

function Workspace({ children }: { children: React.ReactNode }) {
  return (
    <div className="workspace min-h-screen bg-px-paper text-px-ink">
      <SiteHeader key={usePathname()} />
      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-[4.2%]">
        <ModuleHeader />
        {children}
      </main>
    </div>
  );
}

const FINANCE_TABS = [
  {
    href: "/finance",
    label: "門市日結與收款",
  },
  {
    href: "/finance/ledger",
    label: "總帳傳票與期間",
  },
  {
    href: "/finance/payables",
    label: "應付帳款與費用",
  },
  {
    href: "/finance/payroll",
    label: "薪資撥款管理",
  },
];

const PROD_TABS = [
  { href: "/production", label: "門市庫存總覽" },
  {
    href: "/production/procurement",
    label: "採購與到貨驗收",
  },
  {
    href: "/production/operations",
    label: "補貨調撥與盤點",
  },
  {
    href: "/production/history",
    label: "庫存異動",
  },
  {
    href: "/production/master",
    label: "商品與供應商",
  },
];
function ModuleHeader() {
  const u = useUser();
  const pathname = usePathname();

  const area = pathname.split("/")[1];
  const titles: Record<string, string> = {
    "": "全聯營運總覽",
    production: "全聯生產製造與庫存中心",
    finance: "全聯財務會計中心",
    marketing: "全聯銷售與行銷中心",
    hr: "全聯人力資源中心",
    integration: "跨部門作業流程",
    admin: "帳號與權限管理",
    profile: "個人資料",
  };
  const title = titles[area] || titles[""];
  const tabs = (
    area === "production" ? PROD_TABS : area === "finance" ? FINANCE_TABS : []
  ).filter((t) => access(u, t.href));
  return (
    <div className="mb-7 rounded-2xl border-[1.5px] border-px-ink bg-white p-4 shadow-brutal-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            {title}
          </h1>
        </div>
        <span className="rounded-md border border-px-ink bg-px-mint px-3 py-1 text-xs font-bold">
          <select
            aria-label="目前門市"
            className="bg-transparent"
            value={u.store}
            disabled={u.stores.length === 1}
            onChange={async (e) => {
              await auth("store", { store: e.target.value });
              location.reload();
            }}
          >
            {u.stores.map((x) => (
              <option key={x} value={x}>
                {getStoreLabel(x)}
              </option>
            ))}
          </select>
        </span>
      </div>

      <div
        className={
          tabs.length
            ? "mt-3 grid gap-2 sm:grid-cols-2 " +
              (tabs.length === 5
                ? "xl:grid-cols-5 lg:grid-cols-3"
                : "lg:grid-cols-4")
            : "hidden"
        }
      >
        {tabs.map((tab) => {
          const active = pathname === tab.href;

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={
                "rounded-xl border-[1.5px] text-center text-sm font-bold px-3 py-2.5 " +
                (active
                  ? "border-px-ink bg-px-navy text-white shadow-brutal-sm"
                  : "border-px-ink/30 bg-px-paper/70 hover:border-px-ink hover:bg-px-ice")
              }
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname(),
    [u, set] = useState<Identity>(),
    [msg, say] = useState("");
  useEffect(() => {
    if (path === "/login") return;
    let active = true;
    fetch("/api/auth", { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 401) return location.replace("/login");
        const data = await r.json();
        if (active) r.ok ? set(data) : say(data.error);
      })
      .catch(() => say("連線中斷，請重新整理"));
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void auth("logout").finally(() => location.replace("/login"));
      }, 1800000);
    };
    reset();
    window.addEventListener("pointerdown", reset);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener("pointerdown", reset);
    };
  }, [path]);
  if (path === "/login") return <>{children}</>;
  if (!u) return <p className="p-8">{msg || "載入中…"}</p>;
  return (
    <Session.Provider value={u}>
      <Workspace>
        {access(u, path) ? (
          children
        ) : (
          <div className="panel">
            您沒有此頁權限。<Link href="/">返回工作首頁</Link>
          </div>
        )}
      </Workspace>
    </Session.Provider>
  );
}
