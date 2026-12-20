import { readFile } from "node:fs/promises";
import { demoRoles } from "@/lib/demoRoles";
import { secure } from "@/lib/auth";
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  return secure(req);
}
export async function POST(req: Request) {
  const origin = "http://127.0.0.1:3017";
  if (
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_LOCAL_DEMO === "1" &&
    process.env.LOCAL_DEMO_FILE &&
    req.headers.get("host") === "127.0.0.1:3017" &&
    req.headers.get("origin") === origin &&
    req.headers.get("sec-fetch-site") === "same-origin" &&
    req.headers.get("content-type") === "application/json"
  ) {
    const body = await req
      .clone()
      .json()
      .catch(() => null);
    if (
      body?.action === "login" &&
      body.localDemo === true &&
      demoRoles.some(([id]) => id === body.login)
    ) {
      const data = await readFile(process.env.LOCAL_DEMO_FILE, "utf8").catch(
        () => "",
      );
      const password = data
        .split(/\r?\n/)
        .find((line) => line.startsWith(body.login + "\t"))
        ?.split("\t")[1];
      if (!password)
        return Response.json({ error: "示範帳號未設定" }, { status: 403 });
      return secure(
        new Request(req.url, {
          method: "POST",
          headers: req.headers,
          body: JSON.stringify({
            action: "login",
            login: body.login,
            password,
          }),
        }),
      );
    }
  }
  return secure(req);
}
