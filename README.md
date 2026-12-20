# 全聯福利中心 PX Mart ERP 四大模組整合系統

本專案為 **全聯（PX Mart）ERP 管理資訊系統專題** 的完整全端系統，完整實作 **銷售與行銷（Marketing）**、**生產與庫存（Production）**、**人力資源（HR）**、**財務管理（Finance）** 四大模組，嚴格對齊組員建立的 `px-mart-erp-copilot` Skill（29 張官方資料表、250 個欄位）。

> **原組員檔案零改動承諾**：原 `px-mart-erp-copilot` 完整保留於 `.agents/skills/px-mart-erp-copilot/`，未刪除或改動任何原始 `.md` 或 `.py` 檔案；本專案以**擴充方式**提供前後端系統、MySQL 資料庫腳本、商品圖片、豐富測試假資料與團隊協作指南。

---

## 一、登入版快速啟動

使用 Node.js 24，第一次在專案根目錄執行以下指令。

```sh
npm ci
node scripts/setup-auth.mjs --demo
npm run dev -- --hostname 127.0.0.1 --port 3017
```

請妥善保存一次性輸出的各角色密碼。已初始化的環境只需啟動開發伺服器。開啟 [登入頁](http://127.0.0.1:3017/login)。

詳見[帳號、權限矩陣、展示順序、MySQL 獨立安裝與驗收限制](docs/ERP-登入與驗收.md)。原始 MySQL 種子中的付款條件與盤點原因和數字欄位不相容，請勿在團隊共用資料庫執行初始化指令。

## 二、如何上傳到 GitHub（給你自己）

專案已設定好 `.gitignore`（自動忽略 `node_modules/`、`.next/`、`.env.local`、`db/runtime-db.json`，並**保留**所有程式碼、`db/schema.mysql.sql`、`db/seed.mysql.sql`、`db/seed.json`、`public/images/` 與 `.agents/skills/`）：

```bash
cd /Users/qv/.gemini/antigravity/scratch/px-mart-erp
git init
git add .
git commit -m "feat: full 4-module PX Mart ERP with MySQL schema, enriched seed data, and Finance module"
git branch -M main
git remote add origin <你的_GITHUB_REPO_URL>
git push -u origin main
```

---

## 三、四位組員檔案對應（下載後可直接分頭改自己那份）

| 組員負責模組 | 前端頁面 | UI 元件資料夾 | 後端 Service & API | 專屬資料表數 |
| :--- | :--- | :--- | :--- | :---: |
| **銷售行銷** | `src/app/marketing/` | `src/components/marketing/` | `src/services/marketing.service.ts` · `/api/marketing` | 4 表 |
| **生產庫存** | `src/app/production/` | `src/components/production/` | `src/services/production.service.ts` · `/api/production` | 10 表 |
| **人力資源** | `src/app/hr/` | `src/components/hr/` | `src/services/hr.service.ts` · `/api/hr` | 5 表 |
| **財務管理** | `src/app/finance/` | `src/components/finance/` | `src/services/finance.service.ts` · `/api/finance` | 10 表 |
| **跨模組總覽** | `src/app/integration/` | — | `src/services/erp.service.ts` · `/api/erp` | 29 表聚合 |

---

## 四、常用指令

```bash
npm run schema:validate   # 檢查 seed.json / schema.sql / schema.mysql.sql / erp.ts 是否 100% 符合 29 表規範
npm run db:seed:enrich    # 重新產生豐富版 29 表假資料 (db/seed.json, db/seed.sql, db/seed.mysql.sql)
# 舊版業務初始化不適用於登入升級，請參考上方獨立安裝文件
npm run build             # 正式環境編譯檢查
```
