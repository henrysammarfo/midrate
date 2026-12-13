// Plain SQL so the same schema runs on Neon and on the local embedded Postgres.
export const MIGRATION = [
  "create table if not exists users (id serial primary key, wallet text not null unique, created_at timestamptz not null default now())",
  "create table if not exists sessions (token_hash text primary key, user_id integer not null, expires_at timestamptz not null, created_at timestamptz not null default now())",
  "create index if not exists sessions_user on sessions(user_id)",
  "create table if not exists nonces (nonce text primary key, wallet text not null, message text not null, expires_at timestamptz not null, used_at timestamptz)",
  "create table if not exists pairs (code text primary key, mint text not null, decimals integer, issuer text not null, main_pool text, active integer not null default 1)",
  "create table if not exists fair_rates (id serial primary key, code text not null, rate double precision not null, source text not null, fetched_at timestamptz not null)",
  "create table if not exists quotes (id text primary key, pair text not null, size_usd double precision not null, out_amount double precision not null, price_impact double precision, route_label text, fair_out double precision, raw jsonb not null, fetched_at timestamptz not null)",
  "create table if not exists peg_candles (pool text not null, ts bigint not null, open double precision not null, high double precision not null, low double precision not null, close double precision not null, volume double precision not null, primary key (pool, ts))",
  "create table if not exists alerts (id serial primary key, user_id integer not null, pair text not null, threshold_bps integer not null, size_usd double precision not null default 500, created_at timestamptz not null default now(), last_hit_at timestamptz, last_loss_bps double precision, seen_at timestamptz)",
  "create table if not exists swaps (id serial primary key, user_id integer not null, pair text not null, in_amount double precision not null, quoted_out double precision not null, fair_out double precision not null, actual_out double precision not null, signature text not null, created_at timestamptz not null default now())",
  "create unique index if not exists swaps_signature_uq on swaps(signature)",
  "create table if not exists cache (key text primary key, value jsonb not null, fetched_at timestamptz not null)",
  "create table if not exists api_budget (day text not null, source text not null, calls integer not null default 0, primary key (day, source))",
  "create table if not exists swap_attempts (id serial primary key, user_id integer not null, quote_id text not null, pair text not null, in_amount double precision not null, quoted_out double precision not null, fair_out double precision not null, msg_hash text not null, signature text, status text not null default 'built', message text, last_valid_block_height bigint not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now())",
  "create index if not exists swap_attempts_user on swap_attempts(user_id, status)",
  "create index if not exists swap_attempts_sig on swap_attempts(signature)",
];
