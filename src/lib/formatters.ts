import {pxProduct} from "./pxCatalog";
export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function nowTimestamp(): string {
  const d = new Date(Date.now() + 28800000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export function todayDate(): string {
  const d = new Date(Date.now() + 28800000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function makeId(prefix: string): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const ts = Date.now().toString().slice(-6);
  return `${prefix}-${ts}-${rand}`;
}

export const PRODUCT_IMAGE_MAP: Record<string, string> = {
  "PROD-WS-001": "/images/products/swiss-roll.jpg",
  "PROD-MK-002": "/images/products/fresh-milk.jpg",
  "PROD-VG-003": "/images/products/organic-cabbage.jpg",
  "PROD-BK-004": "/images/products/pineapple-bun.jpg",
  "PROD-FZ-005": "/images/products/dumplings.jpg",
};

export const STORE_DISPLAY_LABELS: Record<string, string> = {
  "STORE-TPE-001": "台北大安店",
  "STORE-TPE-002": "台北信義店",
  "STORE-HQ-000": "全聯總公司",
};

export function getStoreLabel(storeId: string | null): string {
  if (!storeId) return "全聯總公司";
  return STORE_DISPLAY_LABELS[storeId] ?? storeId;
}

export function getProductImage(productId: string,name=""): string {
  const item=pxProduct(productId,name);if(item)return item.image;
  return PRODUCT_IMAGE_MAP[productId] ?? "/images/px-emblem.png";
}

export function formatNtd(amount: number): string {
  return `NT$ ${amount.toLocaleString("zh-TW", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

const ZH_LABELS: Record<string, string> = {
  // Channels & Storage
  POS_STORE: "門市收銀 POS",
  PX_GO_DELIVERY: "全聯小時達",
  SALES_FLOOR: "賣場陳列架",
  WAREHOUSE: "門市倉庫",
  CHILLED: "冷藏 0~7°C",
  FROZEN: "冷凍 -18°C",
  AMBIENT: "常溫",
  // Employees
  FULL_TIME: "正職月薪",
  PART_TIME: "計時人員",
  // Payment Methods
  CASH: "現金",
  CREDIT_CARD: "信用卡",
  PX_PAY: "PX Pay",
  E_PAYMENT: "全支付／電支",
  BANK_TRANSFER: "銀行轉帳",
  PETTY_CASH: "門市零用金",
  CHECK: "支票",
  // Statuses
  OPEN: "開放中",
  CLOSED: "已關帳",
  PENDING_REVIEW: "待覆核",
  DRAFT: "草稿",
  APPROVED: "已核准",
  POSTED: "已過帳",
  VOID: "已作廢",
  SUCCESS: "交易成功",
  FAILED: "交易失敗",
  PENDING: "待審核",
  REJECTED: "已退回",
  PAID: "已付款",
  UNPAID: "未付款",
  PARTIALLY_PAID: "部分付款",
  OVERDUE: "已逾期",
  CONFIRMED: "已確認待撥款",
  // Voucher Sources
  SALES: "門市銷貨",
  SCRAP: "商品報廢",
  PURCHASE: "採購應付",
  PAYROLL: "薪資撥款",
  EXPENSE: "營業費用",
  DAILY_CLOSING: "門市日結",
  STOCK_COUNT: "庫存盤點",
  MANUAL: "人工立帳",
  // Promo Types
  DISCOUNT_RATE: "折數折扣",
  BOGO: "買一送一",
  POINTS_MULTIPLIER: "點數加倍",
  // Account Types
  ASSET: "資產",
  LIABILITY: "負債",
  EQUITY: "權益",
  REVENUE: "收入",
  EXPENSE_TYPE: "費用",
  DEBIT: "借方",
  CREDIT: "貸方",
};

export function labelZh(code: string): string {
  return ZH_LABELS[code] ?? code;
}
