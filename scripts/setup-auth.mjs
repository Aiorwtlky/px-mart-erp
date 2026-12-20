import fs from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";
import { roles, defaults, expand } from "../src/lib/policy.ts";
const demo = process.argv.includes("--demo");
if (demo && process.env.NODE_ENV === "production")
  throw Error("正式環境禁止示範帳號");
const demoAccounts = [
  ["finance", "004", "finance"],
  ["hr", "004", "hr"],
  ["marketing", "004", "marketing"],
  ["production", "003", "production"],
  ["production_review", "001", "production"],
  ["admin", "004", "admin"],
];
const credentials = [];
const users = (demo ? demoAccounts : [["admin", "", "admin"]]).map(
  ([login, employee, role]) => {
    const salt = randomBytes(16).toString("hex"),
      p = randomBytes(15).toString("base64url");
    credentials.push([login, p]);
    return {
      login,
      emp: demo ? "EMP-" + employee : process.env.ADMIN_EMPLOYEE_ID,
      role,
      scope: ["finance", "hr", "marketing"].includes(role) ? ["*"] : [],
      enabled: true,
      hash: salt + ":" + scryptSync(p, salt, 64).toString("hex"),
    };
  },
);
if (!users[0].emp) throw Error("設定 ADMIN_EMPLOYEE_ID");
const state = {
  roles: Object.entries(roles).map(([id, name]) => ({
    id,
    name,
    permissions: expand(defaults[id]),
  })),
  users,
  logs: [],
  sessions: {},
  attempts: {},
};
if (process.env.DB_DRIVER === "mysql" || process.env.MYSQL_HOST) {
  if (!process.argv.includes("--mysql") || demo)
    throw Error("請確認 MySQL 初始化環境");
  const mysql = await import("mysql2/promise");
  const c = await mysql.createConnection({
    serverPublicKey: process.env.MYSQL_SERVER_PUBLIC_KEY
      ? fs.readFileSync(process.env.MYSQL_SERVER_PUBLIC_KEY, "utf8")
      : undefined,
    host: process.env.MYSQL_HOST,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE,
    port: +process.env.MYSQL_PORT || 3306,
  });
  try {
    await c.beginTransaction();
    const [rows] = await c.query(
      "SELECT section FROM auth_state WHERE JSON_LENGTH(content)=0 FOR UPDATE",
    );
    if (rows.length !== 5) throw Error("需要全新登入資料表");
    for (const [key, v] of Object.entries(state))
      await c.execute("UPDATE auth_state SET content=? WHERE section=?", [
        JSON.stringify(v),
        key,
      ]);
    await c.commit();
  } finally {
    await c.end();
  }
} else
  fs.writeFileSync(
    process.env.ERP_AUTH_FILE || "db/auth.local.json",
    JSON.stringify(state),
    { flag: "wx", mode: 0o600 },
  );
console.log(credentials.map((x) => x.join("\t")).join("\n"));
