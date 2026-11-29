# Privacy checks (local Supabase only)

`local-check.mjs` checks the P0 privacy fix against a **local** Supabase stack built from
`supabase/migrations`. It refuses any API URL that is not `127.0.0.1`/`localhost`, and it
creates test users and test rows **in the local database only**. Never point it at production.

It tests, as `anon`, user A, user B, an admin (`aal2`) and `service_role`:

- REST: `user_id` not readable, views without `user_id`, `is_mine`;
- RLS through the `security_invoker` views;
- votes: only your own;
- DML: insert, update and delete;
- Storage: new upload paths, and no direct public access after M2;
- Realtime: `report_events` payload;
- rollback.

## Run

1. Start Docker and a local stack: `supabase start` (Postgres 17, as in production).
   - In a container without IPv6, Realtime 2.67 has to be started by hand with its HTTP socket on IPv4.
2. Export the local demo keys, then seed and run a phase:

   ```bash
   eval "$(supabase status -o env | grep -E '^(ANON_KEY|SERVICE_ROLE_KEY|JWT_SECRET)=')"
   export ANON_KEY SERVICE_ROLE_KEY JWT_SECRET
   node scripts/privacy/local-check.mjs seed
   node scripts/privacy/local-check.mjs m1     # after 20261211000000_privacy_m1.sql (this PR)
   node scripts/privacy/local-check.mjs m1rt   # Realtime before M2: shows the old payload carried user_id
   node scripts/privacy/local-check.mjs m2     # after the M2 migration (next PR)
   node scripts/privacy/local-check.mjs rollback
   ```

`psql` must reach the local database at `127.0.0.1:54322`, and `ws` must be installed (`npm i -D ws` or run it from a folder that has it).
