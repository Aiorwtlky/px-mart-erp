import assert from "node:assert/strict";
import fs from "node:fs";
const origin = "http://127.0.0.1:3029";
const users = Object.fromEntries(
  fs
    .readFileSync(process.argv[2], "utf8")
    .trim()
    .split(/\r?\n/)
    .map((x) => x.split("\t")),
);
const cookies = {};
async function request(who, path, b, status = 200) {
  const res = await fetch(origin + "/api/" + path, {
    method: b ? "POST" : "GET",
    headers: {
      origin,
      cookie: cookies[who] || "",
      "Content-Type": "application/json",
    },
    body: b ? JSON.stringify(b) : undefined,
  });
  const text = await res.text();
  assert.equal(
    res.status,
    status,
    [who, path, b?.action, text.slice(0, 120)].join(" "),
  );
  if (b?.action === "login" && res.ok)
    cookies[who] = res.headers.get("set-cookie").split(";")[0];
  console.log(who, path, b?.action, status);
  return JSON.parse(text);
}
const login = (who, password = users[who], status = 200) =>
  request(who, "auth", { action: "login", login: who, password }, status);
const data = async (who) => (await request(who, "erp")).tables;
const prod = async (who, action, payload, status) =>
  (await request(who, "production", { action, payload }, status)).data;
await request("anon", "erp", null, 401);
await login("production", "bad-password", 401);
for (const name of Object.keys(users)) await login(name);
const d = await data("production");
assert(!d.salary_records.length && !d.journal_entries.length);
assert.equal((await request("admin","auth",{action:"list"})).roles.length,5);
await request("admin","auth",{action:"user",login:"branch_test",emp:"EMP-005",role:"production",scope:[],enabled:true,password:users.production});
await login("branch_test",users.production);
assert((await data("branch_test")).inventory.every(x=>x.store_id==="STORE-TPE-002"));
await prod("marketing", "submit_purchase", {}, 403);
const po = await prod("production", "save_purchase", {
  supplier_id: d.suppliers[0].id,
  items: d.products
    .slice(0, 2)
    .map((x) => ({ product_id: x.id, ordered_qty: 10, unit_cost: 25 })),
});
const id = (await data("production")).purchase_orders[0].id;
await prod("production", "send_purchase", { id });
await prod("branch_test","approve_purchase",{id},403);
await prod("production", "approve_purchase", { id }, 403);
await prod("production_review", "approve_purchase", { id });
await prod("production_review", "approve_purchase", { id }, 400);
const items = (await data("production")).purchase_order_items.filter(
  (x) => x.purchase_order_id === id,
);
const receive = (i, n, r, status = 200) =>
  prod(
    "production",
    "purchase_receive",
    {
      purchase_order_id: id,
      item_id: items[i].id,
      expiry_date: "2030-01-01",
      ordered_qty: n,
      accepted_qty: n - r,
      rejected_qty: r,
      rejection_reason: "破損",
    },
    status,
  );
const receipt = await receive(0, 6, 1);
await receive(0, 5, 0, 400);
await receive(0, 4, 0);
await receive(1, 10, 0);
await receive(1, 1, 0, 400);
assert.equal((await data("production")).purchase_orders[0].order_status, "RECEIVED");
const batch = receipt.receiving.batch_id;
const stock = async (location) =>
  (await data("production")).inventory.find(
    (x) => x.batch_id === batch && x.storage_location === location,
  );
const wh = await stock("WAREHOUSE");
assert.equal(wh.quantity, 5);
const move = (n, status) =>
  prod(
    "production",
    "replenish",
    { warehouse_inventory_id: wh.id, replenishment_qty: n },
    status,
  );
await move(6, 400);
await move(3);
assert.equal((await stock("WAREHOUSE")).quantity, 2);
const count = await prod("production", "stock_count", {
  inventory_id: wh.id,
  actual_qty: 1,
  difference_reason: "現場破損",
  submit_only: false,
});
assert.equal(count.count_status, "PENDING_APPROVAL");
await prod("production_review", "approve_count", { id: count.id });
assert.equal((await stock("WAREHOUSE")).quantity, 1);
const floor = await stock("SALES_FLOOR");
await request("marketing", "marketing", {
  action: "checkout",
  payload: {
    channel: "POS_STORE",
    payment_method: "CASH",
    items: [{ inventory_id: floor.id, quantity: 1, applied_promo_id: null }],
  },
});
assert.equal((await stock("SALES_FLOOR")).quantity, 2);
assert.equal(
  (await data("finance")).accounts_payable
    .filter((x) => x.purchase_order_id === id)
    .reduce((n, x) => n + x.invoice_amount, 0),
  475,
);
const ap = (await data("finance")).accounts_payable.find(
  (x) => x.purchase_order_id === id,
);
const pay = (status) =>
  request(
    "finance",
    "finance",
    {
      action: "pay_ap",
      payload: {
        payable_id: ap.id,
        paid_amount: ap.invoice_amount,
        payment_method: "BANK_TRANSFER",
        payment_date: new Date().toISOString().slice(0, 10),
      },
    },
    status,
  );
await pay(200);
await pay(400);
const finance = await data("finance");
const day = new Date(Date.now() + 28800000).toISOString().slice(0, 10);
const cash = finance.sales_payments.filter(x=>x.paid_at.startsWith(day)&&x.payment_method==="CASH"&&x.payment_status==="SUCCESS").reduce((n,x)=>n+(x.transaction_type==="REFUND"?-x.amount:x.amount),0);
if (!finance.store_daily_closings.some((x) => x.business_date === day)) {
  const close = (status) =>
    request(
      "finance",
      "finance",
      {
        action: "create_closing",
        payload: {
          business_date: day,
          opening_cash_amount: 0,
          system_cash_amount: cash,
          counted_cash_amount: cash,
          system_card_amount: 0,
          actual_card_amount: 0,
          system_e_payment_amount: 0,
          actual_e_payment_amount: 0,
        },
      },
      status,
    );
  await close(200);

  assert.equal(
    (await data("finance")).journal_entries.length,
    finance.journal_entries.length + (cash > 0 ? 1 : 0),
  );
}
const sal=(await request("hr","hr",{action:"create_salary",payload:{employee_id:"EMP-003",salary_year:2031,salary_month:1,base_salary:35000,hourly_rate:200,total_work_hours:120,overtime_hours:0,overtime_pay:0,attendance_bonus:0,other_allowance:0,total_deduction:0,confirm_immediately:true}})).data
assert.equal(sal.payment_status,"CONFIRMED")
const payroll=status=>request("finance","finance",{action:"pay_payroll",payload:{salary_record_id:sal.id,payment_method:"BANK_TRANSFER"}},status)
await payroll(200);await payroll(400)
assert.equal((await data("hr")).salary_records.find(x=>x.id===sal.id).payment_status,"PAID")
const acct = {
  action: "user",
  login: "test" + Date.now(),
  emp: "EMP-003",
  role: "production",
  scope: [],
  enabled: true,
  password: users.production,
};
await request("admin", "auth", acct);
await login(acct.login, acct.password);
const p = await prod("production", "submit_purchase", {
  supplier_id: d.suppliers[0].id,
  product_id: d.products[0].id,
  ordered_qty: 2,
  unit_cost: 2,
});
await prod(acct.login, "approve_purchase", { id: p.id }, 403);
await request("admin", "auth", { ...acct, update: true, enabled: false });
await request(acct.login, "erp", null, 401);
await login(acct.login, acct.password, 401);
const roleList=await request("admin","auth",{action:"list"})
const r=roleList.roles.find(x=>x.id==="marketing")
await request("admin","auth",{action:"role",id:r.id,name:r.name,permissions:["promo.read"]})
await request("marketing","erp",null,401)
await login("marketing")
assert.equal((await data("marketing")).sales_orders.length,0)
await request("admin","auth",{action:"role",...r})
await login("marketing")
await request("marketing", "auth", { action: "logout" });
await request("marketing", "erp", null, 401);
console.log("PASS");
