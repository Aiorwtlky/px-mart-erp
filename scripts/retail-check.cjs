const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),ts=require("typescript"),Module=require("node:module");
const folder=fs.mkdtempSync(path.join(require("os").tmpdir(),"px-check-"));
process.env.ERP_RUNTIME_FILE=path.join(folder,"sample.json");
delete process.env.MYSQL_HOST;process.env.DB_DRIVER="json";
const old=Module._resolveFilename;
Module._resolveFilename=function(name,...args){return old.call(this,name.startsWith("@/")?path.resolve("src",name.slice(2)):name,...args)};
require.extensions[".ts"]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,f);
const p=require("@/services/production.service"),m=require("@/services/marketing.service"),{readDb}=require("@/lib/db"),{todayDate,nowTimestamp}=require("@/lib/formatters"),{hoursLeft,tierFor,activeAt}=require("@/lib/pricing");
(async()=>{
const day=todayDate(),store_id="STORE-TPE-001",employee_id="EMP-003",who={store_id,employee_id};
const product=await p.createProduct({barcode:"4711234567890",name:"原味鮮奶",selling_price:100,unit:"瓶",category:"鮮奶",storage_type:"CHILLED",shelf_life_days:7});
const po=await p.submitPurchase({...who,supplier_id:"SUP-001",items:[{product_id:product.id,ordered_qty:6,unit_cost:50}]});
await p.approvePurchase(po.id);
const receipt={...who,purchase_order_id:po.id,manufacture_date:day,ordered_qty:6,accepted_qty:5,rejected_qty:1,rejection_reason:"破損"};
await assert.rejects(p.createPurchaseAndReceive({...receipt,expiry_date:"2020-01-01"}));
const tomorrow=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
const {receiving}=await p.createPurchaseAndReceive({...receipt,expiry_date:tomorrow});
const db=await readDb();assert.equal(db.accounts_payable.find(a=>a.purchase_order_id===po.id).invoice_amount,250);
const batch_id=receiving.batch_id,stock=db.inventory.find(i=>i.batch_id===batch_id);
await p.replenishToSalesFloor({...who,warehouse_inventory_id:stock.id,replenishment_qty:5});
const change={...who,id:batch_id,previous:tomorrow,expiry_date:day,reason:"核對包裝日期"};
const changed=await p.correctExpiry(change,true);
assert.match(tierFor(hoursLeft(changed.expiry_date,nowTimestamp()),{...product,storage_type:"AMBIENT",shelf_life_days:30}),/^XSG_/);
await assert.rejects(p.correctExpiry({...change,previous:day,expiry_date:tomorrow},true));
const floor=(await readDb()).inventory.find(i=>i.batch_id===batch_id&&i.storage_location==="SALES_FLOOR");
assert.equal(tierFor(hoursLeft(day,day+" 15:59:00"),product),"XSG_80");
assert.equal(tierFor(hoursLeft(day,day+" 16:00:00"),product),"XSG_60");
const rate=tierFor(hoursLeft(day,nowTimestamp()),product)==="XSG_60"?.6:.8;
const xsg=await m.applyXsgNearExpiryTags({...who,batch_ids:[batch_id],discount_rate:rate});
const buy=id=>m.checkoutSalesOrder({...who,member_id:null,channel:"POS_STORE",payment_method:"CASH",items:[{inventory_id:floor.id,quantity:1,applied_promo_id:id}]});
assert.equal((await buy(xsg.id)).order.final_amount,rate*100);
const {storePhotos,pxProduct}=require("@/lib/pxCatalog");
for(const item of storePhotos){
  assert.ok(fs.existsSync(path.join("public",item.image)));
  assert.equal(pxProduct(item.id,item.name)?.image,item.image);
}
const second=await m.createPromotion({name:"週末鮮奶優惠",promo_type:"DISCOUNT_RATE",discount_value:.75,target_condition:"PRODUCT:"+product.id+";RULE:SECOND_ITEM_RATE",start_date:day,end_date:day});
const pricing=require("@/lib/pricing");
assert.equal(pricing.bestPrice(product,1,[second],null),null);
assert.equal(pricing.bestPrice(product,3,[second],null).disc,25);
assert.equal(pricing.bestPrice(product,4,[second],null).disc,50);
const promo=await m.createPromotion({name:"鮮奶五折",promo_type:"DISCOUNT_RATE",discount_value:.5,target_condition:"PRODUCT:"+product.id+";RULE:RATE",start_date:day,end_date:day});
assert.equal(activeAt(promo,"2000-01-01"),false);
await assert.rejects(buy(xsg.id));
const sale=(await buy(promo.id)).order;assert.equal(sale.final_amount,50);
const final=await readDb();assert.equal(final.inventory.find(i=>i.id===floor.id).quantity,3);
assert.equal(final.sales_payments.find(r=>r.order_id===sale.id).amount,50);
console.log("OK: receiving, AP, replenishment, expiry, XSG, best price, sales, payment, stock");
})().catch(e=>{console.error(e);process.exitCode=1})
