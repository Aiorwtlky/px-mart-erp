"use client";
import { useEffect, useState } from "react";
import { auth, useUser } from "@/components/Session";
import { labels, ops } from "@/lib/policy";
import { getStoreLabel } from "@/lib/formatters";
export default function Admin() {
  const u = useUser(),
    [data, set] = useState<any>(),
    [tab, go] = useState(0),
    [edit, pick] = useState<any>(),
    [msg, say] = useState(""),
    [busy, wait] = useState(false);
  async function run(a: string, p?: object) {
    wait(true);
    try {
      set(await auth(a, p));
      pick(null);
      say(a === "list" ? "" : "已儲存變更");
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run("list");
  }, []);
  return (
    <>
      <div className="tools">
        <h1 className="mr-auto">系統管理</h1>
        {["帳號管理", "角色權限", "登入紀錄", "操作紀錄"].map((x, i) => (
          <button
            key={x}
            aria-pressed={tab === i} className={"border-b-2 px-2 py-2 text-sm font-semibold " + (tab === i ? "border-px-navy text-px-navy" : "border-transparent hover:text-px-navy")}
            onClick={() => {
              go(i);
              pick(null);
              say("");
            }}
          >
            {x}
          </button>
        ))}
      </div>
      <p role="status">{msg}</p>
      {data && (
        <div className="panel">
          {tab === 0 && u.can("admin.edit") && (
            <button
              className="px-btn mb-4"
              onClick={() => pick({ enabled: true })}
            >
              ＋ 新增帳號
            </button>
          )}
          {edit ? (
            <form
              key={edit.login || edit.id || "new"}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(tab ? "role" : "user", {
                  ...Object.fromEntries(f),
                  update: !!edit.login,
                  id: edit.id,
                  permissions: f.getAll("perm"),
                  scope: f.getAll("scope"),
                  enabled: f.has("enabled"),
                });
              }}
            >
              {tab ? (
                <>
                  <label>
                    角色名稱
                    <input
                      required
                      className="px-input"
                      name="name" readOnly
                      defaultValue={edit.name}
                    />
                  </label>
                  <div className="overflow-auto">
                    <table>
                      <thead>
                        <tr>
                          <th>功能</th>
                          {Object.values(ops).map((v) => (
                            <th key={v}>{v}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(labels).map(([k, n]) => (
                          <tr key={k}>
                            <th>{n}</th>
                            {Object.entries(ops).map(([op, v]) => (
                              <td key={op}>
                                <input
                                  type="checkbox"
                                  aria-label={n + v}
                                  name="perm"
                                  value={k + "." + op}
                                  defaultChecked={edit.permissions?.includes(
                                    k + "." + op,
                                  )}
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="sub">
                    操作權限需搭配查詢使用。儲存後，受影響的帳號需重新登入。
                  </p>
                </>
              ) : (
                <>
                  <div className="fields">
                    <label>
                      帳號
                      <input
                        className="px-input"
                        required
                        name="login"
                        defaultValue={edit.login}
                        readOnly={!!edit.login}
                      />
                    </label>
                    <label>
                      員工
                      <select
                        className="px-input"
                        name="emp"
                        defaultValue={edit.emp}
                      >
                        {data.employees.map((e: any) => (
                          <option key={e.id} value={e.id}>
                            {e.id} {e.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      角色
                      <select
                        className="px-input"
                        required
                        name="role"
                        defaultValue={edit.role || ""}
                      >
                        <option value="">請選擇</option>
                        {data.roles.map((e: any) => (
                          <option key={e.id} value={e.id}>
                            {e.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {edit.login ? "重設密碼（留空保留原密碼）" : "初始密碼"}
                      <input
                        className="px-input"
                        type="password"
                        name="password"
                        required={!edit.login}
                        minLength={10}
                        autoComplete="new-password"
                      />
                    </label>
                  </div>
                  <div className="tools">
                    存取範圍（未勾選為所屬門市）
                    {["*", ...data.all].map((s) => (
                      <label key={s}>
                        <input
                          name="scope"
                          type="checkbox"
                          value={s}
                          defaultChecked={edit.scope?.includes(s)}
                        />{" "}
                        {s === "*" ? "全公司" : getStoreLabel(s)}
                      </label>
                    ))}
                  </div>
                  <label>
                    <input
                      type="checkbox"
                      name="enabled"
                      defaultChecked={edit.enabled}
                    />{" "}
                    啟用帳號
                  </label>
                </>
              )}
              <div className="tools mt-5">
                <button disabled={busy} className="px-btn px-btn-navy">
                  儲存
                </button>
                <button
                  type="button"
                  className="px-btn"
                  onClick={() => pick(null)}
                >
                  取消
                </button>
              </div>
            </form>
          ) : tab === 0 ? (
            data.users.map((x: any) => (
              <div className="rowline" key={x.login}>
                <b>{x.login}</b>
                <span>
                  {data.employees.find((e: any) => e.id === x.emp)?.name} ·{" "}
                  {x.emp}
                </span>
                <span>
                  {data.roles.find((r: any) => r.id === x.role)?.name}
                </span>
                <span>{x.enabled ? "啟用" : "停用"}</span>
                {u.can("admin.edit") && (
                  <button
                    className="ink"
                    disabled={x.login === u.login}
                    onClick={() => pick(x)}
                  >
                    編輯
                  </button>
                )}
              </div>
            ))
          ) : tab === 1 ? (
            data.roles.map((r: any) => (
              <div key={r.id} className="rowline">
                <b>{r.name}</b>
                <span>
                  {data.users
                    .filter((x: any) => x.role === r.id)
                    .map((x: any) => x.login)
                    .join("、") || "無成員"}
                </span>
                {u.can("admin.edit") && r.id !== "admin" && (
                  <button className="ink" onClick={() => pick(r)}>
                    設定權限
                  </button>
                )}
              </div>
            ))
          ) : (
            data.logs
              .filter((x: any) => /登入|登出/.test(x.event) === (tab === 2))
              .map((x: any, i: number) => (
                <div key={i} className="rowline">
                  <span>
                    {new Date(x.time).toLocaleString("zh-TW", {
                      timeZone: "Asia/Taipei",
                      hour12: false,
                    })}
                  </span>
                  <b>{x.login}</b>
                  <span>{x.store && getStoreLabel(x.store)}</span>
                  <span>{x.event}</span>
                </div>
              ))
          )}
        </div>
      )}
    </>
  );
}
