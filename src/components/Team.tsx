"use client";
import {useEffect,useState} from "react";
import {auth,useUser} from "./Session";
import {getStoreLabel} from "@/lib/formatters";
type Staff={id:string;name:string;department:string;hasAccount:boolean;accounts:{login:string;title:string;enabled:boolean}[]};
export function Team(){
 const u=useUser(),[rows,set]=useState<Staff[]>([]),[sel,pick]=useState(""),[role,choose]=useState(""),[msg,say]=useState(""),[busy,wait]=useState(false);
 async function refresh(){set((await auth("team")).staff)}
 useEffect(()=>{refresh().catch(e=>say(e.message))},[u.store])
 async function submit(action:string,p:object,form?:HTMLFormElement){
  wait(true);say("");
  try{const result=await auth(action,p);say(result.message);if(form){form.reset();pick("");choose("")}await refresh()}catch(e){say((e as Error).message)}finally{wait(false)}
 }
 return <><div className="tools"><h1>員工建檔與帳號</h1><span>{getStoreLabel(u.store)}</span></div>
 <p role="status" className="font-bold text-blue-900 my-3">{msg}</p>
 <div className="grid gap-5 lg:grid-cols-[minmax(290px,2fr)_3fr]">
 {u.can("hr.create")&&<form className="panel grid gap-3 self-start" onSubmit={e=>{e.preventDefault();const f=e.currentTarget;void submit("enroll",Object.fromEntries(new FormData(f)),f)}}>
 <label>員工<select className="px-input" name="emp" value={sel} onChange={e=>{pick(e.target.value);choose(e.target.value?"cashier":"")}}><option value="">新進員工</option>{rows.filter(x=>!x.hasAccount).map(x=><option key={x.id} value={x.id}>{x.name} · {x.id}</option>)}</select></label>
 {!sel&&<><div className="grid grid-cols-2 gap-3"><label>姓名<input className="px-input" name="name" maxLength={50} required/></label>
 <label>雇用類型<select className="px-input" name="employee_type"><option value="FULL_TIME">正職</option><option value="PART_TIME">計時</option></select></label></div>
 <label>部門<input className="px-input" name="department" required maxLength={50} placeholder="例如收銀課"/></label>
 <label>電話<input type="tel" className="px-input" name="phone" maxLength={30}/></label>
 <label>技能<input className="px-input" name="skills" placeholder="例如生鮮驗收、冷藏補貨" maxLength={200}/></label></>}
 <label>登入權限<select name="role" className="px-input" value={role} onChange={e=>choose(e.target.value)}>
 {!sel&&<option value="">只建立員工資料</option>}<option value="cashier">收銀人員 · 結帳收款</option><option value="stocker">理貨人員 · 補貨與盤點</option><option value="staff">門市員工 · 庫存與驗收</option></select></label>
 {role&&<><label>員工帳號<input autoComplete="off" className="px-input" name="login" required pattern="[A-Za-z][A-Za-z0-9._]{2,29}" placeholder="英文字母開頭，例如 cs02"/></label>
 <label>初始密碼<input className="px-input" type="password" name="password" required minLength={10} maxLength={128} autoComplete="new-password" placeholder="至少 10 個字元"/></label></>}
 <button className="px-btn px-btn-navy" disabled={busy}>{sel?"開通帳號":role?"建檔並開通帳號":"新增員工"}</button></form>}
 <section className="panel self-start overflow-x-auto"><h2>本店人員　{rows.length} 人</h2>
 <table className="w-full mt-4"><thead><tr>{["員工","部門","登入權限","帳號狀態"].map(t=><th key={t}>{t}</th>)}</tr></thead>
 <tbody>{rows.map(x=><tr key={x.id}><td>{x.name}<small className="block">{x.id}</small></td><td>{x.department}</td><td>{x.accounts.map(a=><div key={a.login}>{a.title} · {a.login}</div>)}{!x.accounts.length&&(x.hasAccount?"由管理員管理":"未開通")}</td>
 <td>{x.accounts.map(a=><div key={a.login}>{a.enabled?"使用中":"已停用"} {u.can("hr.edit")&&<button type="button" disabled={busy} className="underline text-blue-900" onClick={()=>{if(confirm("確定"+(a.enabled?"停用":"啟用")+" "+a.login+"？"))void submit("staff_status",{login:a.login,enabled:!a.enabled})}}>{a.enabled?"停用":"啟用"}</button>}</div>)}</td></tr>)}</tbody></table></section>
 </div></>
}
