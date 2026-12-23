import { type Event, buildReport, codeMail, confirmMail, removedMail, webPage } from './report';

/**
 * A family's activity log, the parents' emails, and the daily report.
 *
 * The app keeps working offline and sends what happened when it can. Rows in `events` are only added: the
 * database has triggers that refuse deleting or rewriting them (migrations/0001_family.sql).
 */

export interface FamilyEnv {
  DB: D1Database;
  EMAIL: SendEmail;
  MAIL_FROM: string;
  PUBLIC_URL: string;
}

type Family = { id: string; created_at: number; child_name: string; tz: string; report_hour: number; next_report_at: number; idle: number; backup: string | null };
type Parent = { id: string; family_id: string; email: string; status: 'waiting' | 'blocked' | 'active' | 'off'; token: string; tried_at: number };

const DAY = 86400000;
const COOKIE = 'tvkids';
const MAX_PARENTS = 5;
const KINDS = new Set(['watch', 'search', 'session', 'save', 'pin', 'pin_changed', 'approve']);

// ---------- small helpers ----------

const reply = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
const htmlPage = (body: string, status = 200) => new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

const randomId = (bytes = 16) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hash(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const isEmail = (s: string) => s.length <= 200 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i.test(s);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

function validTz(tz: unknown): string | null {
  try {
    if (typeof tz !== 'string' || tz.length > 60) return null;
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}

/** The next moment after `after` when it is `hour`:00 in that time zone. */
export function nextReport(tz: string, hour: number, after: number): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const wall = (t: number) => {
    const p = Object.fromEntries(parts.formatToParts(t).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  };
  const local = new Date(wall(after));
  for (let d = 0; ; d++) {
    const want = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + d, hour);
    // turn that wall-clock time into a real moment; the second pass settles days when the clocks change
    let t = want;
    for (let i = 0; i < 2; i++) t += want - wall(t);
    if (t > after || d > 2) return t;
  }
}

/** true while `key` has been used at most `max` times in the window */
async function allow(env: FamilyEnv, key: string, max: number, window: number): Promise<boolean> {
  const now = Date.now();
  const row = await env.DB.prepare(
    `INSERT INTO limits (key, n, until) VALUES (?1, 1, ?2)
     ON CONFLICT (key) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END
     RETURNING n`,
  )
    .bind(key, now + window, now)
    .first<{ n: number }>();
  return (row?.n ?? 1) <= max;
}

// ---------- who is asking ----------

async function newDevice(env: FamilyEnv, familyId: string): Promise<string> {
  const id = randomId();
  const secret = randomId(24);
  await env.DB.prepare('INSERT INTO devices (id, family_id, secret_hash, created_at) VALUES (?, ?, ?, ?)').bind(id, familyId, await hash(secret), Date.now()).run();
  return `${id}.${secret}`;
}

/** The app's token, or (on the web) a cookie scripts can't read, which survives the browser clearing the app's storage. */
async function whoIs(req: Request, env: FamilyEnv): Promise<{ family: Family; token: string } | null> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') || req.headers.get('Cookie')?.match(/(?:^|; )tvkids=([\w.]+)/)?.[1];
  const [id, secret] = token?.split('.') ?? [];
  if (!token || !id || !secret) return null;
  const family = await env.DB.prepare('SELECT f.* FROM devices d JOIN families f ON f.id = d.family_id WHERE d.id = ? AND d.secret_hash = ?').bind(id, await hash(secret)).first<Family>();
  return family && { family, token };
}
const cookie = (token: string) => ({ 'Set-Cookie': `${COOKIE}=${token}; Path=/api/family; Max-Age=34560000; HttpOnly; Secure; SameSite=Strict` });

// ---------- email ----------

type Mail = { subject: string; html: string; text: string };

/** 'sent', or why not: 'blocked' = this address can't be written to yet, 'failed' = try again later */
async function send(env: FamilyEnv, to: string, mail: Mail, stopUrl?: string): Promise<'sent' | 'blocked' | 'failed'> {
  try {
    await env.EMAIL.send({
      to,
      from: { email: env.MAIL_FROM, name: 'TV Kids' },
      ...mail,
      headers: stopUrl ? { 'List-Unsubscribe': `<${stopUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined,
    } as never);
    return 'sent';
  } catch (e) {
    const code = String((e as { code?: string }).code ?? '');
    const message = String((e as Error).message ?? e);
    console.log(JSON.stringify({ mail: 'not sent', code, message: message.replace(/\S+@\S+/g, '<email>') }));
    // Without the paid plan, Cloudflare only delivers to addresses verified in the account
    return /RECIPIENT|not a verified|not allowed/i.test(`${code} ${message}`) ? 'blocked' : 'failed';
  }
}

const parentUrl = (env: FamilyEnv, what: 'confirm' | 'stop', p: Parent) => `${env.PUBLIC_URL}/email/${what}?t=${p.token}`;

async function askToConfirm(env: FamilyEnv, family: Family, p: Parent) {
  const r = await send(env, p.email, confirmMail(env.PUBLIC_URL, family.child_name, parentUrl(env, 'confirm', p)));
  const status = r === 'sent' ? 'waiting' : 'blocked';
  await env.DB.prepare("UPDATE parents SET status = ?, tried_at = ? WHERE id = ? AND status IN ('waiting', 'blocked')").bind(status, Date.now(), p.id).run();
  return status;
}

const listParents = async (env: FamilyEnv, familyId: string) =>
  (await env.DB.prepare('SELECT * FROM parents WHERE family_id = ? ORDER BY created_at').bind(familyId).all<Parent>()).results;

// ---------- reports ----------

type Row = { id: string; kind: string; at: number; seconds: number; reported: number; data: string };
const toEvent = (r: Row, part: boolean): Event => ({
  kind: r.kind,
  at: r.at,
  // a video that was still playing at the last report only adds what came after it
  seconds: part && r.reported > 0 ? r.seconds - r.reported : r.seconds,
  data: JSON.parse(r.data),
});

async function report(env: FamilyEnv, family: Family, parent: Parent, events: Event[], now: number) {
  const before = await env.DB.prepare("SELECT SUM(seconds) AS s FROM events WHERE family_id = ? AND kind = 'watch' AND at >= ? AND at < ?")
    .bind(family.id, now - 2 * DAY, now - DAY)
    .first<{ s: number | null }>();
  const stopUrl = parentUrl(env, 'stop', parent);
  return { stopUrl, mail: buildReport({ childName: family.child_name, tz: family.tz, now, events, before: before?.s ?? null, base: env.PUBLIC_URL, stopUrl }) };
}

/** Sends the reports that are due. Runs every ten minutes; a few families at a time keeps it inside the free plan's limits. */
export async function sendDueReports(env: FamilyEnv, now = Date.now()) {
  // confirmation emails that couldn't be sent when they were asked for
  const retry = await env.DB.prepare("SELECT * FROM parents WHERE status = 'blocked' AND tried_at < ? AND created_at > ? ORDER BY tried_at LIMIT 3").bind(now - 3600000, now - 7 * DAY).all<Parent>();
  for (const p of retry.results) {
    const f = await env.DB.prepare('SELECT * FROM families WHERE id = ?').bind(p.family_id).first<Family>();
    if (f) await askToConfirm(env, f, p);
  }

  const due = await env.DB.prepare("SELECT * FROM families f WHERE next_report_at <= ? AND EXISTS (SELECT 1 FROM parents p WHERE p.family_id = f.id AND p.status = 'active') ORDER BY next_report_at LIMIT 5")
    .bind(now)
    .all<Family>();
  let sent = 0;
  for (const family of due.results) {
    const next = nextReport(family.tz, family.report_hour, now);
    const rows = (await env.DB.prepare('SELECT id, kind, at, seconds, reported, data FROM events WHERE family_id = ? AND seconds > reported AND received_at <= ? ORDER BY at LIMIT 2000').bind(family.id, now).all<Row>()).results;
    const quiet = !rows.length;
    if (quiet && family.idle) {
      await env.DB.prepare('UPDATE families SET next_report_at = ? WHERE id = ?').bind(next, family.id).run();
      continue;
    }
    const parents = (await listParents(env, family.id)).filter((p) => p.status === 'active');
    const events = rows.map((r) => toEvent(r, true));
    let ok = 0;
    for (const p of parents) {
      const { mail, stopUrl } = await report(env, family, p, events, now);
      if ((await send(env, p.email, mail, stopUrl)) === 'sent') ok++;
    }
    if (!ok) {
      // nobody got it: try again in an hour, with nothing marked as told
      await env.DB.prepare('UPDATE families SET next_report_at = ? WHERE id = ?').bind(Math.min(next, now + 3600000), family.id).run();
      continue;
    }
    sent += ok;
    await env.DB.batch([
      env.DB.prepare('UPDATE events SET reported = seconds WHERE family_id = ? AND seconds > reported AND received_at <= ? AND at <= ?').bind(family.id, now, rows.at(-1)?.at ?? now),
      env.DB.prepare('UPDATE families SET next_report_at = ?, idle = ? WHERE id = ?').bind(next, quiet ? 1 : 0, family.id),
    ]);
  }
  return { due: due.results.length, sent };
}

// ---------- the app's side ----------

const state = async (env: FamilyEnv, family: Family) => ({
  reportHour: family.report_hour,
  emails: (await listParents(env, family.id)).filter((p) => p.status !== 'off').map(({ id, email, status }) => ({ id, email, status })),
});

function cleanEvent(e: Record<string, unknown>, now: number) {
  const id = text(e.id, 80);
  const at = Number(e.at);
  if (!id || !KINDS.has(String(e.kind)) || !Number.isFinite(at) || at <= 0) return null;
  const d = (e.data && typeof e.data === 'object' ? e.data : {}) as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  for (const k of ['v', 'title', 'ch', 'q', 'what']) if (typeof d[k] === 'string') data[k] = text(d[k], 300);
  for (const k of ['short', 'on', 'ok']) if (typeof d[k] === 'boolean') data[k] = d[k];
  if (Number.isFinite(d.results)) data.results = Math.max(0, Math.round(Number(d.results)));
  return { id, kind: String(e.kind), at: Math.min(Math.round(at), now), seconds: Math.max(0, Math.min(86400, Math.round(Number(e.seconds) || 0))), data: JSON.stringify(data) };
}

export async function familyApi(req: Request, url: URL, env: FamilyEnv): Promise<Response> {
  const now = Date.now();
  const path = url.pathname.replace(/\/$/, '');
  const ip = await hash('ip:' + (req.headers.get('CF-Connecting-IP') ?? 'local'));
  const body = async () => ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;

  // ----- a wiped device getting its family back, with a code sent to a parent -----
  if (path === '/api/family/restore' && req.method === 'POST') {
    const { email: raw, code } = await body();
    const email = text(raw, 200).trim().toLowerCase();
    if (!isEmail(email)) return reply({ error: 'bad_email' }, 400);

    if (!code) {
      if (!(await allow(env, `restore:${ip.slice(0, 32)}`, 10, DAY)) || !(await allow(env, `restore:${email}`, 5, DAY))) return reply({ error: 'too_many' }, 429);
      const known = await env.DB.prepare("SELECT 1 FROM parents WHERE email = ? AND status = 'active' LIMIT 1").bind(email).first();
      if (known) {
        const n = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
        await env.DB.prepare('INSERT INTO codes (email, code_hash, expires, tries) VALUES (?1, ?2, ?3, 0) ON CONFLICT (email) DO UPDATE SET code_hash = ?2, expires = ?3, tries = 0')
          .bind(email, await hash(email + n), now + 600000)
          .run();
        await send(env, email, codeMail(env.PUBLIC_URL, n));
      }
      return reply({ ok: true }); // the same answer either way, so nobody can find out which emails are registered
    }

    const row = await env.DB.prepare('UPDATE codes SET tries = tries + 1 WHERE email = ? AND expires > ? AND tries < 5 RETURNING code_hash').bind(email, now).first<{ code_hash: string }>();
    if (!row || row.code_hash !== (await hash(email + text(code, 6)))) return reply({ error: 'bad_code' }, 403);
    await env.DB.prepare('DELETE FROM codes WHERE email = ?').bind(email).run();
    // the family that was active last, if this parent has more than one
    const family = await env.DB.prepare(
      "SELECT f.* FROM parents p JOIN families f ON f.id = p.family_id WHERE p.email = ? AND p.status = 'active' ORDER BY (SELECT MAX(at) FROM events e WHERE e.family_id = f.id) DESC LIMIT 1",
    )
      .bind(email)
      .first<Family>();
    if (!family) return reply({ error: 'bad_code' }, 403);
    const token = await newDevice(env, family.id);
    const { pin: _pin, ...backup } = JSON.parse(family.backup ?? '{}');
    return reply({ token, childName: family.child_name, backup, ...(await state(env, family)) }, 200, cookie(token));
  }

  // ----- a new family -----
  if (path === '/api/family' && req.method === 'POST') {
    if (!(await allow(env, `new:${ip.slice(0, 32)}`, 20, DAY))) return reply({ error: 'too_many' }, 429);
    const b = await body();
    const tz = validTz(b.tz) ?? 'Africa/Cairo';
    const id = randomId();
    await env.DB.prepare('INSERT INTO families (id, created_at, child_name, tz, next_report_at) VALUES (?, ?, ?, ?, ?)').bind(id, now, text(b.childName, 60), tz, nextReport(tz, 21, now)).run();
    const token = await newDevice(env, id);
    return reply({ token, reportHour: 21, emails: [] }, 200, cookie(token));
  }

  const who = await whoIs(req, env);
  if (!who) return reply({ error: 'unknown_device' }, 401);
  const { family } = who;

  // ----- reading -----
  if (path === '/api/family' && req.method === 'GET')
    return reply({ token: who.token, childName: family.child_name, backup: JSON.parse(family.backup ?? '{}'), ...(await state(env, family)) }, 200, cookie(who.token));

  if (path === '/api/family/log' && req.method === 'GET') {
    const kind = url.searchParams.get('kind') === 'search' ? 'search' : 'watch';
    const before = Number(url.searchParams.get('before')) || now + DAY;
    const rows = (await env.DB.prepare('SELECT id, kind, at, seconds, reported, data FROM events WHERE family_id = ? AND kind = ? AND at < ? ORDER BY at DESC LIMIT 60').bind(family.id, kind, before).all<Row>()).results;
    const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM events WHERE family_id = ? AND kind = ?').bind(family.id, kind).first<{ n: number }>();
    return reply({ total: total?.n ?? 0, more: rows.length === 60, rows: rows.map((r) => ({ id: r.id, ...toEvent(r, false) })) });
  }

  // ----- what happened on the device -----
  if (path === '/api/family/sync' && req.method === 'POST') {
    const b = await body();
    const events = (Array.isArray(b.events) ? b.events : []).slice(0, 200).map((e) => cleanEvent(e as Record<string, unknown>, now)).filter((e) => !!e);
    const add = env.DB.prepare(
      `INSERT INTO events (id, family_id, kind, at, seconds, data, received_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT (id) DO UPDATE SET seconds = excluded.seconds WHERE family_id = excluded.family_id AND excluded.seconds > seconds`,
    );
    const work = events.map((e) => add.bind(e.id, family.id, e.kind, e.at, e.seconds, e.data, now));
    const tz = validTz(b.tz);
    if (tz && tz !== family.tz) work.push(env.DB.prepare('UPDATE families SET tz = ?, next_report_at = ? WHERE id = ?').bind(tz, nextReport(tz, family.report_hour, now), family.id));
    if (typeof b.childName === 'string') work.push(env.DB.prepare('UPDATE families SET child_name = ?1 WHERE id = ?2 AND child_name <> ?1').bind(text(b.childName, 60), family.id));
    if (b.backup && typeof b.backup === 'object') {
      const s = JSON.stringify(b.backup);
      if (s.length < 800000) work.push(env.DB.prepare('UPDATE families SET backup = ? WHERE id = ?').bind(s, family.id));
    }
    if (work.length) await env.DB.batch(work);
    return reply({ ok: true });
  }

  // ----- the parents' emails -----
  if (path === '/api/family/settings' && req.method === 'POST') {
    const hour = Number((await body()).reportHour);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return reply({ error: 'bad_hour' }, 400);
    await env.DB.prepare('UPDATE families SET report_hour = ?, next_report_at = ? WHERE id = ?').bind(hour, nextReport(family.tz, hour, now), family.id).run();
    return reply(await state(env, { ...family, report_hour: hour }));
  }

  const logEmail = (email: string, on: boolean) =>
    env.DB.prepare("INSERT INTO events (id, family_id, kind, at, data, received_at) VALUES (?, ?, 'email', ?, ?, ?)").bind(randomId(), family.id, now, JSON.stringify({ email, on }), now);

  if (path === '/api/family/emails' && req.method === 'POST') {
    const email = text((await body()).email, 200).trim().toLowerCase();
    if (!isEmail(email)) return reply({ error: 'bad_email' }, 400);
    const have = await listParents(env, family.id);
    const old = have.find((p) => p.email === email);
    if (old?.status === 'active') return reply(await state(env, family));
    if (!old && have.filter((p) => p.status !== 'off').length >= MAX_PARENTS) return reply({ error: 'too_many_emails' }, 400);
    // this sends an email to an address somebody typed, so keep it well limited
    if (!(await allow(env, `confirm:${family.id}`, 10, DAY)) || !(await allow(env, `confirm:${email}`, 4, DAY)) || !(await allow(env, `confirm:${ip.slice(0, 32)}`, 15, DAY))) return reply({ error: 'too_many' }, 429);
    const p: Parent = { id: old?.id ?? randomId(), family_id: family.id, email, status: 'waiting', token: randomId(24), tried_at: now };
    await env.DB.batch([
      env.DB.prepare("INSERT INTO parents (id, family_id, email, status, token, created_at) VALUES (?1, ?2, ?3, 'waiting', ?4, ?5) ON CONFLICT (family_id, email) DO UPDATE SET status = 'waiting', token = ?4, created_at = ?5").bind(p.id, family.id, email, p.token, now),
      ...(old ? [] : [logEmail(email, true)]),
    ]);
    await askToConfirm(env, family, p);
    return reply(await state(env, family));
  }

  const one = path.match(/^\/api\/family\/emails\/([a-f0-9]{32})$/)?.[1];
  if (one && req.method === 'DELETE') {
    const p = (await listParents(env, family.id)).find((x) => x.id === one);
    if (p) {
      await env.DB.batch([env.DB.prepare('DELETE FROM parents WHERE id = ?').bind(p.id), logEmail(p.email, false)]);
      // tell a parent whose reports were stopped from the app: it may not have been a parent who did it
      if (p.status === 'active') await send(env, p.email, removedMail(env.PUBLIC_URL, family.child_name));
    }
    return reply(await state(env, family));
  }

  // "send me one now": today so far, without counting it as the daily report
  if (path === '/api/family/report' && req.method === 'POST') {
    const parents = (await listParents(env, family.id)).filter((p) => p.status === 'active');
    if (!parents.length) return reply({ error: 'no_active_email' }, 400);
    if (!(await allow(env, `now:${family.id}`, 5, DAY))) return reply({ error: 'too_many' }, 429);
    const midnight = nextReport(family.tz, 0, now) - DAY;
    const rows = (await env.DB.prepare('SELECT id, kind, at, seconds, reported, data FROM events WHERE family_id = ? AND at >= ? ORDER BY at LIMIT 2000').bind(family.id, midnight).all<Row>()).results;
    let sent = 0;
    for (const p of parents) {
      const { mail, stopUrl } = await report(env, family, p, rows.map((r) => toEvent(r, false)), now);
      if ((await send(env, p.email, mail, stopUrl)) === 'sent') sent++;
    }
    return sent ? reply({ sent }) : reply({ error: 'not_sent' }, 502);
  }

  return reply({ error: 'not_found' }, 404);
}

// ---------- the buttons in the emails ----------

/** Opening the link only shows a button: mail scanners open links by themselves, and that must not confirm or stop anything. */
export async function emailPages(req: Request, url: URL, env: FamilyEnv): Promise<Response> {
  const token = url.searchParams.get('t') ?? '';
  const p = /^[a-f0-9]{48}$/.test(token) ? await env.DB.prepare('SELECT * FROM parents WHERE token = ?').bind(token).first<Parent>() : null;
  if (!p) return htmlPage(webPage('اللينك ده مبقاش شغال', 'ممكن يكون الإيميل اتشال، أو اتبعتله رسالة أحدث.'), 404);
  const post = req.method === 'POST';
  const action = `${url.pathname}?t=${token}`;

  if (url.pathname === '/email/confirm') {
    if (!post && p.status !== 'active') return htmlPage(webPage('تأكيد الإيميل', 'اضغط عشان يوصلك التقرير اليومي على الإيميل ده.', { action, label: 'أكّد' }));
    if (p.status !== 'active') {
      const now = Date.now();
      const first = !(await listParents(env, p.family_id)).some((x) => x.status === 'active');
      await env.DB.batch([
        env.DB.prepare("UPDATE parents SET status = 'active' WHERE id = ?").bind(p.id),
        // the very first report is about the last day, not everything since the app was installed
        ...(first ? [env.DB.prepare('UPDATE events SET reported = seconds WHERE family_id = ? AND at < ?').bind(p.family_id, now - DAY), env.DB.prepare('UPDATE families SET idle = 0 WHERE id = ?').bind(p.family_id)] : []),
      ]);
      const f = await env.DB.prepare('SELECT * FROM families WHERE id = ?').bind(p.family_id).first<Family>();
      if (f && first) await env.DB.prepare('UPDATE families SET next_report_at = ? WHERE id = ?').bind(nextReport(f.tz, f.report_hour, now), f.id).run();
    }
    return htmlPage(webPage('تمام، إيميلك اتأكد ✅', 'التقرير هيوصلك آخر كل يوم فيه نشاط.'));
  }

  if (url.pathname === '/email/stop') {
    if (!post && p.status !== 'off') return htmlPage(webPage('وقف التقارير؟', 'مش هيوصلك التقرير اليومي على الإيميل ده.', { action, label: 'وقّف التقارير' }));
    await env.DB.prepare("UPDATE parents SET status = 'off' WHERE id = ?").bind(p.id).run();
    return htmlPage(webPage('التقارير وقفت', 'لو عايزها ترجع، ضيف الإيميل تاني من الإعدادات في منطقة ولي الأمر.'));
  }
  return htmlPage(webPage('الصفحة دي مش موجودة', ''), 404);
}
