-- AiWay server schema (Postgres). It mirrors the browser store in js/store.js (IndexedDB "AiWayData")
-- so the later server sync (roadmap phase 4) can move rows one-to-one, with no reshaping.
-- Browser store            → table
--   kv['settings']         → settings
--   kv['secrets']          → secrets (encrypted at rest, never sent back to the browser in full)
--   chats                  → conversations
--   messages (chatId#seq)  → messages (conversation_id, seq)
--   AiWayAttach.a          → attachments
--   TradeChatLocalDB.memories → memories

create table users (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now()
);

create table settings (
  user_id     uuid primary key references users(id) on delete cascade,
  data        jsonb not null,            -- everything in S except chats and secrets; includes chatOrder
  updated_at  timestamptz not null default now()
);

create table secrets (
  user_id     uuid not null references users(id) on delete cascade,
  path        text not null,             -- e.g. 'providers#openrouter.key', 'jina.key'
  ciphertext  bytea not null,            -- encrypted with a per-user key; plaintext never stored
  updated_at  timestamptz not null default now(),
  primary key (user_id, path)
);

create table conversations (
  id          text not null,             -- the browser's chat id, kept so merges by id work both ways
  user_id     uuid not null references users(id) on delete cascade,
  data        jsonb not null,            -- chat fields without msgs (title, mode, pinned, ...)
  position    integer not null default 0,
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,               -- soft delete so other devices learn about it
  primary key (user_id, id)
);

create table messages (
  user_id          uuid not null,
  conversation_id  text not null,
  seq              integer not null,     -- 0-based order inside the chat; matches chatId#000123 in the browser
  data             jsonb not null,       -- role, content, acts, reqs, files (attachment refs only)
  updated_at       timestamptz not null default now(),
  primary key (user_id, conversation_id, seq),
  foreign key (user_id, conversation_id) references conversations(user_id, id) on delete cascade
);
create index messages_updated on messages (user_id, updated_at);

create table attachments (
  id          text not null,             -- the ref stored in a message's files[].ref
  user_id     uuid not null references users(id) on delete cascade,
  data        text not null,             -- extracted text or data URL; large binaries go to object storage later
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create table memories (
  id          text not null,
  user_id     uuid not null references users(id) on delete cascade,
  text        text not null check (length(text) <= 400),
  topic       text not null default '',
  kind        text not null check (kind in ('preference','fact','episode','procedure')),
  explicit    boolean not null default false,
  used        integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

-- Every table is per user: enable row level security when this runs on Supabase.
alter table settings      enable row level security;
alter table secrets       enable row level security;
alter table conversations enable row level security;
alter table messages      enable row level security;
alter table attachments   enable row level security;
alter table memories      enable row level security;
