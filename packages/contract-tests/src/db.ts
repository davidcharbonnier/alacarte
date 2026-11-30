import pg from 'pg';
import { env } from './env';

let pool: pg.Pool | undefined;

/** Direct DB access for fixtures the API cannot create (users need Google sign-in). */
export function db() {
  pool ??= new pg.Pool({ connectionString: env.databaseUrl, max: 4 });
  return pool;
}

export async function closeDb() {
  await pool?.end();
  pool = undefined;
}
