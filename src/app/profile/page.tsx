"use client";
import { useUser, auth } from "@/components/Session";
import { useState } from "react";
export default function Profile() {
  const u = useUser(),
    [msg, say] = useState("");
  return (
    <form
      className="panel max-w-lg"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = e.currentTarget;
        try {
          await auth("password", Object.fromEntries(new FormData(f)));
          f.reset();
          say("密碼已更新，其他裝置已登出");
        } catch (e) {
          say((e as Error).message);
        }
      }}
    >
      <h1>
        {u.name} · {u.emp}
      </h1>
      <p>
        {u.title}　{u.login}
      </p>
      {["old", "password"].map((n, i) => (
        <label key={n} className="block my-5">
          {i ? "新密碼（至少 10 字元）" : "目前密碼"}
          <input
            required
            type="password"
            name={n}
            minLength={10}
            maxLength={128}
            className="px-input"
          />
        </label>
      ))}
      <button className="px-btn px-btn-navy">修改密碼</button> {msg}
    </form>
  );
}
