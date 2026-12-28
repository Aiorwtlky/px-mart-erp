"use client";
import {Register} from "@/components/Register";
import {useUser} from "@/components/Session";
import { MarketingWorkspace } from "@/components/marketing/MarketingWorkspace";

export default function MarketingPage() {
  return useUser().can("pos.read")?<Register/>:<MarketingWorkspace />;
}
