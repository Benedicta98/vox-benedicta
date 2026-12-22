-- The website's own data (Cloudflare D1). Safe to run again: nothing is overwritten.
create table if not exists photos (id text primary key, position integer not null, approved integer not null default 0, doc text not null);
create table if not exists works (id text primary key, position integer not null, published integer not null default 0, revision integer not null default 1, doc text not null);
create table if not exists settings (name text primary key, value text not null, at integer not null);
-- Contact messages and applications for mentorship. Older than a year: deleted (server/messages.js).
create table if not exists messages (
  id text primary key, request text unique, kind text not null check (kind in ('contact', 'application')), reference text not null, at integer not null, lang text not null,
  name text not null, email text not null, topic text not null default '', partner text not null default '', body text not null, experience text not null default '', organ text not null default '',
  status text not null default 'new' check (status in ('new', 'invited', 'closed'))
);
create index if not exists messages_at on messages (at);
-- How often somebody knocked; the address is only kept as a keyed hash, for at most a day.
create table if not exists throttle (who text primary key, since integer not null, count integer not null);
