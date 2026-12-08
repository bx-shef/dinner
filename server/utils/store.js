import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { mkdir } from "node:fs/promises";
import { initial, apply } from "../../shared/menu";
let pending;
async function connect() {
  const dir = process.env.MENU_DATA_DIR || ".data/family";
  await mkdir(dir, { recursive: true });
  const db = drizzle(new PGlite(dir));
  await db.execute(
    sql`create table if not exists household (id integer primary key, rev integer not null, data jsonb not null)`,
  );
  await db.execute(
    sql`insert into household values(1,0,${JSON.stringify(initial())}::jsonb) on conflict do nothing`,
  );
  return db;
}
export async function household(action, revision) {
  const db = await (pending ??= connect());
  return db.transaction(async (tx) => {
    const {
      rows: [row],
    } = await tx.execute(
      sql`select rev,data from household where id=1 for update`,
    );
    if (!action) return row;
    if (row.rev !== revision)
      throw createError({ statusCode: 409, statusMessage: "Menu changed" });
    try {
      apply(row.data, action);
    } catch (e) {
      throw createError({ statusCode: 400, data: { message: e.message } });
    }
    await tx.execute(
      sql`update household set rev=rev+1,data=${JSON.stringify(row.data)}::jsonb where id=1`,
    );
    return { rev: row.rev + 1, data: row.data };
  });
}
