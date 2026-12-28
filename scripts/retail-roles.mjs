// Run after the base schema and initial admin exist. No existing permissions are reset.
import mysql from "mysql2/promise";
import fs from "node:fs";
import {randomBytes,scryptSync} from "node:crypto";
import {roles,defaults,expand} from "../src/lib/policy.ts";
const e=process.env;
if(!e.MYSQL_HOST||!e.MYSQL_DATABASE)throw Error("MySQL required");
const c=await mysql.createConnection({host:e.MYSQL_HOST,user:e.MYSQL_USER,password:e.MYSQL_PASSWORD,database:e.MYSQL_DATABASE,port:Number(e.MYSQL_PORT||3306),serverPublicKey:e.MYSQL_SERVER_PUBLIC_KEY?fs.readFileSync(e.MYSQL_SERVER_PUBLIC_KEY,"utf8"):undefined});
try{
 await c.beginTransaction();
 const [rows]=await c.query("SELECT section,content FROM auth_state WHERE section IN ('users','roles') FOR UPDATE");
 const {users,roles:groups}=Object.fromEntries(rows.map(r=>[r.section,typeof r.content==="string"?JSON.parse(r.content):r.content]));
 for(const [role,login,emp,name,department,store,cred] of [
 ["manager","gm01","EMP-GM01","陳建宏","總經理室","STORE-HQ-000",e.GM_HASH],
 ["staff","st01","EMP-ST01","林佳穎","收貨組","STORE-TPE-001",e.STAFF_HASH]]){
   if(groups.some(r=>r.id===role))continue;
   groups.push({id:role,name:roles[role],permissions:expand(defaults[role])});
   if(users.some(u=>u.login===login||u.emp===emp))throw Error("Role login already in use");
   await c.execute("INSERT INTO employees (id,store_id,name,employee_type,department,phone,hire_date,employment_status,skills) VALUES (?,?,?,'FULL_TIME',?,'',?,'ACTIVE',?)",[emp,store,name,department,new Date(Date.now()+28800000).toISOString().slice(0,10),role==="staff"?"到貨驗收":null]);
   const salt=randomBytes(16).toString("hex");
   users.push({role,login,emp,enabled:true,scope:role==="manager"?["*"]:[],hash:cred||salt+":"+scryptSync(randomBytes(30),salt,64).toString("hex")});
 }
 for(const [k,v] of Object.entries({users,roles:groups}))await c.execute("UPDATE auth_state SET content=? WHERE section=?",[JSON.stringify(v),k]);
 await c.commit();console.log("Retail roles ready");
}finally{await c.end()}
