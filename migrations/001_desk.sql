create table if not exists postings (
  id text primary key,
  source text not null,
  title text not null,
  company text not null,
  location text not null,
  url text not null,
  description text not null,
  page_text text,
  tags text not null,
  salary text,
  published_at text,
  first_seen_at text not null
);

create table if not exists ranks (
  posting_id text primary key,
  score integer not null,
  band text not null,
  detail_json text not null,
  ranked_at text not null
);

create table if not exists drafts (
  posting_id text primary key,
  status text not null,
  body_json text not null,
  updated_at text not null
);

create table if not exists runs (
  id text primary key,
  started_at text not null,
  finished_at text not null,
  found integer not null,
  ranked integer not null,
  detail_json text not null
);

create table if not exists seen_jobs (
  id text primary key
);

create table if not exists feedback (
  posting_id text primary key,
  decision text not null
);

create table if not exists fetched (
  source text primary key,
  fetched_at text not null
);

create table if not exists preferences (
  id integer primary key,
  body_json text not null
);

create table if not exists schedule (
  id integer primary key,
  body_json text not null
);
