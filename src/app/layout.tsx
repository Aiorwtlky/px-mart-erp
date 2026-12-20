import type { Metadata } from "next";
import "./globals.css";import "./enterprise.css";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "全聯福利中心 — 企業營運管理系統",
  description: "全聯福利中心門市銷售、供應鏈庫存、人力資源與財務會計整合管理系統。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
