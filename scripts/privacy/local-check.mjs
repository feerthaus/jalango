// P0 privacy checks against a LOCAL Supabase only (never production): REST/PostgREST,
// RLS, Storage, Realtime and DML as anon, user A, user B, an admin (aal2) and service_role.
// Usage: see scripts/privacy/README.md.   node scripts/privacy/local-check.mjs <phase>
//   phase = seed | m1 | m1rt | m2 | rollback
import crypto from 'node:crypto';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

// Local keys from `supabase status -o env` (demo keys of the local stack, not secrets of any project)
const env = { ANON_KEY: process.env.ANON_KEY, SERVICE_ROLE_KEY: process.env.SERVICE_ROLE_KEY, JWT_SECRET: process.env.JWT_SECRET };
if (!env.ANON_KEY || !env.SERVICE_ROLE_KEY || !env.JWT_SECRET) throw new Error('Set ANON_KEY, SERVICE_ROLE_KEY and JWT_SECRET from `supabase status -o env` (local stack only).');
const API = process.env.API_URL ?? 'http://127.0.0.1:54321';
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(API)) throw new Error('Local Supabase only: API_URL must be 127.0.0.1 or localhost.');
const RT = process.env.REALTIME_WS ?? 'ws://127.0.0.1:54400/socket/websocket';
const STATE = path.join(os.tmpdir(), 'jalango-privacy-local-state.json');
const RESULTS_DIR = os.tmpdir();
const phase = process.argv[2];
const results = [];
const ok = (id, pass, detail = '') => { results.push({ id, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id}${detail ? ' — ' + detail : ''}`); };
const sql = (q) => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54322', '-U', 'postgres', '-At', '-q', '-v', 'ON_ERROR_STOP=1', '-c', q], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim();

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(claims) {
  const h = b64({ alg: 'HS256', typ: 'JWT' });
  const p = b64({ iss: 'supabase-demo', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, ...claims });
  return `${h}.${p}.${crypto.createHmac('sha256', env.JWT_SECRET).update(`${h}.${p}`).digest('base64url')}`;
}
const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE)) : {};
const tok = {
  anon: env.ANON_KEY,
  service: env.SERVICE_ROLE_KEY,
  A: () => jwt({ sub: state.A, role: 'authenticated', aal: 'aal1' }),
  B: () => jwt({ sub: state.B, role: 'authenticated', aal: 'aal1' }),
  admin: () => jwt({ sub: state.ADM, role: 'authenticated', aal: 'aal2' }),
};
const bearer = (who) => (typeof tok[who] === 'function' ? tok[who]() : tok[who]);
async function rest(who, path, opts = {}) {
  const r = await fetch(`${API}/rest/v1/${path}`, { ...opts, headers: { apikey: env.ANON_KEY, Authorization: `Bearer ${bearer(who)}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opts.headers || {}) } });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: r.status, body };
}
async function storage(who, method, path, body) {
  const r = await fetch(`${API}/storage/v1/${path}`, { method, headers: { apikey: env.ANON_KEY, Authorization: `Bearer ${bearer(who)}`, ...(body ? { 'Content-Type': 'image/jpeg' } : {}) }, body });
  return { status: r.status, text: await r.text() };
}
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');

const TABLES = ['traffic_reports', 'community_places', 'accident_records', 'shortcuts', 'community_routes', 'listings', 'listing_photos'];
const VIEWS = ['traffic_reports_public', 'community_places_public', 'accident_records_public', 'shortcuts_public', 'community_routes_public'];
const hasKey = (rows, k) => Array.isArray(rows) && rows.some((r) => Object.prototype.hasOwnProperty.call(r, k));
const deny = (s) => s === 401 || s === 403;

async function seed() {
  const mk = async (email) => {
    const r = await fetch(`${API}/auth/v1/admin/users`, { method: 'POST', headers: { apikey: env.SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: crypto.randomUUID(), email_confirm: true }) });
    const j = await r.json(); return j.id ?? sql(`select id from auth.users where email='${email}'`);
  };
  state.A = await mk('a@test.local'); state.B = await mk('b@test.local'); state.ADM = await mk('admin@test.local');
  sql(`insert into public.admins (user_id) values ('${state.ADM}') on conflict do nothing`);
  // laporan A dan B; undi B pada laporan A (pengesahan dibuat melalui REST sebagai B)
  state.repA = sql(`insert into public.traffic_reports (user_id, report_type, latitude, longitude) values ('${state.A}','hazard',2.81,101.50) returning id`).split('\n').pop();
  state.repB = sql(`insert into public.traffic_reports (user_id, report_type, latitude, longitude) values ('${state.B}','congestion',2.82,101.51) returning id`).split('\n').pop();
  state.placeA = sql(`set jalango.internal='1'; insert into public.community_places (user_id, name, category, latitude, longitude) values ('${state.A}','Kedai A','food',2.81,101.50) returning id`).split('\n').pop();
  // pengendali dan listing A (diluluskan, live) + gambar laluan LAMA (<user_id>/...)
  state.opA = sql(`set jalango.internal='1'; insert into public.operators (user_id, kind, business_name, state, town, phone, status, approved_at) values ('${state.A}','homestay','Homestay Ujian','Selangor','Banting','60123456789','approved', now()) returning id`).split('\n').pop();
  state.listA = sql(`set jalango.internal='1'; insert into public.listings (operator_id, user_id, kind, title, price, latitude, longitude, area_label, status) values ('${state.opA}','${state.A}','homestay','Rumah Ujian',100,2.81,101.50,'Banting','live') returning id`).split('\n').pop();
  state.oldPath = `${state.A}/${state.listA}/old.jpg`;
  const up = await storage('service', 'POST', `object/listing-photos/${state.oldPath}`, JPG);
  state.photoA = sql(`set jalango.internal='1'; insert into public.listing_photos (listing_id, user_id, path, position, status) values ('${state.listA}','${state.A}','${state.oldPath}',0,'approved') returning id`).split('\n').pop();
  fs.writeFileSync(STATE, JSON.stringify(state, null, 1));
  console.log('seeded', up.status, Object.keys(state).length, 'ids');
  const v = await rest('B', 'report_confirmations', { method: 'POST', body: JSON.stringify({ report_id: state.repA, user_id: state.B, confirmation_type: 'confirm' }) });
  console.log('B confirm on A report:', v.status);
}

async function realtimeProbe(table) {
  // ws is optional: without it the Realtime checks are reported as skipped (FAIL with a reason)
  const WebSocket = await import('ws').then((m) => m.default).catch(() => null);
  if (!WebSocket) return { joined: false, got: [], sys: ['skipped: install ws to run Realtime checks'] };
  // Langgan postgres_changes sebagai anon; cetuskan perubahan sebagai A; pulangkan payload yang diterima
  return new Promise((resolve) => {
    const ws = new WebSocket(`${RT}?apikey=${env.ANON_KEY}&vsn=1.0.0`, { headers: { Host: 'realtime-dev.localhost' } });
    const got = []; const sys = []; let joined = false;
    const done = () => { try { ws.close(); } catch {} resolve({ joined, got, sys }); };
    ws.on('open', () => ws.send(JSON.stringify({ topic: `realtime:probe-${table}`, event: 'phx_join', ref: '1', payload: { config: { postgres_changes: [{ event: '*', schema: 'public', table }] }, access_token: env.ANON_KEY } })));
    ws.on('message', async (m) => {
      const msg = JSON.parse(m.toString());
      if (msg.event === 'system') sys.push(msg.payload?.status + ':' + (msg.payload?.message ?? '').slice(0, 120));
      if (msg.event === 'system' && msg.payload?.status === 'ok' && !joined) {
        joined = true;
        await new Promise((r) => setTimeout(r, 6000));
        await rest('A', 'traffic_reports', { method: 'POST', body: JSON.stringify({ user_id: state.A, report_type: 'hazard', latitude: 3 + Math.random(), longitude: 101 + Math.random() }), headers: { Prefer: 'return=minimal' } });
        setTimeout(done, 6000);
      }
      if (msg.event === 'postgres_changes') got.push(msg.payload?.data);
    });
    ws.on('error', (e) => { got.push({ error: e.message }); done(); });
    setTimeout(done, 25000);
  });
}

async function common(label) {
  // view: tiada user_id; is_mine betul
  for (const v of VIEWS) {
    const r = await rest('anon', `${v}?select=*`);
    ok(`T-REST-3 ${label} anon ${v}`, r.status === 200 && !hasKey(r.body, 'user_id') && !hasKey(r.body, 'photo_path') && (r.body.length === 0 || r.body.every((x) => x.is_mine === false)), `status ${r.status}, rows ${Array.isArray(r.body) ? r.body.length : '-'}`);
  }
  const a = await rest('A', 'traffic_reports_public?select=id,is_mine');
  const mineA = a.body.find((x) => x.id === state.repA)?.is_mine, theirsB = a.body.find((x) => x.id === state.repB)?.is_mine;
  ok(`T-REST-4 ${label} A is_mine`, mineA === true && theirsB === false, `A own=${mineA}, B's=${theirsB}`);
  const o = await rest('B', 'rpc/report_is_mine', { method: 'POST', body: JSON.stringify({ p_id: state.repA }) });
  ok(`T-REST-5 ${label} B oracle`, o.status === 200 && o.body === false, `B asks about A's report → ${JSON.stringify(o.body)}`);
  const svc = await rest('service', 'traffic_reports?select=user_id&limit=1');
  ok(`T-SVC-1 ${label} service_role reads user_id`, svc.status === 200 && hasKey(svc.body, 'user_id'));
  const adm = await rest('admin', 'rpc/admin_flag_queue', { method: 'POST', body: '{}' });
  ok(`T-ADM-1 ${label} admin_flag_queue (admin)`, adm.status === 200, `status ${adm.status}`);
  const admB = await rest('B', 'rpc/admin_flag_queue', { method: 'POST', body: '{}' });
  ok(`T-ADM-1 ${label} admin_flag_queue (B refused)`, admB.status >= 400, `status ${admB.status}`);
  const mp = await rest('admin', 'rpc/admin_media_paths', { method: 'POST', body: JSON.stringify({ p_kind: 'listing', p_ids: [state.photoA] }) });
  ok(`T-ADM-1 ${label} admin_media_paths (admin)`, mp.status === 200 && mp.body?.[0]?.path === state.oldPath, `status ${mp.status}`);
  const mpB = await rest('B', 'rpc/admin_media_paths', { method: 'POST', body: JSON.stringify({ p_kind: 'listing', p_ids: [state.photoA] }) });
  ok(`T-ADM-1 ${label} admin_media_paths (B refused)`, mpB.status >= 400, `status ${mpB.status}`);
  const own = await rest('A', 'rpc/my_listing_photo_paths', { method: 'POST', body: JSON.stringify({ p_listing: state.listA }) });
  const ownB = await rest('B', 'rpc/my_listing_photo_paths', { method: 'POST', body: JSON.stringify({ p_listing: state.listA }) });
  ok(`T-ST-4 ${label} owner paths`, own.body?.length >= 1 && Array.isArray(ownB.body) && ownB.body.length === 0, `A ${own.body?.length}, B ${ownB.body?.length}`);
  const op = await rest('anon', 'rpc/listing_operators_v2', { method: 'POST', body: JSON.stringify({ p_ids: [state.opA] }) });
  ok(`T-MKT ${label} listing_operators_v2 (public business info, no user_id)`, op.status === 200 && op.body?.[0]?.business_name && !hasKey(op.body, 'user_id'));
  // muat naik baharu tanpa user_id
  const newPath = `listing/${state.listA}/${crypto.randomUUID()}.jpg`;
  const upA = await storage('A', 'POST', `object/listing-photos/${newPath}`, JPG);
  const upB = await storage('B', 'POST', `object/listing-photos/listing/${state.listA}/${crypto.randomUUID()}.jpg`, JPG);
  ok(`T-ST-5 ${label} new upload own listing (A) / other's listing (B)`, upA.status === 200 && upB.status >= 400, `A ${upA.status}, B ${upB.status}`);
  const ph = await rest('A', 'listing_photos', { method: 'POST', body: JSON.stringify({ listing_id: state.listA, user_id: state.A, path: newPath, position: 1 }), headers: { Prefer: 'return=minimal' } });
  ok(`T-ST-5 ${label} listing_photos row with new path`, ph.status === 201, `status ${ph.status} ${typeof ph.body === 'string' ? ph.body.slice(0, 80) : JSON.stringify(ph.body).slice(0, 80)}`);
  const accPath = `accident/${crypto.randomUUID()}.jpg`;
  const ua = await storage('A', 'POST', `object/accident-photos/${accPath}`, JPG);
  const ar = await rest('A', 'accident_records', { method: 'POST', body: JSON.stringify({ user_id: state.A, latitude: 2.8, longitude: 101.5, occurred_on: new Date().toISOString().slice(0, 10), time_of_day: 'day', vehicles: ['car'], photo_path: accPath }), headers: { Prefer: 'return=minimal' } });
  const arB = await rest('B', 'accident_records', { method: 'POST', body: JSON.stringify({ user_id: state.B, latitude: 2.8, longitude: 101.5, occurred_on: new Date().toISOString().slice(0, 10), time_of_day: 'day', vehicles: ['car'], photo_path: accPath }), headers: { Prefer: 'return=minimal' } });
  ok(`T-ST-6 ${label} accident photo new path (A ok, B cannot claim A's file)`, ua.status === 200 && ar.status === 201 && arB.status >= 400, `upload ${ua.status}, A record ${ar.status}, B record ${arB.status}`);
  // DML: lapor, undi, padam
  const ins = await rest('A', 'traffic_reports?select=id,report_type', { method: 'POST', body: JSON.stringify({ user_id: state.A, report_type: 'police', latitude: 4 + Math.random(), longitude: 102 + Math.random() }) });
  const newId = ins.body?.[0]?.id;
  ok(`T-DML-1 ${label} A insert (returning without user_id)`, ins.status === 201 && !!newId, `status ${ins.status}`);
  const delB = await rest('B', `traffic_reports?id=eq.${newId}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  const stillThere = sql(`select count(*) from public.traffic_reports where id='${newId}'`);
  ok(`T-DML-3 ${label} B cannot delete A's report`, stillThere === '1', `B delete status ${delB.status}, row still there=${stillThere}`);
  const delA = await rest('A', `traffic_reports?id=eq.${newId}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  const gone = sql(`select count(*) from public.traffic_reports where id='${newId}'`);
  ok(`T-DML-2 ${label} A deletes own report via .eq(id)`, delA.status === 204 && gone === '0', `status ${delA.status}, remaining ${gone}`);
  const vote = await rest('A', 'report_confirmations', { method: 'POST', body: JSON.stringify({ report_id: state.repB, user_id: state.A, confirmation_type: 'confirm' }), headers: { Prefer: 'return=minimal' } });
  ok(`T-DML-4 ${label} A votes on B's report`, vote.status === 201 || /already|duplicate/i.test(JSON.stringify(vote.body)), `status ${vote.status}`);
  const ev = sql(`select count(*) from public.report_events where report_id='${newId}'`);
  ok(`T-RT-0 ${label} report_events trigger rows for insert+delete`, Number(ev) >= 2, `events ${ev}`);
  const evCols = sql(`select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='report_events'`);
  ok(`T-RT-0 ${label} report_events columns`, evCols === 'id,report_id,op,changed_at', evCols);
}

async function main() {
  if (phase === 'seed') return seed();
  if (phase === 'm1') {
    // Sebelum M2: app LAMA masih boleh membaca user_id (M1 aditif)
    const legacy = await rest('anon', 'traffic_reports?select=id,user_id');
    ok('T-APP-2 m1 legacy app select with user_id still works', legacy.status === 200 && hasKey(legacy.body, 'user_id'));
    await common('m1');
  }
  if (phase === 'm2') {
    for (const t of TABLES) {
      const r = await rest('anon', `${t}?select=user_id&limit=1`);
      ok(`T-REST-1 anon ${t}.user_id`, deny(r.status), `status ${r.status}`);
      const r2 = await rest('B', `${t}?select=user_id&limit=1`);
      ok(`T-REST-1 auth(B) ${t}.user_id`, deny(r2.status), `status ${r2.status}`);
      const s = await rest('anon', `${t}?select=*&limit=1`);
      ok(`T-REST-2 anon ${t} select=*`, deny(s.status), `status ${s.status}`);
    }
    for (const [t, c] of [['listing_photos', 'path'], ['accident_records', 'photo_path']]) {
      const r = await rest('B', `${t}?select=${c}&limit=1`);
      ok(`T-ST-0 auth(B) ${t}.${c}`, deny(r.status), `status ${r.status}`);
    }
    const vB = await rest('B', 'report_confirmations?select=*');
    const vA = await rest('A', 'report_confirmations?select=*');
    const vAnon = await rest('anon', 'report_confirmations?select=*');
    ok('T-VOTE-1 B sees only own votes', vB.status === 200 && vB.body.every((x) => x.user_id === state.B), `B rows ${vB.body?.length}`);
    ok('T-VOTE-1 A does not see B\'s vote on A\'s report', vA.status === 200 && vA.body.every((x) => x.user_id === state.A), `A rows ${vA.body?.length}`);
    ok('T-VOTE-2 anon sees no votes', vAnon.status === 200 && vAnon.body.length === 0, `anon rows ${vAnon.body?.length}`);
    const cnt = await rest('anon', `traffic_reports_public?id=eq.${state.repA}&select=confirm_count`);
    ok('T-VOTE-1 counts stay public', cnt.body?.[0]?.confirm_count >= 1, `confirm_count ${cnt.body?.[0]?.confirm_count}`);
    sql(`update public.traffic_reports set status='removed' where id='${state.repB}'`);
    const rm = await rest('anon', `traffic_reports_public?id=eq.${state.repB}`);
    ok('T-RLS-1 removed report hidden from view (RLS via security_invoker)', Array.isArray(rm.body) && rm.body.length === 0);
    sql(`update public.traffic_reports set status='active' where id='${state.repB}'`);
    const sign = await storage('anon', 'POST', `object/sign/listing-photos/${state.oldPath}`, undefined);
    const dl = await storage('anon', 'GET', `object/authenticated/listing-photos/${state.oldPath}`);
    const signB = await storage('B', 'POST', `object/sign/listing-photos/${state.oldPath}`, undefined);
    ok('T-ST-3 anon/B cannot sign or read approved old-path photo directly', sign.status >= 400 && dl.status >= 400 && signB.status >= 400, `anon sign ${sign.status}, anon get ${dl.status}, B sign ${signB.status}`);
    const svcGet = await storage('service', 'GET', `object/listing-photos/${state.oldPath}`);
    ok('T-ST-1 (prasyarat proksi) service_role can read old-path file for streaming', svcGet.status === 200, `status ${svcGet.status}`);
    const ownGet = await storage('A', 'GET', `object/authenticated/listing-photos/${state.oldPath}`);
    ok('T-ST-4 owner A can still read own file', ownGet.status === 200, `status ${ownGet.status}`);
    const priv = sql(`select string_agg(t||'='||has_column_privilege(r, 'public.'||t, 'user_id', 'SELECT'), ' ') from unnest(array['traffic_reports','community_places','accident_records','shortcuts','community_routes','listings','listing_photos']) t, unnest(array['anon','authenticated']) r`);
    ok('T-PRIV-1 no SELECT(user_id) for anon/authenticated', !/=t\b/.test(priv), priv.replace(/\S+=f/g, '').trim() || 'all false');
    await common('m2');
    const rtRep = await realtimeProbe('traffic_reports');
    ok('T-RT-2 no row events from traffic_reports (removed from publication)', rtRep.got.length === 0, `joined=${rtRep.joined}, events=${rtRep.got.length}, system=${rtRep.sys.join(' / ')}`);
    const rtEv = await realtimeProbe('report_events');
    const keys = rtEv.got.map((g) => Object.keys(g?.record ?? {}).sort().join(','));
    ok('T-RT-1 report_events payload has no user_id', rtEv.joined && rtEv.got.length > 0 && keys.every((k) => k === 'changed_at,id,op,report_id'), `joined=${rtEv.joined}, events=${rtEv.got.length}, keys=${[...new Set(keys)].join(' | ')}`);
  }
  if (phase === 'm1rt') {
    const rtRep = await realtimeProbe('traffic_reports');
    const keys = rtRep.got.map((g) => Object.keys(g?.record ?? {}).sort().join(','));
    ok('T-RT-BASE before M2: traffic_reports payload DOES include user_id (problem confirmed)', rtRep.joined && keys.some((k) => k.includes('user_id')), `joined=${rtRep.joined}, events=${rtRep.got.length}, has user_id=${keys.some((k) => k.includes('user_id'))}`);
  }
  if (phase === 'rollback') {
    const legacy = await rest('anon', 'traffic_reports?select=id,user_id');
    ok('T-RB-1 after rollback legacy select works', legacy.status === 200 && hasKey(legacy.body, 'user_id'));
    const v = await rest('anon', 'traffic_reports_public?select=*');
    ok('T-RB-1 after rollback new view still works', v.status === 200 && !hasKey(v.body, 'user_id'));
  }
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${phase}: ${results.length - failed.length}/${results.length} passed`);
  fs.writeFileSync(path.join(RESULTS_DIR, `jalango-privacy-results-${phase}.json`), JSON.stringify(results, null, 1));
}
main().catch((e) => { console.error('ERROR', e); process.exit(1); });
