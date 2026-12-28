"use client";
import Image from "next/image";
import {useState,useEffect,useRef} from "react";
import {useUser} from "./Session";
import {useErpData} from "@/hooks/useErpData";
import {activeAt,bestPrice,hoursLeft,tierFor,xsgFor} from "@/lib/pricing";
import {getProductImage,roundMoney,nowTimestamp,getStoreLabel,formatNtd} from "@/lib/formatters";
export function Register(){
 const u=useUser(),{snapshot,refresh,notice}=useErpData(),[q,search]=useState(""),[cart,set]=useState<Record<string,number>>({}),[member,setMember]=useState(""),[method,pay]=useState("CASH"),[cash,take]=useState(""),[msg,say]=useState(""),[busy,wait]=useState(false),[time,clock]=useState(nowTimestamp),lock=useRef(false);
 useEffect(()=>{const t=setInterval(()=>clock(nowTimestamp()),10000);return ()=>clearInterval(t)},[]);
 useEffect(()=>{set({});take("");setMember("");say("")},[u.store]);
 const d=snapshot?.tables;
 if(!d)return <p>{notice?.text||"載入賣場商品…"}</p>;
 const promos=d.promotions.filter(p=>activeAt(p,time));
 const stock=d.inventory.flatMap(i=>{
  const b=d.product_batches.find(x=>x.id===i.batch_id),p=d.products.find(x=>x.id===b?.product_id);
  if(!b||!p?.is_active||i.store_id!==u.store||i.storage_location!=="SALES_FLOOR"||i.quantity<1)return [];
  const tier=tierFor(hoursLeft(b.expiry_date,time),p);
  if(tier==="EXPIRED")return [];
  const n=cart[i.id]||0,deal=bestPrice(p,n||1,promos,xsgFor(b.id,tier,promos));
  return [{i,b,p,n,deal,total:roundMoney(p.selling_price*(n||1)-(deal?.disc||0))}]
 }).sort((a,b)=>(a.b.expiry_date||"9999").localeCompare(b.b.expiry_date||"9999"));
 const lines=stock.filter(r=>r.n>0),total=roundMoney(lines.reduce((n,r)=>n+r.total,0)),discount=roundMoney(lines.reduce((n,r)=>n+(r.deal?.disc||0),0));
 const visible=stock.filter(({p,b})=>[p.name,p.barcode,b.batch_number].some(x=>x.toLowerCase().includes(q.trim().toLowerCase())));
 const invalid=Object.keys(cart).length!==lines.length||lines.some(r=>r.n>r.i.quantity);
 function change(r:typeof stock[number],n:number){const next={...cart};if(n>0)next[r.i.id]=Math.min(n,r.i.quantity);else delete next[r.i.id];set(next);say("");take("")}
 const due=roundMoney(Number(cash)-total);
 async function checkout(){
 if(lock.current||invalid||!lines.length||!u.can("pos.create")||(method==="CASH"&&(!cash||due<0)))return;
 lock.current=true;wait(true);say("");
 try{const res=await fetch("/api/marketing",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"checkout",payload:{member_id:member.trim()||null,payment_method:method,quoted_total:total,items:lines.map(r=>({inventory_id:r.i.id,quantity:r.n,applied_promo_id:r.deal?.id??null}))}})});
 const j=await res.json();if(!res.ok)throw Error(j.error||"無法結帳");
 const o=j.data.order;say("收款完成 · "+o.id+"　實收 "+formatNtd(o.final_amount)+(method==="CASH"?"　找零 "+formatNtd(due):"")+"　獲得 "+o.earned_points+" 點");
 set({});setMember("");take("");search("");pay("CASH")
 }catch(e){say((e as Error).message)}finally{await refresh();lock.current=false;wait(false)}
 }
 return <><div className="tools"><h1 className="mr-auto">櫃台結帳</h1><strong>{getStoreLabel(u.store)}　{u.name}</strong><button className="px-btn" disabled={busy} onClick={()=>void refresh()}>更新庫存</button></div>
 {msg&&<p role="status" className="border-l-4 border-blue-800 bg-blue-50 p-4 font-bold my-3">{msg}</p>}
 <fieldset disabled={busy} className="grid gap-5 mt-4 lg:grid-cols-[3fr_2fr]">
 <section className="panel self-start"><form className="flex gap-2 mb-4" onSubmit={e=>{e.preventDefault();if(!q.trim())return;const exact=visible.filter(r=>r.p.barcode===q.trim());const r=exact[0]||(visible.length===1?visible[0]:null);if(r){change(r,r.n+1);search("")}else say("請確認商品與批號")}}>
 <input autoFocus className="px-input" aria-label="搜尋商品" placeholder="掃描條碼，或輸入品名、批號" value={q} onChange={e=>search(e.target.value)}/><button className="px-btn whitespace-nowrap">加入</button></form>
 <table className="w-full"><thead><tr><th>商品與批號</th><th>有效日期</th><th>可售</th><th>單價</th><th>操作</th></tr></thead><tbody>{visible.map(r=><tr key={r.i.id}><td><div className="flex items-center gap-3"><Image className="object-contain bg-white shrink-0 p-1 w-14 h-14" width={56} height={56} src={getProductImage(r.p.id,r.p.name)} alt={r.p.name}/><div>{r.p.name}<small className="block">{r.b.batch_number} · 每{r.p.unit}計價</small></div></div></td><td>{r.b.expiry_date}</td><td>{r.i.quantity}</td><td>{formatNtd(r.p.selling_price)}</td><td><button className="px-btn" disabled={r.n>=r.i.quantity} onClick={()=>change(r,r.n+1)}>加入</button></td></tr>)}</tbody></table>
 {!visible.length&&<p className="py-6">沒有符合的可售商品。請確認商品已上架且未過期。</p>}</section>
 <section className="panel self-start"><div className="flex justify-between"><h2>本次交易</h2><button className="underline" onClick={()=>{set({});take("");setMember("");say("")}}>清空</button></div>
 {invalid&&<p role="alert">商品已過期或庫存異動，請清空後重新選擇。</p>}
 {lines.map(r=><div className="py-3 border-b" key={r.i.id}><strong>{r.p.name}</strong>
 <div className="flex gap-3 items-center mt-2"><button className="px-btn" onClick={()=>change(r,r.n-1)}>−</button>{r.n}<button className="px-btn" disabled={r.n>=r.i.quantity} onClick={()=>change(r,r.n+1)}>＋</button><strong className="ml-auto">{formatNtd(r.total)}</strong></div>
 {r.deal&&<p className="text-green-800">{r.deal.name}　折抵 {formatNtd(r.deal.disc)}</p>}</div>)}
 <div className="grid gap-3 mt-4"><label>會員編號（選填）<input className="px-input" value={member} onChange={e=>setMember(e.target.value)}/></label>
 <label>付款方式<select className="px-input" value={method} onChange={e=>pay(e.target.value)}><option value="CASH">現金</option><option value="CREDIT_CARD">信用卡</option><option value="PX_PAY">全聯支付</option><option value="E_PAYMENT">電子支付</option></select></label>
 <div>已折抵 {formatNtd(discount)}</div><strong className="text-2xl text-blue-950">應收 {formatNtd(total)}</strong>
 {method==="CASH"&&<><label>顧客支付金額<input className="px-input" type="number" min="0" step=".01" value={cash} onChange={e=>take(e.target.value)}/></label><span>{due<0?"尚差 ":"找零 "}{formatNtd(Math.abs(due))}</span></>}
 <button className="px-btn px-btn-navy" disabled={busy||!u.can("pos.create")||invalid||!lines.length||(method==="CASH"&&(!cash||due<0))} onClick={checkout}>{busy?"處理中…":"確認收款"}</button></div></section></fieldset></>
}
