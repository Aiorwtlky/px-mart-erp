import { secure } from "@/lib/auth";
import { scope } from "@/lib/guard";
import { getFullErpSnapshot } from "@/services/erp.service";
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  return secure(req, async (u) =>
    NextResponse.json(await getFullErpSnapshot(await scope(u))),
  );
}
