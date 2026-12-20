import { readDb, writeDb, type ErpDatabase } from "@/lib/db";
import { makeId, nowTimestamp, roundMoney, todayDate } from "@/lib/formatters";
import type {
  AccountingPeriod,
  AccountsPayable,
  AccountsPayablePayment,
  AccountsPayablePaymentPaymentMethod,
  ChartOfAccount,
  ChartOfAccountAccountType,
  ChartOfAccountNormalBalance,
  ExpenseRecord,
  ExpenseRecordExpenseStatus,
  ExpenseRecordPaymentMethod,
  JournalEntry,
  JournalEntryLine,
  JournalEntryPostingStatus,
  JournalEntrySourceType,
  PayrollPayment,
  PayrollPaymentPaymentMethod,
  SalesPayment,
  SalesPaymentPaymentMethod,
  SalesPaymentTransactionType,
  StoreDailyClosing,
} from "@/types/erp";

export function assertOpenPeriod(db: ErpDatabase, periodId: string): AccountingPeriod {
  const period = db.accounting_periods.find((p) => p.id === periodId);
  if (!period) throw new Error(`找不到會計期間 ${periodId}`);
  if (period.period_status === "CLOSED") {
    throw new Error(`會計期間 ${period.id} 已關帳 (CLOSED)，依規定禁止寫入或過帳傳票`);
  }
  return period;
}

export function getDefaultOpenPeriodId(db: ErpDatabase): string {
  const open = db.accounting_periods.find((p) => p.period_status === "OPEN");
  if (!open) throw new Error("目前無開啟中的會計期間 (OPEN)，請先開啟會計期間");
  return open.id;
}

export function insertBalancedJournalEntryInDb(
  db: ErpDatabase,
  input: {
    voucher_date: string;
    accounting_period_id: string;
    store_id: string | null;
    source_type: JournalEntrySourceType;
    source_id: string | null;
    description: string;
    created_by: string;
    posting_status?: JournalEntryPostingStatus;
    lines: Array<{
      account_id: string;
      debit_amount: number;
      credit_amount: number;
      line_description: string;
    }>;
  }
): { entry: JournalEntry; lines: JournalEntryLine[] } {
  assertOpenPeriod(db, input.accounting_period_id);
  if (input.lines.length < 2) {
    throw new Error("複式簿記傳票至少需包含 2 筆分錄明細");
  }

  let debitSum = 0;
  let creditSum = 0;
  for (const line of input.lines) {
    if (line.debit_amount < 0 || line.credit_amount < 0) {
      throw new Error("借方與貸方金額不可為負數");
    }
    if (line.debit_amount > 0 && line.credit_amount > 0) {
      throw new Error("單筆分錄不可同時填入借方與貸方金額");
    }
    if (line.debit_amount === 0 && line.credit_amount === 0) {
      throw new Error("單筆分錄借貸金額不可同時為 0");
    }
    const acc = db.chart_of_accounts.find((a) => a.id === line.account_id && a.is_active);
    if (!acc) throw new Error(`會計科目 ${line.account_id} 不存在或未啟用`);
    debitSum = roundMoney(debitSum + line.debit_amount);
    creditSum = roundMoney(creditSum + line.credit_amount);
  }

  if (debitSum <= 0 || debitSum !== creditSum) {
    throw new Error(`傳票借貸不平衡：借方 ${debitSum} ≠ 貸方 ${creditSum}`);
  }

  const entryId = makeId("JE");
  const voucherNo = `VCH-${todayDate().replace(/-/g, "")}-${String(db.journal_entries.length + 1).padStart(4, "0")}`;
  const status: JournalEntryPostingStatus = input.posting_status ?? "DRAFT";
  const ts = nowTimestamp();

  const entry: JournalEntry = {
    id: entryId,
    voucher_no: voucherNo,
    voucher_date: input.voucher_date,
    accounting_period_id: input.accounting_period_id,
    store_id: input.store_id,
    source_type: input.source_type,
    source_id: input.source_id,
    description: input.description,
    created_by: input.created_by,
    approved_by: status === "APPROVED" || status === "POSTED" ? input.created_by : null,
    approved_at: status === "APPROVED" || status === "POSTED" ? ts : null,
    posting_status: status,
    posted_at: status === "POSTED" ? ts : null,
  };

  const lines: JournalEntryLine[] = input.lines.map((line, idx) => ({
    id: `${entryId}-L${idx + 1}`,
    journal_entry_id: entryId,
    account_id: line.account_id,
    debit_amount: roundMoney(line.debit_amount),
    credit_amount: roundMoney(line.credit_amount),
    line_description: line.line_description,
  }));

  db.journal_entries.unshift(entry);
  db.journal_entry_lines.push(...lines);
  return { entry, lines };
}

export async function createManualJournalEntry(input: {
  voucher_date: string;
  accounting_period_id: string;
  store_id: string | null;
  source_type: JournalEntrySourceType;
  source_id: string | null;
  description: string;
  created_by: string;
  post_immediately?: boolean;
  lines: Array<{
    account_id: string;
    debit_amount: number;
    credit_amount: number;
    line_description: string;
  }>;
}): Promise<{ entry: JournalEntry; lines: JournalEntryLine[] }> {
  const db = await readDb();
  const res = insertBalancedJournalEntryInDb(db, {
    ...input,
    posting_status: input.post_immediately ? "POSTED" : "DRAFT",
  });
  await writeDb(db);
  return res;
}

export async function transitionJournalEntryStatus(input: {
  id: string;
  next_status: JournalEntryPostingStatus;
  actor_id: string;
}): Promise<JournalEntry> {
  const db = await readDb();
  const entry = db.journal_entries.find((j) => j.id === input.id);
  if (!entry) throw new Error(`找不到傳票 ${input.id}`);
  assertOpenPeriod(db, entry.accounting_period_id);

  if (input.next_status === "POSTED") {
    const lines = db.journal_entry_lines.filter((l) => l.journal_entry_id === entry.id);
    const debitSum = roundMoney(lines.reduce((s, l) => s + l.debit_amount, 0));
    const creditSum = roundMoney(lines.reduce((s, l) => s + l.credit_amount, 0));
    if (debitSum <= 0 || debitSum !== creditSum) {
      throw new Error(`借貸不平衡 (${debitSum} vs ${creditSum})，禁止過帳`);
    }
    entry.approved_by = entry.approved_by ?? input.actor_id;
    entry.approved_at = entry.approved_at ?? nowTimestamp();
    entry.posted_at = nowTimestamp();
  } else if (input.next_status === "APPROVED") {
    entry.approved_by = input.actor_id;
    entry.approved_at = nowTimestamp();
  }
  entry.posting_status = input.next_status;
  await writeDb(db);
  return entry;
}

export async function createChartOfAccount(input: {
  account_code: string;
  account_name: string;
  account_type: ChartOfAccountAccountType;
  parent_account_id: string | null;
  normal_balance: ChartOfAccountNormalBalance;
}): Promise<ChartOfAccount> {
  const db = await readDb();
  if (db.chart_of_accounts.some((a) => a.account_code === input.account_code)) {
    throw new Error(`會計科目代碼 ${input.account_code} 已存在`);
  }
  const account: ChartOfAccount = {
    id: `COA-${input.account_code}`,
    account_code: input.account_code,
    account_name: input.account_name,
    account_type: input.account_type,
    parent_account_id: input.parent_account_id || null,
    normal_balance: input.normal_balance,
    is_active: true,
  };
  db.chart_of_accounts.push(account);
  await writeDb(db);
  return account;
}

export async function toggleChartOfAccountActive(id: string): Promise<ChartOfAccount> {
  const db = await readDb();
  const acc = db.chart_of_accounts.find((a) => a.id === id);
  if (!acc) throw new Error(`找不到會計科目 ${id}`);
  acc.is_active = !acc.is_active;
  await writeDb(db);
  return acc;
}

export async function toggleAccountingPeriodStatus(id: string, actorId: string): Promise<AccountingPeriod> {
  const db = await readDb();
  const period = db.accounting_periods.find((p) => p.id === id);
  if (!period) throw new Error(`找不到會計期間 ${id}`);
  if (period.period_status === "OPEN") {
    period.period_status = "CLOSED";
    period.closed_by = actorId;
    period.closed_at = nowTimestamp();
  } else {
    period.period_status = "OPEN";
    period.closed_by = null;
    period.closed_at = null;
  }
  await writeDb(db);
  return period;
}

export async function createStoreDailyClosing(input: {
  store_id: string;
  business_date: string;
  opening_cash_amount: number;
  system_cash_amount: number;
  counted_cash_amount: number;
  system_card_amount: number;
  actual_card_amount: number;
  system_e_payment_amount: number;
  actual_e_payment_amount: number;
  closed_by: string;
}): Promise<StoreDailyClosing> {
  const db = await readDb();
  const cashDifference = roundMoney(input.counted_cash_amount - input.system_cash_amount);
  const hasVariance =
    cashDifference !== 0 ||
    roundMoney(input.actual_card_amount - input.system_card_amount) !== 0 ||
    roundMoney(input.actual_e_payment_amount - input.system_e_payment_amount) !== 0;

  const closing: StoreDailyClosing = {
    id: makeId("CLOSE"),
    store_id: input.store_id,
    business_date: input.business_date,
    opening_cash_amount: roundMoney(input.opening_cash_amount),
    system_cash_amount: roundMoney(input.system_cash_amount),
    counted_cash_amount: roundMoney(input.counted_cash_amount),
    cash_difference: cashDifference,
    system_card_amount: roundMoney(input.system_card_amount),
    actual_card_amount: roundMoney(input.actual_card_amount),
    system_e_payment_amount: roundMoney(input.system_e_payment_amount),
    actual_e_payment_amount: roundMoney(input.actual_e_payment_amount),
    closing_status: hasVariance ? "PENDING_REVIEW" : "CLOSED",
    closed_by: input.closed_by,
    reviewed_by: hasVariance ? null : input.closed_by,
    closed_at: hasVariance ? null : nowTimestamp(),
  };

  db.store_daily_closings.unshift(closing);

  if (!hasVariance) {
    const netCashSales = roundMoney(Math.max(0, closing.system_cash_amount - closing.opening_cash_amount));
    const cardAndEpay = roundMoney(closing.system_card_amount + closing.system_e_payment_amount);
    const totalSales = roundMoney(netCashSales + cardAndEpay);
    if (totalSales > 0) {
      const lines: Array<{ account_id: string; debit_amount: number; credit_amount: number; line_description: string }> = [];
      if (netCashSales > 0) {
        lines.push({ account_id: "COA-1101", debit_amount: netCashSales, credit_amount: 0, line_description: "門市日結現金淨收" });
      }
      if (cardAndEpay > 0) {
        lines.push({ account_id: "COA-1131", debit_amount: cardAndEpay, credit_amount: 0, line_description: "門市日結刷卡與電子支付" });
      }
      lines.push({ account_id: "COA-4101", debit_amount: 0, credit_amount: totalSales, line_description: "門市日結銷貨收入" });
      insertBalancedJournalEntryInDb(db, {
        voucher_date: closing.business_date,
        accounting_period_id: getDefaultOpenPeriodId(db),
        store_id: closing.store_id,
        source_type: "DAILY_CLOSING",
        source_id: closing.id,
        description: `${closing.store_id} (${closing.business_date}) 門市日結過帳`,
        created_by: input.closed_by,
        posting_status: "POSTED",
        lines,
      });
    }
  }

  await writeDb(db);
  return closing;
}

export async function reviewStoreDailyClosing(id: string, reviewerId: string): Promise<StoreDailyClosing> {
  const db = await readDb();
  const closing = db.store_daily_closings.find((c) => c.id === id);
  if (!closing) throw new Error(`找不到日結單 ${id}`);
  if (closing.closing_status === "CLOSED") return closing;

  closing.closing_status = "CLOSED";
  closing.reviewed_by = reviewerId;
  closing.closed_at = nowTimestamp();

  const netCash = roundMoney(Math.max(0, closing.counted_cash_amount - closing.opening_cash_amount));
  const cardAndEpay = roundMoney(closing.actual_card_amount + closing.actual_e_payment_amount);
  const totalActual = roundMoney(netCash + cardAndEpay);

  if (totalActual > 0) {
    const lines: Array<{ account_id: string; debit_amount: number; credit_amount: number; line_description: string }> = [];
    if (netCash > 0) {
      lines.push({ account_id: "COA-1101", debit_amount: netCash, credit_amount: 0, line_description: "日結覆核實收現金" });
    }
    if (cardAndEpay > 0) {
      lines.push({ account_id: "COA-1131", debit_amount: cardAndEpay, credit_amount: 0, line_description: "日結覆核刷卡與電支" });
    }
    lines.push({
      account_id: "COA-4101",
      debit_amount: 0,
      credit_amount: totalActual,
      line_description: `日結覆核銷貨淨額 (現金短溢 ${closing.cash_difference})`,
    });
    insertBalancedJournalEntryInDb(db, {
      voucher_date: closing.business_date,
      accounting_period_id: getDefaultOpenPeriodId(db),
      store_id: closing.store_id,
      source_type: "DAILY_CLOSING",
      source_id: closing.id,
      description: `${closing.store_id} (${closing.business_date}) 日結覆核自動入帳`,
      created_by: reviewerId,
      posting_status: "POSTED",
      lines,
    });
  }

  await writeDb(db);
  return closing;
}

export function recordSalesPaymentInDb(
  db: ErpDatabase,
  input: {
    created_by: string;
    order_id: string;
    store_id: string;
    payment_method: SalesPaymentPaymentMethod;
    transaction_type: SalesPaymentTransactionType;
    amount: number;
    transaction_reference?: string | null;
  }
): SalesPayment {
  const payment: SalesPayment = {
    id: makeId("SPAY"),
    order_id: input.order_id,
    payment_method: input.payment_method,
    transaction_type: input.transaction_type,
    amount: roundMoney(input.amount),
    payment_status: "SUCCESS",
    transaction_reference: input.transaction_reference ?? `TXN-${Date.now().toString().slice(-8)}`,
    paid_at: nowTimestamp(),
  };
  db.sales_payments.unshift(payment);

  const debitAcc = input.payment_method === "CASH" ? "COA-1101" : "COA-1131";
  const isRefund = input.transaction_type === "REFUND";

  insertBalancedJournalEntryInDb(db, {
    voucher_date: todayDate(),
    accounting_period_id: getDefaultOpenPeriodId(db),
    store_id: input.store_id,
    source_type: "SALES",
    source_id: input.order_id,
    description: `${input.order_id} (${input.payment_method}) ${isRefund ? "退款" : "銷售收款"}入帳`,
    created_by: input.created_by,
    posting_status: "POSTED",
    lines: isRefund
      ? [
          { account_id: "COA-4101", debit_amount: payment.amount, credit_amount: 0, line_description: "銷貨退回沖減收入" },
          { account_id: debitAcc, debit_amount: 0, credit_amount: payment.amount, line_description: "退回款項" },
        ]
      : [
          { account_id: debitAcc, debit_amount: payment.amount, credit_amount: 0, line_description: `${input.payment_method} 收款` },
          { account_id: "COA-4101", debit_amount: 0, credit_amount: payment.amount, line_description: "門市銷貨收入" },
        ],
  });
  return payment;
}

export async function createSalesPayment(input: {
  created_by: string;
  order_id: string;
  payment_method: SalesPaymentPaymentMethod;
  transaction_type: SalesPaymentTransactionType;
  amount: number;
  transaction_reference?: string | null;
}): Promise<SalesPayment> {
  const db = await readDb();
  const order = db.sales_orders.find((o) => o.id === input.order_id);
  if (!order) throw new Error(`找不到銷售訂單 ${input.order_id}`);
  if (input.amount <= 0) throw new Error("收款金額必須大於 0");
  const payment = recordSalesPaymentInDb(db, { ...input, store_id: order.store_id });
  await writeDb(db);
  return payment;
}

export function createAccountsPayableInDb(
  db: ErpDatabase,
  input: {
    created_by: string;
    supplier_id: string;
    purchase_order_id: string | null;
    store_id?: string | null;
    invoice_number: string;
    invoice_date: string;
    due_date: string;
    invoice_amount: number;
  }
): AccountsPayable {
  const ap: AccountsPayable = {
    id: makeId("AP"),
    supplier_id: input.supplier_id,
    purchase_order_id: input.purchase_order_id || null,
    invoice_number: input.invoice_number,
    invoice_date: input.invoice_date,
    due_date: input.due_date,
    invoice_amount: roundMoney(input.invoice_amount),
    payable_status: "UNPAID",
    created_at: nowTimestamp(),
  };
  db.accounts_payable.unshift(ap);

  insertBalancedJournalEntryInDb(db, {
    voucher_date: input.invoice_date,
    accounting_period_id: getDefaultOpenPeriodId(db),
    store_id: input.store_id ?? "STORE-TPE-001",
    source_type: "PURCHASE",
    source_id: ap.id,
    description: `採購驗收應付帳款立帳 (${input.invoice_number})`,
    created_by: input.created_by,
    posting_status: "POSTED",
    lines: [
      { account_id: "COA-1140", debit_amount: ap.invoice_amount, credit_amount: 0, line_description: "進貨驗收存貨入帳" },
      { account_id: "COA-2141", debit_amount: 0, credit_amount: ap.invoice_amount, line_description: "應付供應商貨款" },
    ],
  });
  return ap;
}

export async function createAccountsPayable(input: {
  created_by: string;
  supplier_id: string;
  purchase_order_id: string | null;
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  invoice_amount: number;
}): Promise<AccountsPayable> {
  const db = await readDb();
  if (input.invoice_amount <= 0) throw new Error("應付金額必須大於 0");
  if (!db.suppliers.some((s) => s.id === input.supplier_id)) {
    throw new Error(`找不到供應商 ${input.supplier_id}`);
  }
  const ap = createAccountsPayableInDb(db, input);
  await writeDb(db);
  return ap;
}

export async function recordAccountsPayablePayment(input: {
  payable_id: string;
  paid_by: string;
  payment_date: string;
  payment_method: AccountsPayablePaymentPaymentMethod;
  paid_amount: number;
  transaction_reference?: string | null;
}): Promise<{ payment: AccountsPayablePayment; payable: AccountsPayable }> {
  const db = await readDb();
  const payable = db.accounts_payable.find((ap) => ap.id === input.payable_id);
  if (!payable) throw new Error(`找不到應付帳款 ${input.payable_id}`);
  if (payable.payable_status === "PAID" || payable.payable_status === "VOID") {
    throw new Error(`應付帳款狀態為 ${payable.payable_status}，不可重複付款`);
  }
  if (input.paid_amount <= 0) throw new Error("付款金額必須大於 0");

  const alreadyPaid = roundMoney(
    db.accounts_payable_payments
      .filter((p) => p.payable_id === payable.id)
      .reduce((sum, p) => sum + p.paid_amount, 0)
  );
  const remaining = roundMoney(payable.invoice_amount - alreadyPaid);
  if (input.paid_amount > remaining) {
    throw new Error(`付款金額 ${input.paid_amount} 超過未付餘額 ${remaining}，禁止超付`);
  }

  const payment: AccountsPayablePayment = {
    id: makeId("APP"),
    payable_id: payable.id,
    paid_by: input.paid_by,
    payment_date: input.payment_date,
    payment_method: input.payment_method,
    paid_amount: roundMoney(input.paid_amount),
    transaction_reference: input.transaction_reference ?? `WIRE-${Date.now().toString().slice(-6)}`,
  };
  db.accounts_payable_payments.unshift(payment);

  const newTotalPaid = roundMoney(alreadyPaid + payment.paid_amount);
  payable.payable_status = newTotalPaid >= payable.invoice_amount ? "PAID" : "PARTIALLY_PAID";

  insertBalancedJournalEntryInDb(db, {
    voucher_date: input.payment_date,
    accounting_period_id: getDefaultOpenPeriodId(db),
    store_id: null,
    source_type: "PURCHASE",
    source_id: payable.id,
    description: `沖銷應付帳款 ${payable.invoice_number} (${input.payment_method})`,
    created_by: input.paid_by,
    posting_status: "POSTED",
    lines: [
      { account_id: "COA-2141", debit_amount: payment.paid_amount, credit_amount: 0, line_description: "沖銷應付帳款" },
      { account_id: "COA-1101", debit_amount: 0, credit_amount: payment.paid_amount, line_description: `${input.payment_method} 支付貨款` },
    ],
  });

  await writeDb(db);
  return { payment, payable };
}

export async function createExpenseRecord(input: {
  store_id: string | null;
  submitted_by: string;
  expense_date: string;
  expense_category: string;
  description: string;
  amount: number;
  payment_method: ExpenseRecordPaymentMethod;
  receipt_number?: string | null;
}): Promise<ExpenseRecord> {
  const db = await readDb();
  if (input.amount <= 0) throw new Error("費用金額必須大於 0");
  const expense: ExpenseRecord = {
    id: makeId("EXP"),
    store_id: input.store_id || null,
    submitted_by: input.submitted_by,
    expense_date: input.expense_date,
    expense_category: input.expense_category,
    description: input.description,
    amount: roundMoney(input.amount),
    payment_method: input.payment_method,
    receipt_number: input.receipt_number || null,
    expense_status: "PENDING",
    approved_by: null,
    paid_at: null,
  };
  db.expense_records.unshift(expense);
  await writeDb(db);
  return expense;
}

export async function transitionExpenseStatus(input: {
  id: string;
  next_status: ExpenseRecordExpenseStatus;
  actor_id: string;
}): Promise<ExpenseRecord> {
  const db = await readDb();
  const expense = db.expense_records.find((e) => e.id === input.id);
  if (!expense) throw new Error(`找不到費用紀錄 ${input.id}`);

  if (input.next_status === "APPROVED") {
    expense.expense_status = "APPROVED";
    expense.approved_by = input.actor_id;
  } else if (input.next_status === "REJECTED") {
    expense.expense_status = "REJECTED";
    expense.approved_by = input.actor_id;
  } else if (input.next_status === "PAID") {
    expense.expense_status = "PAID";
    expense.approved_by = expense.approved_by ?? input.actor_id;
    expense.paid_at = nowTimestamp();

    const expenseAcc =
      db.chart_of_accounts.find((a) => a.account_code === "6201" && a.is_active)?.id ??
      db.chart_of_accounts.find((a) => a.account_type === "EXPENSE" && a.is_active)?.id ??
      "COA-5120";

    insertBalancedJournalEntryInDb(db, {
      voucher_date: expense.expense_date,
      accounting_period_id: getDefaultOpenPeriodId(db),
      store_id: expense.store_id,
      source_type: "EXPENSE",
      source_id: expense.id,
      description: `營業費用付款：${expense.expense_category} (${expense.description})`,
      created_by: input.actor_id,
      posting_status: "POSTED",
      lines: [
        { account_id: expenseAcc, debit_amount: expense.amount, credit_amount: 0, line_description: expense.expense_category },
        { account_id: "COA-1101", debit_amount: 0, credit_amount: expense.amount, line_description: `${expense.payment_method} 支付費用` },
      ],
    });
  }

  await writeDb(db);
  return expense;
}

export async function executePayrollPayment(input: {
  salary_record_id: string;
  payment_method: PayrollPaymentPaymentMethod;
  actor_id: string;
  transaction_reference?: string | null;
}): Promise<{ payment: PayrollPayment; journalEntry: JournalEntry }> {
  const db = await readDb();
  const salary = db.salary_records.find((s) => s.id === input.salary_record_id);
  if (!salary) throw new Error(`找不到薪資紀錄 ${input.salary_record_id}`);
  if (salary.payment_status !== "CONFIRMED") {
    throw new Error(`薪資紀錄 ${salary.id} 狀態為 ${salary.payment_status}，僅 CONFIRMED 可撥款`);
  }

  const payment: PayrollPayment = {
    id: makeId("PPAY"),
    salary_record_id: salary.id,
    paid_amount: roundMoney(salary.net_salary),
    payment_method: input.payment_method,
    transaction_reference: input.transaction_reference ?? `PAYROLL-${Date.now().toString().slice(-6)}`,
    paid_at: nowTimestamp(),
  };
  db.payroll_payments.unshift(payment);

  const { entry } = insertBalancedJournalEntryInDb(db, {
    voucher_date: todayDate(),
    accounting_period_id: getDefaultOpenPeriodId(db),
    store_id: salary.store_id,
    source_type: "PAYROLL",
    source_id: salary.id,
    description: `${salary.salary_year}/${salary.salary_month} 員工 ${salary.employee_id} 薪資撥款過帳`,
    created_by: input.actor_id,
    posting_status: "POSTED",
    lines: [
      { account_id: "COA-6101", debit_amount: payment.paid_amount, credit_amount: 0, line_description: "薪資費用" },
      { account_id: "COA-1101", debit_amount: 0, credit_amount: payment.paid_amount, line_description: `${input.payment_method} 撥付薪資` },
    ],
  });

  // TODO [Cross-Module -> HR]: 呼叫 PATCH /api/hr/salary-records，將 salary_records.payment_status 更新為 'PAID'
  salary.payment_status = "PAID";

  await writeDb(db);
  return { payment, journalEntry: entry };
}
