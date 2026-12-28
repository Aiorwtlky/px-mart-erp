// Provision only missing classroom identities. Never run a business-data seed.
import fs from "node:fs";
import mysql from "mysql2/promise";
import { randomBytes, scryptSync } from "node:crypto";
import { roles, defaults, expand } from "../src/lib/policy.ts";
const e=process.env;
if(e.ERP_AUTH_REALM!=="classroom" || e.DB_DRIVER!=="mysql" ||
   !e.MYSQL_HOST || !e.MYSQL_USER || !e.MYSQL_PASSWORD || !e.MYSQL_DATABASE ||
   !e.DB_PUBLIC || !e.MYSQL_SERVER_PUBLIC_KEY) throw Error("Missing classroom connection");
const key=Buffer.from(e.DB_PUBLIC,"base64").toString();
fs.writeFileSync(e.MYSQL_SERVER_PUBLIC_KEY,key);
const c=await mysql.createConnection({
  host:e.MYSQL_HOST,user:e.MYSQL_USER,password:e.MYSQL_PASSWORD,
  database:e.MYSQL_DATABASE,port:Number(e.MYSQL_PORT||3306),serverPublicKey:key,charset:"utf8mb4"
});
try {
  await c.beginTransaction();
  const [sections]=await c.query("SELECT section FROM auth_state FOR UPDATE");
  if(!sections.some(r=>r.section==="users")) throw Error("Existing ERP database required");
  if(!sections.some(r=>r.section==="classroom")){
    const store="STORE-TPE-001";
    const day=new Date(Date.now()+28800000).toISOString().slice(0,10);
    for(const [id,name,dept] of [["EMP-CS01","林小安","收銀課"],["EMP-WH01","許志宏","理貨組"],["EMP-SM01","陳美文","門市管理"]]){
      const [old]=await c.execute("SELECT name,store_id FROM employees WHERE id=?",[id]);
      if(old.length){
        if(old[0].name!==name||old[0].store_id!==store)throw Error("Employee ID conflict");
        continue;
      }
      await c.execute("INSERT INTO employees (id,store_id,name,department,employee_type,employment_status,phone,hire_date,skills) VALUES (?,?,?,?,'FULL_TIME','ACTIVE','',?,?)",[id,store,name,dept,day,dept]);
    }
    const [employees]=await c.query("SELECT id FROM employees WHERE employment_status='ACTIVE'");
    const users=Object.entries({
      gm01:["manager","GM01"],st01:["staff","ST01"],hr01:["hr","002"],
      pd01:["production","003"],pd02:["production_review","006"],mk01:["marketing","001"],
      fa01:["finance","005"],ad01:["admin","004"],cs01:["cashier","CS01"],
      wh01:["stocker","WH01"],sm01:["supervisor","SM01"]
    }).map(([login,[role,code]])=>{
      const emp="EMP-"+code;
      if(!employees.some(x=>x.id===emp))throw Error("Missing active employee "+emp);
      const salt=randomBytes(16).toString("hex");
      const scope=["manager","hr","marketing","finance","admin"].includes(role)?["*"]:[store];
      return {login,role,emp,scope,enabled:true,hash:salt+":"+scryptSync(randomBytes(32),salt,64).toString("hex")};
    });
    const state={users,roles:Object.entries(roles).map(([id,name])=>({id,name,permissions:expand(defaults[id])})),logs:[],sessions:{},attempts:{}};
    await c.execute("INSERT INTO auth_state(section,content) VALUES ('classroom',?)",[JSON.stringify(state)]);
  }
  await c.commit();
  console.log("Classroom accounts ready on shared MySQL");
} catch (error) {
  await c.rollback();
  throw Error("Classroom setup failed: "+(error.code||"check employee mapping"));
} finally {await c.end()}
