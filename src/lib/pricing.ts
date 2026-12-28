import type {Product,Promotion} from "@/types/erp";
import {roundMoney} from "./formatters";

export function validDate(s:string){
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
}
export function hoursLeft(expiry:string|null,time:string){
  if(!expiry)return Infinity;
  return Math.ceil((Date.parse(expiry+"T00:00:00Z")+86400000-Date.parse(time.replace(" ","T")+"Z"))/3600000);
}
export function tierFor(hours:number,p:Product){
  if(hours<=0)return "EXPIRED";
  if(!p.is_active)return "NORMAL";
  return hours<=8?"XSG_60":hours<=24?"XSG_80":"NORMAL";
}
export function activeAt(p:Promotion,time:string){
  const day=time.slice(0,10);
  return p.is_active && p.start_date.slice(0,10)<=day && day<=p.end_date.slice(0,10)
    && (p.id!=="PROMO-WKND-PTS3" || [0,6].includes(new Date(day).getUTCDay()));
}
export function xsgFor(batch:string,tier:string,promos:Promotion[]){
  if(!tier.startsWith("XSG_"))return null;
  return promos.find(p=>p.is_active && p.id==="PROMO-XSG-"+tier.slice(-2)
    && p.target_condition?.split("BATCHES:")[1]?.split(",").includes(batch))??null;
}
export function bestPrice(product:Product,qty:number,promos:Promotion[],xsg:Promotion|null){
  const price=product.selling_price;
  let best:{id:string;name:string;disc:number}|null=null;
  for(const p of xsg?[xsg,...promos]:promos){
    const cond=p.target_condition??"";
    if(p!==xsg && !cond.split(";").includes("PRODUCT:"+product.id))continue;
    let disc=0;
    if(p.promo_type==="BOGO")disc=Math.floor(qty/2)*price;
    else if(p.promo_type==="DISCOUNT_RATE"){
      disc=/RULE:SECOND_ITEM_(50_OFF|RATE)$/.test(cond)? Math.floor(qty/2)*price*(1-p.discount_value)
        :qty*(price-roundMoney(price*p.discount_value));
    }
    disc=roundMoney(disc);
    if(disc>0 && (!best||disc>best.disc))best={id:p.id,name:p.name,disc};
  }
  return best;
}
