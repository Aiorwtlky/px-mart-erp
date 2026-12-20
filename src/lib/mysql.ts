import fs from "fs";
import path from "path";
import mysql, { type Pool } from "mysql2/promise";
import type { ErpDatabase } from "@/lib/db";
import type { ErpTableName } from "@/types/erp";

const CATALOG_PATH = path.join(
  process.cwd(),
  ".agents",
  "skills",
  "px-mart-erp-copilot",
  "references",
  "schema-catalog.json"
);

let pool: Pool | null = null;
let cachedOrder: ErpTableName[] | null = null;
let cachedBooleans: Map<string, Set<string>> | null = null;
let cachedDateTypes: Map<string, Map<string, string>> | null = null;

function loadCatalogMeta() {
  if (cachedOrder && cachedBooleans && cachedDateTypes) {
    return { order: cachedOrder, booleans: cachedBooleans, dateTypes: cachedDateTypes };
  }
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf-8")) as {
    ddl_creation_order: ErpTableName[];
    modules: Record<
      string,
      { tables: Record<string, { columns: Array<{ name: string; sql_type: string }> }> }
    >;
  };
  cachedOrder = catalog.ddl_creation_order;
  cachedBooleans = new Map();
  cachedDateTypes = new Map();
  for (const mod of Object.values(catalog.modules)) {
    for (const [tname, tdata] of Object.entries(mod.tables)) {
      const boolSet = new Set<string>();
      const dtMap = new Map<string, string>();
      for (const col of tdata.columns) {
        if (col.sql_type === "BOOLEAN") boolSet.add(col.name);
        if (col.sql_type === "DATE" || col.sql_type === "TIMESTAMP" || col.sql_type === "TIME") {
          dtMap.set(col.name, col.sql_type);
        }
      }
      cachedBooleans.set(tname, boolSet);
      cachedDateTypes.set(tname, dtMap);
    }
  }
  return { order: cachedOrder, booleans: cachedBooleans, dateTypes: cachedDateTypes };
}

export function isMysqlEnabled(): boolean {
  return process.env.DB_DRIVER === "mysql" || Boolean(process.env.MYSQL_HOST);
}

export function getPool(): Pool {
  if (!pool) {
    pool = mysql.createPool({
      serverPublicKey: process.env.MYSQL_SERVER_PUBLIC_KEY
        ? fs.readFileSync(process.env.MYSQL_SERVER_PUBLIC_KEY, "utf8")
        : undefined,
      host: process.env.MYSQL_HOST || "127.0.0.1",
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER || "pxmart",
      password: process.env.MYSQL_PASSWORD || "pxmart_password",
      database: process.env.MYSQL_DATABASE || "px_mart_erp",
      charset: "utf8mb4",
      decimalNumbers: true,
      dateStrings: true,
      waitForConnections: true,
      connectionLimit: 10,
    });
  }
  return pool;
}

export async function readAllFromMysql(): Promise<ErpDatabase> {
  const { order, booleans } = loadCatalogMeta();
  const dbPool = getPool();
  const result = {} as Record<string, unknown[]>;

  for (const tname of order) {
    const [rows] = await dbPool.query(`SELECT * FROM \`${tname}\``);
    const boolSet = booleans.get(tname) ?? new Set<string>();
    const list = (rows as Record<string, unknown>[]).map((row) => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        out[k] = boolSet.has(k) ? Boolean(v) : v;
      }
      return out;
    });
    result[tname] = list;
  }

  return result as unknown as ErpDatabase;
}

export async function writeAllToMysql(data: ErpDatabase): Promise<void> {
  const { order } = loadCatalogMeta();
  const dbPool = getPool();
  const conn = await dbPool.getConnection();

  try {
    await conn.beginTransaction();
    await conn.query("SET FOREIGN_KEY_CHECKS = 0;");

    for (const tname of [...order].reverse()) {
      await conn.query(`DELETE FROM \`${tname}\``);
    }

    for (const tname of order) {
      const rows = (data[tname] ?? []) as unknown as Record<string, unknown>[];
      if (rows.length === 0) continue;
      const cols = Object.keys(rows[0]);
      const colList = cols.map((c) => `\`${c}\``).join(", ");
      const placeholders = cols.map(() => "?").join(", ");
      const sql = `INSERT INTO \`${tname}\` (${colList}) VALUES (${placeholders})`;
      for (const row of rows) {
        const params = cols.map((c) => (row[c] === undefined ? null : row[c])) as Array<
          string | number | boolean | null
        >;
        await conn.execute(sql, params);
      }
    }

    await conn.query("SET FOREIGN_KEY_CHECKS = 1;");
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
