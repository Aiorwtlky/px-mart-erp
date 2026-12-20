import {  type ErpDatabase } from "@/lib/db";
import { roundMoney } from "@/lib/formatters";
import { isMysqlEnabled } from "@/lib/mysql";

export interface ErpSnapshot {
  driver: "mysql" | "json";
  tables: ErpDatabase;
  kpis: {
    total_sales_revenue: number;
    total_orders_count: number;
    total_scrap_loss: number;
    active_promotions_count: number;
    total_inventory_units: number;
    total_inventory_cost_value: number;
    near_expiry_batches_count: number;
    pending_stock_counts_count: number;
    active_employees_count: number;
    total_support_hours: number;
    confirmed_unpaid_payroll_count: number;
    total_payroll_committed: number;
    total_sales_collected: number;
    total_ap_outstanding: number;
    total_expenses_paid: number;
    total_payroll_paid: number;
    posted_vouchers_count: number;
    pending_closings_count: number;
  };
}

export async function getFullErpSnapshot(db:ErpDatabase): Promise<ErpSnapshot> {

  const totalSalesRevenue = roundMoney(db.sales_orders.reduce((s, o) => s + o.final_amount, 0));
  const totalScrapLoss = roundMoney(db.scrap_records.reduce((s, r) => s + r.cost_loss, 0));

  const batchCostMap = new Map(db.product_batches.map((b) => [b.id, b.unit_cost]));
  const totalInventoryUnits = db.inventory.reduce((s, i) => s + i.quantity, 0);
  const totalInventoryCostValue = roundMoney(
    db.inventory.reduce((s, i) => s + i.quantity * (batchCostMap.get(i.batch_id) ?? 0), 0)
  );

  const paidByAp = new Map<string, number>();
  for (const p of db.accounts_payable_payments) {
    paidByAp.set(p.payable_id, roundMoney((paidByAp.get(p.payable_id) ?? 0) + p.paid_amount));
  }
  const totalApOutstanding = roundMoney(
    db.accounts_payable
      .filter((ap) => ap.payable_status !== "VOID")
      .reduce((s, ap) => s + Math.max(0, ap.invoice_amount - (paidByAp.get(ap.id) ?? 0)), 0)
  );

  const totalSalesCollected = roundMoney(
    db.sales_payments
      .filter((p) => p.payment_status === "SUCCESS")
      .reduce((s, p) => s + (p.transaction_type === "REFUND" ? -p.amount : p.amount), 0)
  );

  return {
    driver: isMysqlEnabled() ? "mysql" : "json",
    tables: db,
    kpis: {
      total_sales_revenue: totalSalesRevenue,
      total_orders_count: db.sales_orders.length,
      total_scrap_loss: totalScrapLoss,
      active_promotions_count: db.promotions.filter((p) => p.is_active).length,
      total_inventory_units: totalInventoryUnits,
      total_inventory_cost_value: totalInventoryCostValue,
      near_expiry_batches_count: db.product_batches.length,
      pending_stock_counts_count: db.stock_counts.filter((sc) => sc.count_status !== "APPROVED").length,
      active_employees_count: db.employees.filter((e) => e.employment_status === "ACTIVE").length,
      total_support_hours: roundMoney(db.support_records.reduce((s, r) => s + r.support_hours, 0)),
      confirmed_unpaid_payroll_count: db.salary_records.filter((s) => s.payment_status === "CONFIRMED").length,
      total_payroll_committed: roundMoney(db.salary_records.reduce((s, r) => s + r.net_salary, 0)),
      total_sales_collected: totalSalesCollected,
      total_ap_outstanding: totalApOutstanding,
      total_expenses_paid: roundMoney(
        db.expense_records.filter((e) => e.expense_status === "PAID").reduce((s, e) => s + e.amount, 0)
      ),
      total_payroll_paid: roundMoney(db.payroll_payments.reduce((s, p) => s + p.paid_amount, 0)),
      posted_vouchers_count: db.journal_entries.filter((j) => j.posting_status === "POSTED").length,
      pending_closings_count: db.store_daily_closings.filter((c) => c.closing_status !== "CLOSED").length,
    },
  };
}
