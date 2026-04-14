import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

declare global {
  var __dbPool: Pool | undefined;
}

const pool = globalThis.__dbPool ?? (globalThis.__dbPool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/postgres',
}));

export const db = drizzle(pool, { schema });
