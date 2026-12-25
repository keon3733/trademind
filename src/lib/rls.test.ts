import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Runs the real migration on a real Postgres engine (PGlite) and exercises the
 * row-level-security policies as different users. Supabase's `auth` schema is shimmed:
 * auth.uid() reads the same setting PostgREST sets from the JWT.
 */

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const C = '33333333-3333-3333-3333-333333333333'; // a coach

let db: PGlite;

async function as<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid ?? '']);
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
  }
}

const ok = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const fails = async (sql: string, params: unknown[] = []) => {
  try {
    await db.query(sql, params);
  } catch (e) {
    return String((e as Error).message);
  }
  return null;
};

const tradeSql = `insert into trades (user_id, account_id, instrument, direction, open_time, close_time, entry, exit, size, gross_pnl, net_pnl, source, dedupe_key)
  values ($1, $2, 'EURUSD', 'buy', '2025-04-01T08:00:00Z', '2025-04-01T09:00:00Z', 1.1, 1.101, 1, 10, 10, 'manual', $3) returning id`;

let accA: string;
let accB: string;
let tradeA: string;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
  `);
  await db.exec(readFileSync(join(__dirname, '../../supabase/migrations/0001_init.sql'), 'utf8'));
  await db.exec(readFileSync(join(__dirname, '../../supabase/migrations/0002_notebook.sql'), 'utf8'));
  await db.exec(readFileSync(join(__dirname, '../../supabase/migrations/0003_harden_trigger_functions.sql'), 'utf8'));
  await db.exec(`insert into auth.users (id, email) values ('${A}','a@x.com'),('${B}','b@x.com'),('${C}','c@x.com')`);

  accA = (await as(A, () => ok(`insert into accounts (user_id, name) values ($1,'Main') returning id`, [A])))[0].id;
  accB = (await as(B, () => ok(`insert into accounts (user_id, name) values ($1,'Main') returning id`, [B])))[0].id;
  tradeA = (await as(A, () => ok(tradeSql, [A, accA, 'k1'])))[0].id;
});

describe('row-level security', () => {
  it('creates a profile on sign-up', async () => {
    const rows = await as(A, () => ok('select id from profiles'));
    expect(rows.map((r) => r.id)).toEqual([A]);
  });

  it('lets users read only their own trades', async () => {
    expect(await as(A, () => ok('select id from trades'))).toHaveLength(1);
    expect(await as(B, () => ok('select id from trades'))).toHaveLength(0);
  });

  it('blocks anonymous access entirely', async () => {
    const err = await as(null, () => fails('select * from trades'));
    expect(err).toMatch(/permission denied/i);
  });

  it('blocks inserting rows on behalf of another user', async () => {
    const err = await as(B, () => fails(tradeSql, [A, accA, 'evil']));
    expect(err).toMatch(/row-level security/i);
  });

  it('blocks attaching your trade to someone else\'s account', async () => {
    const err = await as(B, () => fails(tradeSql, [B, accA, 'evil2']));
    expect(err).toMatch(/foreign key|violates/i);
  });

  it('blocks cross-user update and delete (silently affects zero rows)', async () => {
    await as(B, async () => {
      expect((await db.query(`update trades set notes='hacked' where id=$1`, [tradeA])).affectedRows).toBe(0);
      expect((await db.query(`delete from trades where id=$1`, [tradeA])).affectedRows).toBe(0);
    });
    expect(await ok('select notes from trades where id=$1', [tradeA])).toEqual([{ notes: null }]);
  });

  it('blocks reassigning a row to another user', async () => {
    const err = await as(A, () => fails(`update trades set user_id=$1 where id=$2`, [B, tradeA]));
    expect(err).toMatch(/row-level security/i);
  });

  it('rejects duplicate imports at the database level', async () => {
    const err = await as(A, () => fails(tradeSql, [A, accA, 'k1']));
    expect(err).toMatch(/duplicate key|unique/i);
    // ...but a different user may hold the same key
    await as(B, () => ok(tradeSql, [B, accB, 'k1']));
  });

  it('only imported rows can be marked verified', async () => {
    const err = await as(A, () =>
      fails(`update trades set verified = true where id = $1`, [tradeA]),
    );
    expect(err).toMatch(/check constraint/i);
  });

  it('isolates raw imports, alerts feedback and reviews', async () => {
    await as(A, async () => {
      await db.query(`insert into alert_feedback (user_id, alert_id, status) values ($1,'overtrading:2025-04-01','dismissed')`, [A]);
      await db.query(`insert into session_reviews (user_id, day, review) values ($1,'2025-04-01','{}')`, [A]);
    });
    for (const t of ['alert_feedback', 'session_reviews']) {
      expect(await as(B, () => ok(`select * from ${t}`))).toHaveLength(0);
    }
  });
});

describe('risk-setting audit trail', () => {
  it('records every change to the plan and forbids forging history', async () => {
    await as(A, async () => {
      await db.query(`insert into trading_plans (user_id, plan) values ($1, '{"maxDailyLoss":300}')`, [A]);
      await db.query(`update trading_plans set plan='{"maxDailyLoss":500}' where user_id=$1`, [A]);
    });
    const log = await as(A, () => ok('select before, after from plan_changes order by id'));
    expect(log).toHaveLength(2);
    expect(log[1].before.maxDailyLoss).toBe(300);
    expect(log[1].after.maxDailyLoss).toBe(500);

    const err = await as(A, () => fails(`insert into plan_changes (user_id, after) values ($1,'{}')`, [A]));
    expect(err).toMatch(/permission denied/i);
    expect(await as(B, () => ok('select * from plan_changes'))).toHaveLength(0);
  });
});

describe('coach access requires explicit, revocable consent', () => {
  it('denies by default, allows read-only after a grant, denies again after revoke', async () => {
    expect(await as(C, () => ok(`select id from trades where user_id='${A}'`))).toHaveLength(0);

    await as(A, () => ok(`insert into coach_grants (owner_id, coach_id) values ($1,$2) returning id`, [A, C]));
    expect(await as(C, () => ok(`select id from trades where user_id='${A}'`))).toHaveLength(1);
    // never B's data, and never write access
    expect(await as(C, () => ok(`select id from trades where user_id='${B}'`))).toHaveLength(0);
    await as(C, async () => {
      expect((await db.query(`update trades set notes='x' where id=$1`, [tradeA])).affectedRows).toBe(0);
      expect((await db.query(`delete from trades where id=$1`, [tradeA])).affectedRows).toBe(0);
    });

    await as(A, () => ok(`update coach_grants set revoked_at = now() where owner_id=$1 returning id`, [A]));
    expect(await as(C, () => ok(`select id from trades where user_id='${A}'`))).toHaveLength(0);
  });

  it('prevents a coach from granting themselves access', async () => {
    const err = await as(C, () => fails(`insert into coach_grants (owner_id, coach_id) values ($1,$2)`, [A, C]));
    expect(err).toMatch(/row-level security/i);
  });
});

describe('export and deletion', () => {
  it('exports only the caller\'s data', async () => {
    const out = (await as(B, () => ok('select public.export_my_data() as d')))[0].d;
    expect(out.trades).toHaveLength(1);
    expect(out.trades.every((t: any) => t.user_id === B)).toBe(true);
    expect(out.accounts.every((a: any) => a.user_id === B)).toBe(true);
  });

  it('is not callable anonymously', async () => {
    expect(await as(null, () => fails('select public.delete_my_account()'))).toMatch(/permission denied/i);
    expect(await as(null, () => fails('select public.export_my_data()'))).toMatch(/permission denied/i);
  });

  it('deletes the caller and all their rows, and nobody else\'s', async () => {
    await as(B, () => ok('select public.delete_my_account()'));
    expect(await ok(`select count(*)::int as n from trades where user_id='${B}'`)).toEqual([{ n: 0 }]);
    expect(await ok(`select count(*)::int as n from accounts where user_id='${B}'`)).toEqual([{ n: 0 }]);
    expect(await ok(`select count(*)::int as n from profiles where id='${B}'`)).toEqual([{ n: 0 }]);
    expect(await ok(`select count(*)::int as n from trades where user_id='${A}'`)).toEqual([{ n: 1 }]);
  });
});

describe('notebook_entries (migration 0002)', () => {
  const ins = `insert into notebook_entries (user_id, account, instrument, direction, open_time, entry, size) values ($1,'Main','EURUSD','buy','2025-04-01T08:00:00Z',1.1,0.5) returning id`;
  let entryA: string;

  it('lets an owner create and read their own entry', async () => {
    entryA = (await as(A, () => ok(ins, [A])))[0].id;
    expect(await as(A, () => ok('select id from notebook_entries'))).toHaveLength(1);
  });
  it('hides entries from other users and anonymous callers', async () => {
    expect(await as(B, () => ok('select id from notebook_entries'))).toHaveLength(0);
    expect(await as(C, () => ok('select id from notebook_entries'))).toHaveLength(0);
    expect(await as(null, () => fails('select id from notebook_entries'))).toMatch(/permission denied/);
  });
  it('blocks writing as someone else and editing or deleting another user\'s entry', async () => {
    expect(await as(B, () => fails(ins, [A]))).toMatch(/row-level security/);
    const upd = await as(B, () => ok(`update notebook_entries set status='cancelled' where id=$1 returning id`, [entryA]));
    expect(upd).toHaveLength(0);
    const del = await as(B, () => ok(`delete from notebook_entries where id=$1 returning id`, [entryA]));
    expect(del).toHaveLength(0);
    expect(await as(A, () => ok('select status from notebook_entries where id=$1', [entryA]))).toEqual([{ status: 'open' }]);
  });
  it('enforces data constraints', async () => {
    expect(await as(A, () => fails(`update notebook_entries set size = 0 where id=$1`, [entryA]))).toMatch(/check/);
    expect(await as(A, () => fails(`update notebook_entries set direction = 'hold' where id=$1`, [entryA]))).toMatch(/check/);
    expect(await as(A, () => fails(`update notebook_entries set status = 'weird' where id=$1`, [entryA]))).toMatch(/check/);
  });
  it('is included in the data export, for the owner only', async () => {
    const a = (await as(A, () => ok('select export_my_data() as d')))[0].d;
    expect(a.notebook_entries).toHaveLength(1);
    const b = (await as(B, () => ok('select export_my_data() as d')))[0].d;
    expect(b.notebook_entries).toHaveLength(0);
  });
});
