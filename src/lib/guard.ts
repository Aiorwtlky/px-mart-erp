import { NextResponse } from "next/server";
import { secure } from "./auth";
import { readDb } from "./db";
import { allowed, Identity } from "./policy";

import { todayDate } from "./formatters";
const rules: Record<string, Record<string, string>> = {
  production: {
    submit_purchase: "procure.submit",
    save_purchase: "procure.create",
    send_purchase: "procure.submit",
    cancel_purchase: "procure.void",
    reject_purchase: "procure.reject",
    approve_purchase: "procure.approve",
    purchase_receive: "receive.create",
    stock_count: "count.submit",
    approve_count: "count.approve",
    reject_count: "count.reject",
    replenish: "move.create",
    correct_expiry:"master.edit",
    create_product: "master.create",
    create_supplier: "master.create",
    edit_product: "master.edit",
    edit_supplier: "master.edit",
    toggle_product: "master.edit",
    toggle_supplier: "master.edit",
  },
  marketing: {
    checkout: "sales.create",
    scrap: "sales.edit",
    record_expiry: "promo.edit",
    create_promo: "promo.create",
    toggle_promo: "promo.edit",
    apply_xsg_tags: "promo.edit",
    fefo_replenish: "move.create",
  },
  hr: {
    create_employee: "hr.create",
    create_support: "hr.create",
    create_schedule: "hr.create",
    record_attendance: "hr.create",
    create_salary: "salary.create",
    confirm_salary: "salary.approve",
  },
  finance: {
    create_journal: "finance.create",
    transition_journal: "finance.approve",
    create_account: "finance.create",
    toggle_account: "finance.edit",
    toggle_period: "finance.edit",
    create_closing: "finance.create",
    review_closing: "finance.approve",
    create_sales_payment: "finance.create",
    create_ap: "finance.create",
    pay_ap: "finance.approve",
    create_expense: "finance.create",
    transition_expense: "finance.approve",
    pay_payroll: "pay.approve",
  },
};
export async function scope(u: Identity) {
  const d = await readDb(),
    can = (k: string) => allowed(u, k + ".read"),
    store = (x: { store_id: string | null }) => x.store_id === u.store;
  const hr = can("hr"),
    pay = can("pay"),
    finance = can("finance"),
    pos=can("pos"), sales = can("sales"),
    inv =
      pos || can("inventory") ||
      can("move") ||
      can("count") ||
      sales ||
      can("receive"),
    po = can("procure") || can("receive") || finance;
  d.employees = d.employees
    .filter((x) => (hr || pay || finance ? store(x) : x.id === u.emp))
    .map((x) => (hr && store(x) ? x : { ...x, phone: "", skills: null }));
  d.work_schedules = hr ? d.work_schedules.filter(store) : [];
  d.attendance_records = hr
    ? d.attendance_records.filter((x) =>
        d.employees.some((e) => store(e) && e.id === x.employee_id),
      )
    : [];
  d.support_records = hr
    ? d.support_records.filter((x) => x.original_store_id === u.store)
    : [];
  d.salary_records = pay || can("salary") ? d.salary_records.filter(store) : [];
  d.payroll_payments = pay
    ? d.payroll_payments.filter((x) =>
        d.salary_records.some((y) => y.id === x.salary_record_id),
      )
    : [];
  d.sales_orders = sales || finance ? d.sales_orders.filter(store) : [];
  d.sales_order_items = d.sales_order_items.filter((x) =>
    d.sales_orders.some((y) => y.id === x.order_id),
  );
  d.sales_payments = finance
    ? d.sales_payments.filter((x) =>
        d.sales_orders.some((y) => y.id === x.order_id),
      )
    : [];
  d.promotions = pos || sales || can("promo") ? d.promotions : [];
  d.scrap_records = sales ? d.scrap_records.filter(store) : [];
  d.inventory = inv ? d.inventory.filter(store) : [];
  d.product_batches = d.product_batches.filter(
    (x) =>
      d.inventory.some((y) => y.batch_id === x.id) ||
      d.sales_order_items.some((y) => y.batch_id === x.id),
  );
  if(pos&&!sales&&!can("inventory")){
    d.inventory=d.inventory.filter(i=>i.storage_location==="SALES_FLOOR"&&i.quantity>0);
    d.product_batches=d.product_batches.filter(b=>d.inventory.some(i=>i.batch_id===b.id)).map(b=>({...b,unit_cost:0}));
  }
  d.replenishment_records = can("move")
    ? d.replenishment_records.filter(store)
    : [];
  d.products = inv || po || can("master") || can("promo") ? d.products : [];
  d.suppliers = can("master")
    ? d.suppliers
    : po
      ? d.suppliers.map((x) => ({
          ...x,
          phone: "",
          address: "",
          contact_name: "",
          tax_id: "",
        }))
      : [];
  d.purchase_orders = po ? d.purchase_orders.filter(store) : [];
  d.purchase_order_items = d.purchase_order_items.filter((x) =>
    d.purchase_orders.some((y) => y.id === x.purchase_order_id),
  );
  d.receiving_records = d.receiving_records.filter((x) =>
    d.purchase_order_items.some((y) => y.id === x.purchase_order_item_id),
  );
  d.stock_counts = can("count") ? d.stock_counts.filter(store) : [];
  d.stock_count_items = d.stock_count_items.filter((x) =>
    d.stock_counts.some((y) => y.id === x.stock_count_id),
  );
  d.chart_of_accounts = finance ? d.chart_of_accounts : [];
  d.accounting_periods = finance ? d.accounting_periods : [];
  d.journal_entries = finance ? d.journal_entries.filter(store) : [];
  d.journal_entry_lines = d.journal_entry_lines.filter((x) =>
    d.journal_entries.some((y) => y.id === x.journal_entry_id),
  );
  d.store_daily_closings = finance ? d.store_daily_closings.filter(store) : [];
  d.expense_records = finance ? d.expense_records.filter(store) : [];
  d.accounts_payable = finance
    ? d.accounts_payable.filter(
        (x) =>
          d.purchase_orders.some((y) => y.id === x.purchase_order_id) ||
          (!x.purchase_order_id && u.store === "STORE-HQ-000"),
      )
    : [];
  d.accounts_payable_payments = d.accounts_payable_payments.filter((x) =>
    d.accounts_payable.some((y) => y.id === x.payable_id),
  );
  return d;
}
export function operation(
  req: Request,
  mod: string,
  run: (body: any) => Promise<NextResponse>,
) {
  return secure(req, async (u, b) => {
    const a = b.action,
      k = mod==="marketing"&&a==="checkout"&&allowed(u,"pos.create")?"pos.create":rules[mod][a],
      p = (b.payload ??= {}),
      deny = (error = "無操作權限或單據不在目前門市") =>
        NextResponse.json({ error }, { status: 403 });
    if (
      typeof k !== "string" ||
      !allowed(u, k) ||
      typeof p !== "object" ||
      Array.isArray(p)
    )
      return deny();
    const d = await scope(u),
      id = p.id ?? b.id;
    if (p.store_id && p.store_id !== u.store) return deny("請先切換右上方門市");
    if (mod === "production" || mod === "marketing") {
      p.store_id = u.store;
      p.employee_id = u.emp;
      p.reference_date=todayDate();
      if(k==="pos.create"){p.channel="POS_STORE";if(!Number.isFinite(p.quoted_total))return deny("請確認應收金額")}
      if((a==="correct_expiry"||a==="record_expiry")&&!d.inventory.some(x=>x.batch_id===id&&x.quantity>0))return deny();
      if(a==="purchase_receive"&&!d.purchase_orders.some(x=>x.id===p.purchase_order_id))return deny();
      if (
        (a.endsWith("_purchase") &&
          !["submit_purchase", "save_purchase"].includes(a)) ||
        a === "purchase_receive"
      ) {
        const po = d.purchase_orders.find(
          (x) => x.id === (a === "purchase_receive" ? p.purchase_order_id : id),
        );
        if (!po) return deny();
        if (
          ["approve_purchase", "reject_purchase"].includes(a) &&
          po.employee_id === u.emp
        )
          return deny("不可覆核本人單據");
        if (
          ["send_purchase", "cancel_purchase"].includes(a) &&
          po.employee_id !== u.emp
        )
          return deny();
      }
      if (
        ["approve_count", "reject_count"].includes(a) &&
        !d.stock_counts.some((x) => x.id === id && x.employee_id !== u.emp)
      )
        return deny("不可覆核本人或其他門市單據");
      if (
        a === "apply_xsg_tags" &&
        !p.batch_ids?.every((id: string) =>
          d.product_batches.some((x) => x.id === id),
        )
      )
        return deny();
      p.submit_only = true;
      p.approved_by = u.emp;
    } else if (mod === "hr") {
      if (
        a === "confirm_salary" &&
        !d.salary_records.some((x) => x.id === b.id)
      )
        return deny();
      if (a === "create_employee" || a === "create_schedule")
        p.store_id = u.store;
      if (
        !["create_employee", "confirm_salary"].includes(a) &&
        !d.employees.some(
          (e) => e.id === p.employee_id && e.store_id === u.store,
        )
      )
        return deny();
      if (
        a === "create_support" &&
        (p.original_store_id !== u.store ||
          !u.stores.includes(p.support_store_id))
      )
        return deny();
      if (
        p.schedule_id &&
        !d.work_schedules.some(
          (x) => x.id === p.schedule_id && x.employee_id === p.employee_id,
        )
      )
        return deny();
      delete p.id;
      if (a === "create_salary" && p.confirm_immediately && !allowed(u, "salary.approve")) return deny();
    } else {
      b.actor_id = b.reviewer_id = u.emp;
      p.actor_id =
        p.paid_by =
        p.submitted_by =
        p.created_by =
        p.closed_by =
          u.emp;
      p.store_id = u.store;
      if (a === "create_journal" && p.post_immediately && !allowed(u, "finance.approve")) return deny();
      if (
        a === "transition_journal" &&
        !d.journal_entries.some(
          (x) =>
            x.id === p.id &&
            x.created_by !== u.emp,
        )
      )
        return deny("不可覆核本人或其他門市傳票");
      if (
        a === "transition_expense" &&
        !d.expense_records.some(
          (x) =>
            x.id === p.id &&
            x.submitted_by !== u.emp,
        )
      )
        return deny();
      if (
        a === "review_closing" &&
        !d.store_daily_closings.some(
          (x) => x.id === b.id && x.closed_by !== u.emp,
        )
      )
        return deny();
      if (
        a === "pay_ap" &&
        !d.accounts_payable.some((x) => x.id === p.payable_id)
      )
        return deny();
      if (
        a === "pay_payroll" &&
        !d.salary_records.some((x) => x.id === p.salary_record_id)
      )
        return deny();
      if (
        a === "create_sales_payment" &&
        !d.sales_orders.some((x) => x.id === p.order_id)
      )
        return deny();
      if (
        a === "create_ap" &&
        (p.purchase_order_id
          ? !d.purchase_orders.some(
              (x) =>
                x.id === p.purchase_order_id && x.supplier_id === p.supplier_id,
            )
          : u.store !== "STORE-HQ-000")
      )
        return deny();
    }
    return run(b);
  });
}
