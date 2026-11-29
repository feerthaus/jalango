// P1 privacy, one-off: move old listing photos (<user_id>/<file>.jpg) to
// listing/<listing_id>/<uuid>.jpg. Service role inside Supabase; callable only
// with the run token (its SHA-256 is below; the token itself is not in the repo).
// Answers counts only, never a path. After the run it is redeployed as disabled.
//   POST ?mode=dry      count what would move
//   POST ?mode=copy     copy each file, then point the row at the copy (old files kept)
//   POST ?mode=cleanup  remove old files whose copy is in place and served
import { createClient } from 'jsr:@supabase/supabase-js@2';

const TOKEN_SHA256 = '8da5135eaeebe527d8a776f72612af88450ef314a14f985b5aa13bd5dddb5e6f';
const BUCKET = 'listing-photos';

async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method !== 'POST' || (await sha256(req.headers.get('x-run-token') ?? '')) !== TOKEN_SHA256) {
    return new Response('Not found', { status: 404 });
  }
  const mode = new URL(req.url).searchParams.get('mode') ?? 'dry';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const out = { mode, total: 0, moved: 0, cleaned: 0, failed: 0 };

  if (mode === 'cleanup') {
    const { data: rows, error } = await sb.from('media_relocations').select('photo_id,old_path,new_path').is('old_removed_at', null);
    if (error) return Response.json({ ...out, error: 'read' }, { status: 500 });
    out.total = rows.length;
    for (const r of rows) {
      // the copy must still be there and readable before the old file goes
      const { data: blob } = await sb.storage.from(BUCKET).download(r.new_path);
      if (!blob || blob.size === 0) { out.failed++; continue; }
      const { error: e } = await sb.storage.from(BUCKET).remove([r.old_path]);
      if (e) { out.failed++; continue; }
      await sb.rpc('mark_relocation_cleaned', { p_id: r.photo_id });
      out.cleaned++;
    }
    return Response.json(out);
  }

  const { data: photos, error } = await sb.from('listing_photos').select('id,listing_id,path');
  if (error) return Response.json({ ...out, error: 'read' }, { status: 500 });
  const old = photos.filter((p) => !p.path.startsWith('listing/'));
  out.total = old.length;
  if (mode !== 'copy') return Response.json(out);
  for (const p of old) {
    const target = `listing/${p.listing_id}/${crypto.randomUUID()}.jpg`;
    const { error: ce } = await sb.storage.from(BUCKET).copy(p.path, target);
    if (ce) { out.failed++; continue; }
    const { data: ok, error: re } = await sb.rpc('relocate_listing_photo', { p_id: p.id, p_new_path: target });
    if (re || ok !== true) { await sb.storage.from(BUCKET).remove([target]); out.failed++; continue; }
    out.moved++;
  }
  return Response.json(out);
});
