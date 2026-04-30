// Bootstrap the SQLite schema. Idempotent.

import { applyMigrations } from "../packages/shared/src/db/migrate.js";
import { closeDb, getRaw } from "../packages/shared/src/db/index.js";

applyMigrations();
const row = getRaw().prepare(`SELECT COUNT(*) AS n FROM companies`).get() as { n: number };
console.log(`schema applied. companies: ${row.n}`);
closeDb();
