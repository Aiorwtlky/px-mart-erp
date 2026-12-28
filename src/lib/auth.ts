import fs from "node:fs";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getPool, isMysqlEnabled } from "./mysql";
import { todayDate,makeId } from "./formatters";
import { defaults,expand } from "./policy";
import { readDb,writeDb } from "./db";
import { allowed, Identity, labels, ops, roles } from "./policy";
type User = {
  login: string;
  emp: string;
  role: string;
  scope: string[];
  enabled: boolean;
  hash: string;
};
type Session = { login: string; until: number; last: number; store: string };
type Audit = { time: string; login: string; event: string; store: string };
type State = {
  users: User[];
  roles: { id: string; name: string; permissions: string[] }[];
  sessions: Record<string, Session>;
  logs: Audit[];
  attempts: Record<string, number[]>;
};
const file = () => process.env.ERP_AUTH_FILE || "db/auth.local.json";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const derive = promisify(scrypt);
async function password(p: string, salt = randomBytes(16).toString("hex")) {
  if (typeof p !== "string" || p.length < 10 || p.length > 128)
    throw new Error("密碼長度須為 10 至 128 字元");
  return salt + ":" + ((await derive(p, salt, 64)) as Buffer).toString("hex");
}
async function check(p: string, h: string) {
  if (typeof p !== "string" || p.length < 10 || p.length > 128) return false;
  return timingSafeEqual(
    Buffer.from(await password(p, h.split(":")[0])),
    Buffer.from(h),
  );
}
const g = globalThis as typeof globalThis & { erpLock?: Promise<void> };
async function state<T>(fn: (s: State,conn?:import("mysql2/promise").PoolConnection) => Promise<T>) {
  const prior = g.erpLock;
  let release!: () => void;
  g.erpLock = new Promise((r) => (release = r));
  await prior;
  try {
    if (isMysqlEnabled()) {
      const conn = await getPool().getConnection();
      try {
        await conn.beginTransaction();
        if (process.env.ERP_AUTH_REALM === "classroom") {
          // Serialize business writes with the original site without reading its credentials.
          await conn.query("SELECT section FROM auth_state FOR UPDATE");
          const [classRows] = await conn.query<any[]>(
            "SELECT content FROM auth_state WHERE section='classroom' FOR UPDATE",
          );
          const content = classRows[0]?.content;
          if (!content) throw Error("課堂帳號尚未建立");
          const school: State = typeof content === "string" ? JSON.parse(content) : content;
          const response = await fn(school, conn);
          await conn.execute(
            "UPDATE auth_state SET content=? WHERE section='classroom'",
            [JSON.stringify(school)],
          );
          await conn.commit();
          return response;
        }
        const [rows] = await conn.query<any[]>(
          "SELECT section,content FROM auth_state WHERE section IN ('users','roles','sessions','logs','attempts') FOR UPDATE",
        );
        const s = Object.fromEntries(
          rows.map((r) => [
            r.section,
            typeof r.content === "string" ? JSON.parse(r.content) : r.content,
          ]),
        ) as State;
        const result = await fn(s,conn);
        for (const [k, v] of Object.entries(s))
          await conn.execute(
            "UPDATE auth_state SET content=? WHERE section=?",
            [JSON.stringify(v), k],
          );
        await conn.commit();
        return result;
      } catch (e) {
        await conn.rollback();
        throw e;
      } finally {
        conn.release();
      }
    }
    const path = file();
    if (!fs.existsSync(path)) throw Error("尚未初始化登入資料");
    const s = JSON.parse(fs.readFileSync(path, "utf8"));
    const result = await fn(s);
    fs.writeFileSync(path + ".tmp", JSON.stringify(s), { mode: 0o600 });
    fs.renameSync(path + ".tmp", path);
    return result;
  } finally {
    release();
  }
}
const fail = (error: string, status = 403) =>
  NextResponse.json({ error }, { status });
function revoke(s: State, login: string, keep = "") {
  for (const [k, x] of Object.entries(s.sessions))
    if (x.login === login && k !== keep) delete s.sessions[k];
}
function log(s: State, login: string, event: string, store = "") {
  s.logs.unshift({ login, event, store, time: new Date().toISOString() });
  s.logs.length = Math.min(2000, s.logs.length);
}
export async function secure(
  req: Request,
  work?: (u: Identity, body: any) => Promise<NextResponse>,
) {
  const post = req.method === "POST";
  if (
    post &&
    (!req.headers.get("content-type")?.startsWith("application/json") ||
      req.headers.get("origin") !==
        (process.env.ERP_ORIGIN ||
          new URL(req.url).protocol + "//" + req.headers.get("host")))
  )
    return fail("請重新開啟系統");
  const b = post ? await req.json().catch(() => null) : {};
  if (!b || typeof b !== "object") return fail("格式錯誤", 400);
  try {
    return await state(async (s,conn) => {
      for(const id of ["cashier","stocker","supervisor"]){
        if(!s.roles.some(r=>r.id===id))s.roles.push({id,name:roles[id],permissions:expand(defaults[id])});
      }
      const now = Date.now(),
        key = hash(cookies().get("pxsid")?.value || ""),
        a = b.action;
      for (const [k, x] of Object.entries(s.sessions))
        if (x.until <= now || now - x.last > 1800000) delete s.sessions[k];
      const session = s.sessions[key];
      const db = await readDb();
      const employees = db.employees.filter(
        (e) => e.employment_status === "ACTIVE",
      );
      if (!work && a === "login") {
        for (const [k, v] of Object.entries(s.attempts))
          if (!v.some((t) => now - t < 600000)) delete s.attempts[k];
        const classroom = isMysqlEnabled() && process.env.ERP_AUTH_REALM === "classroom";
        const rawLogin = String(b.login).trim().slice(0, 64);
        const login = classroom ? rawLogin.toLowerCase() : rawLogin,
          id = hash(login);
        const tries = (s.attempts[id] || []).filter((t) => now - t < 600000);
        if (tries.length >= 5)
          return fail("嘗試次數過多，請於十分鐘後再試", 429);
        const user = s.users.find((x) => x.login === login && x.enabled);
        // Only the isolated classroom realm has public role selection.
        // Never use it for credentials from the ordinary ERP session store.
        const classroomRole: Record<string, string> = {
          cs01:"cashier", wh01:"stocker", sm01:"supervisor", gm01:"manager",
          st01:"staff", hr01:"hr", mk01:"marketing", fa01:"finance",
          pd01:"production", pd02:"production_review", ad01:"admin",
        };
        const sample = classroom && Object.hasOwn(classroomRole, login) &&
          classroomRole[login] === user?.role && typeof b.password === "string" && b.password.length > 0;
        if (
          !user ||
          !employees.some((e) => e.id === user.emp) ||
          (!sample && !(await check(b.password, user.hash)))
        ) {
          s.attempts[id] = [...tries, now];
          log(s, login, "登入失敗");
          return fail("帳號或密碼錯誤，或帳號未啟用", 401);
        }
        delete s.attempts[id];
        delete s.sessions[key];
        const token = randomBytes(32).toString("hex");
        s.sessions[hash(token)] = {
          login,
          until: now + 28800000,
          last: now,
          store: user.scope.includes("*") ? "STORE-TPE-001" : "",
        };
        log(s, login, "登入成功");
        const res = NextResponse.json({ ok: true });
        res.cookies.set("pxsid", token, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 28800,
        });
        return res;
      }
      const user = s.users.find((x) => x.login === session?.login && x.enabled);
      const emp = employees.find((e) => e.id === user?.emp);
      const role = s.roles.find((x) => x.id === user?.role);
      if (!session || !user || !emp || !role) return fail("請重新登入", 401);
      session.last = now;
      const all = Array.from(
        new Set([...employees, ...db.inventory].map((e) => e.store_id)),
      );
      const stores = user.scope.includes("*")
        ? all
        : user.scope.length
          ? user.scope
          : [emp.store_id];
      const u: Identity = {
        roleId:user.role,login: user.login,
        emp: emp.id,
        name: emp.name,
        title: roles[role.id] ?? role.name,
        permissions: role.permissions,
        stores,
        store: stores.includes(session.store)
          ? session.store
          : stores.includes(emp.store_id)
            ? emp.store_id
            : stores[0],
      };
      if (work) {
        const result = await work(u, b);
        const saved =
          post && result.ok ? (await result.clone().json()).data : null;
        if (post)
          log(
            s,
            u.login,
            (a==="correct_expiry"&&result.ok ? "效期更正 "+b.payload.previous+" → "+b.payload.expiry_date+" "+b.payload.reason : String(a).slice(0,45)) +
              " " +
              String(
                saved?.id ||
                  saved?.order?.id ||
                  saved?.receiving?.id ||
                  saved?.payment?.id ||
                  saved?.entry?.id ||
                  b.payload?.id ||
                  b.id ||
                  "",
              ).slice(0, 60) +
              (result.ok ? " 成功" : " 未完成"),
            u.store,
          );
        return result;
      }
      if (!post) return NextResponse.json(u);
      if (a === "logout") {
        delete s.sessions[key];
        log(s, u.login, "登出");
        const r = NextResponse.json({ ok: true });
        r.cookies.delete("pxsid");
        return r;
      }
      if (a === "store" && stores.includes(b.store)) {
        session.store = b.store;
        return NextResponse.json({ ok: true });
      }
      if (a === "password") {
        if (!(await check(b.old, user.hash))) return fail("目前密碼不正確");
        user.hash = await password(b.password);
        revoke(s, user.login, key);
        log(s, u.login, "修改密碼");
        return NextResponse.json({ ok: true });
      }
      if(["team","enroll","staff_status"].includes(a)){
        if(!allowed(u,"hr.read"))return fail("僅限人資查詢");
        const frontline=["staff","cashier","stocker"];
        const local=employees.filter(e=>e.store_id===u.store);
        const findLocal=(id:string)=>local.find(e=>e.id===id);
        const ordinary=(x:User)=>frontline.includes(x.role)&&!x.scope.length&&!!findLocal(x.emp)&&x.emp!==u.emp;
        if(a==="team")return NextResponse.json({staff:local.map(e=>{
          const list=s.users.filter(x=>x.emp===e.id);
          return {id:e.id,name:e.name,department:e.department,hasAccount:!!list.length,accounts:list.filter(ordinary).map(x=>({login:x.login,title:roles[x.role],enabled:x.enabled}))}
        })});
        if(a==="staff_status"){
          const account=s.users.find(x=>x.login===b.login);
          if(!allowed(u,"hr.edit")||!account||!ordinary(account)||typeof b.enabled!=="boolean")return fail("僅能管理本店一般員工帳號");
          account.enabled=b.enabled;revoke(s,account.login);
          log(s,u.login,(b.enabled?"啟用 ":"停用 ")+account.login,u.store);
          return NextResponse.json({message:"帳號狀態已更新"});
        }
        if(!allowed(u,"hr.create"))return fail("無建檔權限");
        const target=b.emp?findLocal(b.emp):null,login=String(b.login||"").trim().toLowerCase();
        if(b.emp&&(!target||!login||s.users.some(x=>x.emp===b.emp)))return fail("請選擇本店尚未開通帳號的員工");
        let credential="";
        if(login){
          if(!frontline.includes(b.role)||!s.roles.some(r=>r.id===b.role&&r.permissions.every(k=>expand(defaults[b.role]).includes(k))))return fail("請由管理員確認職位權限");
          if(!/^[a-z][a-z0-9._-]{2,29}$/.test(login)||s.users.some(x=>x.login.toLowerCase()===login)||["pd01","pd02","ad01","mk01","hr01","fa01","gm01","st01","cs01","wh01","sm01"].includes(login))return fail("帳號已使用或格式不正確");
          if(typeof b.password!=="string"||b.password.length<10||b.password.length>128)return fail("初始密碼須為 10 至 128 字");
          credential=await password(b.password);
        }
        const emp=target?.id||makeId("EMP");
        if(!target){
          const name=String(b.name||"").trim(),department=String(b.department||"").trim(),phone=String(b.phone||"").trim(),skills=String(b.skills||"").trim()||null;
          if(!name||!department||name.length>50||department.length>50||phone.length>30||(skills?.length||0)>200||!["FULL_TIME","PART_TIME"].includes(b.employee_type))return fail("請確認姓名、部門與雇用類型");
          const row={id:emp,store_id:u.store,name,department,phone,skills,employee_type:b.employee_type,hire_date:todayDate(),employment_status:"ACTIVE" as const};
          if(conn)await conn.query("INSERT INTO employees SET ?",[row]);
          else{db.employees.push(row);await writeDb(db)}
        }
        if(login)s.users.push({emp,login,hash:credential,role:b.role,scope:[],enabled:true});
        log(s,u.login,"員工建檔 "+emp+" "+login,u.store);
        return NextResponse.json({message:login?"已開通 "+login+" · "+roles[b.role]:"已建立員工 "+emp});
      }
      if (!allowed(u, "admin.read")) return fail("無管理權限");
      if (a !== "list") {
        if (!allowed(u, "admin.edit")) return fail("無修改權限");
        const login = String(b.login || "").trim();
        if (a === "role") {
          const name = String(b.name || "").trim();
          if (
            !name ||
            !Array.isArray(b.permissions) ||
            !b.permissions.every((p: string) =>
              Object.keys(labels).some((k) =>
                Object.keys(ops).some((o) => p === k + "." + o),
              ),
            )
          )
            return fail("請檢查權限");
          const r = s.roles.find((x) => x.id === b.id);
          if (r?.id === "admin") return fail("保留系統管理員權限");
          if (!r || name !== (roles[r.id] ?? r.name)) return fail("僅能調整既有角色的權限");
          r.permissions = b.permissions;
          for (const x of s.users.filter((x) => x.role === r.id)) revoke(s, x.login);
        } else if (a === "user") {
          const old = s.users.find((x) => x.login === login);
          if (
            !/^[a-zA-Z0-9._-]{2,40}$/.test(login) ||
            !employees.some((e) => e.id === b.emp) ||
            !s.roles.some((r) => r.id === b.role) ||
            !Array.isArray(b.scope) ||
            !b.scope.every((k: string) => k === "*" || all.includes(k))
          )
            return fail("帳號、門市或角色不正確");
          if (login === u.login || (old && !b.update))
            return fail("不能修改本人或重複新增帳號");
          if (
            old?.role === "admin" &&
            (!b.enabled || b.role !== "admin") &&
            !s.users.some(
              (x) => x.login !== login && x.enabled && x.role === "admin",
            )
          )
            return fail("需保留有效管理員");
          const next = {
            login,
            emp: b.emp,
            enabled: b.enabled === true,
            scope: b.scope,
            role: b.role,
            hash: old && !b.password ? old.hash : await password(b.password),
          };
          if (old) Object.assign(old, next);
          else s.users.push(next);
          revoke(s, login);
        } else return fail("未知操作");
        log(
          s,
          u.login,
          a === "user" ? "更新帳號 " + login : "更新角色 " + b.name,
          u.store,
        );
      }
      return NextResponse.json({
        users: s.users.map(({ hash, ...x }) => x),
        roles: s.roles.map(r => ({...r, name: roles[r.id] ?? r.name})),
        logs: s.logs,
        employees: employees.map(({ id, name, store_id }) => ({
          id,
          name,
          store_id,
        })),
        all,
      });
    });
  } catch (e) {
    console.error(e instanceof Error ? e.name : "auth");
    return fail(
      e instanceof Error && e.message.startsWith("密碼長度")
        ? e.message
        : "系統尚未就緒，請確認登入資料及資料庫連線",
      500,
    );
  }
}
