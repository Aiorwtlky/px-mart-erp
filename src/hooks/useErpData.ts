"use client";

import { useCallback, useEffect, useState } from "react";
import { pxCatalog } from "@/lib/pxCatalog";
import type { ErpSnapshot } from "@/services/erp.service";

export interface ToastNotice {
  type: "success" | "error";
  text: string;
}

export function useErpData() {
  const [snapshot, setSnapshot] = useState<ErpSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<ToastNotice | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/erp", { cache: "no-store" });
      if(res.status===401)location.replace("/login");if (!res.ok) throw new Error("無法載入 ERP 資料");
      const data = (await res.json()) as ErpSnapshot;
      for (const product of data.tables.products) {
        const item = pxCatalog.find(x => x.id === product.id && x.original === product.name && x.barcode === product.barcode);
        if (item) product.name = item.name;
      }
      setSnapshot(data);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "載入失敗",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const mutate = useCallback(
    async (endpoint: "/api/erp" | "/api/marketing" | "/api/production" | "/api/hr" | "/api/finance", body: unknown) => {
      setBusy(true);
      setNotice(null);
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = (await res.json()) as {
          message?: string;
          error?: string;
          snapshot?: ErpSnapshot;
        };
        if(res.status===401)location.replace("/login");if (!res.ok) {
          throw new Error(json.error ?? "操作失敗");
        }
        if (json.snapshot) {
          setSnapshot(json.snapshot);
        } else {
          await refresh();
        }
        if (json.message) {
          setNotice({ type: "success", text: json.message });
        }
        return true;
      } catch (err) {
        setNotice({
          type: "error",
          text: err instanceof Error ? err.message : "執行發生錯誤",
        });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refresh]
  );

  const clearNotice = useCallback(() => setNotice(null), []);

  return { snapshot, loading, busy, notice, clearNotice, refresh, mutate };
}
