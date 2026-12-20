"use client";
import Image from "next/image";
import { demoRoles } from "@/lib/demoRoles";
import "./shortcuts.css";
import { useState, useEffect } from "react";
import { auth } from "@/components/Session";
export default function Login() {
  const [busy, set] = useState(false),
    [msg, say] = useState(""),
    [show, toggle] = useState(false);
  const [local, enable] = useState(false);
  useEffect(() => {
    enable(
      process.env.NODE_ENV === "development" &&
        process.env.NEXT_PUBLIC_LOCAL_DEMO === "1" &&
        location.origin === "http://127.0.0.1:3017",
    );
  }, []);
  async function quick(login: string) {
    if (busy) return;
    set(true);
    say("");
    try {
      await auth("login", { login, localDemo: true });
      location.replace("/");
    } catch {
      say("示範登入失敗，請使用員工帳號登入");
      set(false);
    }
  }
  return (
    <main className="login">
      <div className="storefront">
        <Image
          priority
          width={330}
          height={44}
          src="/images/pxmart-logo-white.svg"
          alt="全聯福利中心"
        />
        {local && (
          <>
            <select
              className="demoPicker"
              aria-label="選擇示範身分登入"
              disabled={busy}
              value=""
              onChange={(e) => {
                if (e.target.value) void quick(e.target.value);
              }}
            >
              <option value="" disabled>
                選擇示範身分登入
              </option>
              {demoRoles.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <div className="demoTargets">
              {demoRoles.map(([id, name, x, y]) => (
                <button
                  key={id}
                  type="button"
                  aria-label={name + "示範登入"}
                  disabled={busy}
                  style={{ left: x + "%", top: y + "%" }}
                  onClick={() => quick(id)}
                >
                  <span>{name}</span>
                </button>
              ))}
            </div>
          </>
        )}
        <Image
          priority
          width={800}
          height={650}
          alt=""
          src="/images/store.svg"
        />
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          set(true);
          say("");
          try {
            await auth(
              "login",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            location.replace("/");
          } catch (e) {
            say((e as Error).message);
            set(false);
          }
        }}
      >
        <Image height={42} src="/images/px-emblem.png" width={56} alt="全聯" />
        <h1>全聯福利中心</h1>
        <p>企業資源管理系統</p>
        <label>
          員工帳號
          <input
            className="px-input"
            name="login"
            autoComplete="username"
            placeholder="請輸入帳號"
            required
          />
        </label>
        <label>
          密碼
          <span className="relative block">
            <input
              className="px-input"
              name="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              placeholder="請輸入密碼"
              required
            />
            <button
              type="button"
              onClick={() => toggle(!show)}
              className="absolute right-3 top-5 text-xs text-blue-800"
            >
              {show ? "隱藏" : "顯示"}
            </button>
          </span>
        </label>
        <div role="alert" className="text-red-700 my-3 text-sm">
          {msg}
        </div>
        <button disabled={busy} className="px-btn px-btn-navy w-full">
          {busy ? "登入中…" : "登入"}
        </button>
        <details>
          <summary>忘記密碼？</summary>
          請向所屬單位的系統管理員提供員工編號，由管理員核對身分後重設密碼。
        </details>
      </form>
    </main>
  );
}
