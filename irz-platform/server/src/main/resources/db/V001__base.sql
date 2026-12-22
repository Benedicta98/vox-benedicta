-- IRZ platform, first schema. Every row that says something about a learner carries learner_id,
-- and row level security (end of the file) ties it to the person asking.

-- ---------------------------------------------------------------- people and access

create table users (
  id              bigint generated always as identity primary key,
  email           text not null,
  name            text not null,
  password_hash   text not null,
  role            text not null check (role in ('TEACHER', 'STUDENT', 'SOLO')),
  is_admin        boolean not null default false,
  status          text not null default 'ACTIVE' check (status in ('ACTIVE', 'PAUSED')),
  prefs           jsonb not null default '{}',
  time_zone       text not null default 'Europe/Budapest',
  consent_version text not null,
  consent_at      timestamptz not null,
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz
);
create unique index users_email on users (lower(email));

create table sessions (
  token_hash   bytea primary key,
  user_id      bigint not null references users on delete cascade,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  expires_at   timestamptz not null,
  device       text not null default ''
);
create index sessions_user on sessions (user_id);

-- One link, one use, one person. JOIN: a new learner; RESET: a new password.
create table invitations (
  id          bigint generated always as identity primary key,
  token_hash  bytea not null unique,
  kind        text not null check (kind in ('JOIN', 'RESET')),
  created_by  bigint references users on delete cascade,
  user_id     bigint references users on delete cascade,
  name        text not null default '',
  email       text not null default '',
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  check (kind <> 'RESET' or user_id is not null)
);

-- Who teaches whom. Many to many, so further teachers need no new model.
create table teaching (
  teacher_id bigint not null references users on delete cascade,
  student_id bigint not null references users on delete cascade,
  status     text not null default 'ACTIVE' check (status in ('ACTIVE', 'ENDED')),
  since      timestamptz not null default now(),
  seen_at    timestamptz not null default now(),
  primary key (teacher_id, student_id),
  check (teacher_id <> student_id)
);
create index teaching_student on teaching (student_id);

create table throttle (
  key          text primary key,
  hits         int not null,
  window_start timestamptz not null
);

create table audit_log (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  actor_id bigint references users on delete set null,
  action   text not null,
  target   text not null default ''
);
create index audit_at on audit_log (at);

-- What a user may use beyond the basics, and until when. A payment system will write here later.
create table entitlements (
  user_id bigint not null references users on delete cascade,
  feature text not null,
  source  text not null default 'TEACHER',
  until   timestamptz,
  primary key (user_id, feature)
);

create table ai_usage (
  id            bigint generated always as identity primary key,
  at            timestamptz not null default now(),
  user_id       bigint references users on delete set null,
  task          text not null,
  provider      text not null,
  model         text not null,
  input_tokens  int not null default 0,
  output_tokens int not null default 0,
  cost_micros   bigint not null default 0,
  outcome       text not null
);
create index ai_usage_at on ai_usage (at);

-- ---------------------------------------------------------------- the learner's world

create table learner_profiles (
  learner_id     bigint primary key references users on delete cascade,
  instrument     text not null default '',
  aims           text not null default '',
  weekly_minutes int not null default 150 check (weekly_minutes between 0 and 6000),
  -- where the learner stands from the four perspectives, 1..10; set by the teacher or the learner
  play           int not null default 3 check (play between 1 and 10),
  compose        int not null default 1 check (compose between 1 and 10),
  improvise      int not null default 1 check (improvise between 1 and 10),
  listen         int not null default 2 check (listen between 1 and 10),
  updated_at     timestamptz not null default now()
);

create table works (
  id             bigint generated always as identity primary key,
  learner_id     bigint not null references users on delete cascade,
  composer       text not null default '',
  title          text not null,
  movement       text not null default '',
  catalogue      text not null default '',
  key_name       text not null default '',
  total_bars     int not null check (total_bars between 1 and 5000),
  bars           text not null,
  bar_max        text not null,
  transitions    text not null,
  transition_max text not null,
  tempo          int,
  difficulty     int check (difficulty between 1 and 10),
  era            text,
  category       text not null default 'ACTIVE',
  phase          text,
  note           text not null default '',
  source_url     text,
  favorite       boolean not null default false,
  archived       boolean not null default false,
  position       int not null default 0,
  last_bar       int not null default 0,
  -- the library work this one was handed over from
  origin_id      bigint,
  import_key     text,
  created_by     bigint references users on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  last_practiced_at timestamptz,
  completed_at   timestamptz,
  unique (id, learner_id),
  unique (learner_id, import_key)
);
create index works_learner on works (learner_id);

create table work_levels (
  id          bigint generated always as identity primary key,
  learner_id  bigint not null,
  work_id     bigint not null,
  position    int not null default 0,
  name        text not null,
  description text not null default '',
  created_at  timestamptz not null default now(),
  foreign key (work_id, learner_id) references works (id, learner_id) on delete cascade,
  unique (id, work_id)
);
create index work_levels_work on work_levels (work_id);

create table work_sections (
  id         bigint generated always as identity primary key,
  learner_id bigint not null,
  work_id    bigint not null,
  name       text not null,
  start_bar  int not null check (start_bar >= 0),
  end_bar    int not null check (end_bar >= start_bar),
  note       text not null default '',
  foreign key (work_id, learner_id) references works (id, learner_id) on delete cascade
);
create index work_sections_work on work_sections (work_id);

-- A musical idea that can travel between works.
create table knowledge (
  id          bigint generated always as identity primary key,
  learner_id  bigint not null references users on delete cascade,
  type        text not null,
  name        text not null,
  pattern     text not null default '',
  description text not null default '',
  created_at  timestamptz not null default now(),
  unique (id, learner_id)
);
create index knowledge_learner on knowledge (learner_id);

-- A thread: one idea in one work, followed through the four perspectives.
create table threads (
  id           bigint generated always as identity primary key,
  learner_id   bigint not null,
  work_id      bigint not null,
  title        text not null,
  idea         text not null default '',
  knowledge_id bigint references knowledge on delete set null,
  start_bar    int,
  end_bar      int,
  status       text not null default 'OPEN' check (status in ('OPEN', 'RESTING', 'DONE')),
  origin       text not null default 'TEACHER' check (origin in ('TEACHER', 'SELF', 'SUGGESTED', 'AI')),
  -- false: the teacher is still working on it; the learner does not see it yet
  visible      boolean not null default true,
  position     int not null default 0,
  created_by   bigint references users on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  foreign key (work_id, learner_id) references works (id, learner_id) on delete cascade,
  unique (id, learner_id)
);
create index threads_work on threads (work_id);
create index threads_learner on threads (learner_id);

-- Files live in the blob store under a random name; nothing reaches them without a row that is
-- visible to the person asking.
create table files (
  id            uuid primary key,
  uploaded_by   bigint references users on delete set null,
  sha256        bytea not null,
  size_bytes    bigint not null,
  format        text not null,
  mime          text not null,
  original_name text not null default '',
  created_at    timestamptz not null default now()
);

create table materials (
  id           bigint generated always as identity primary key,
  learner_id   bigint not null references users on delete cascade,
  work_id      bigint,
  level_id     bigint references work_levels on delete set null,
  role         text not null,
  format       text not null,
  perspective  text,
  title        text not null,
  note         text not null default '',
  file_id      uuid references files,
  body         text,
  url          text,
  source       text not null default '',
  length       bigint,
  -- only the learner sees it
  private      boolean not null default false,
  -- may be kept on the device and saved
  keepable     boolean not null default false,
  position     int not null default 0,
  created_by   bigint references users on delete set null,
  created_at   timestamptz not null default now(),
  foreign key (work_id, learner_id) references works (id, learner_id) on delete cascade
);
create index materials_learner on materials (learner_id);
create index materials_file on materials (file_id);

create table anchors (
  learner_id  bigint not null references users on delete cascade,
  material_id bigint not null references materials on delete cascade,
  bar         int not null check (bar >= 0),
  value       bigint not null check (value >= 0),
  primary key (material_id, bar)
);

create table steps (
  id          bigint generated always as identity primary key,
  learner_id  bigint not null,
  thread_id   bigint not null,
  perspective text not null check (perspective in ('PLAY', 'COMPOSE', 'IMPROVISE', 'LISTEN')),
  kind        text,
  title       text not null,
  body        text not null default '',
  level_id    bigint references work_levels on delete set null,
  material_id bigint references materials on delete set null,
  start_bar   int,
  end_bar     int,
  minutes     int not null default 10 check (minutes between 1 and 240),
  position    int not null default 0,
  status      text not null default 'OPEN' check (status in ('OPEN', 'DOING', 'DONE', 'ASIDE')),
  updated_at  timestamptz not null default now(),
  done_at     timestamptz,
  foreign key (thread_id, learner_id) references threads (id, learner_id) on delete cascade
);
create index steps_thread on steps (thread_id);
create index steps_learner on steps (learner_id);

-- What happened. client_key makes a repeated send of the same entry harmless (offline, autosave).
create table journal (
  id          bigint generated always as identity primary key,
  learner_id  bigint not null references users on delete cascade,
  client_key  text not null,
  work_id     bigint references works on delete set null,
  work_title  text not null default '',
  step_id     bigint references steps on delete set null,
  step_title  text not null default '',
  kind        text,
  perspective text,
  at          timestamptz not null default now(),
  day         date not null,
  minutes     int not null default 0 check (minutes between 0 and 1440),
  start_bar   int,
  end_bar     int,
  -- 1 hard .. 4 by itself; null: not said
  feel        int check (feel between 1 and 4),
  note        text not null default '',
  discovery   text not null default '',
  correct     int,
  total       int,
  private     boolean not null default false,
  draft       boolean not null default false,
  updated_at  timestamptz not null default now(),
  unique (learner_id, client_key)
);
create index journal_learner on journal (learner_id, at desc);

-- A statement about one side of knowing a work, always with who says it.
create table evidence (
  id          bigint generated always as identity primary key,
  learner_id  bigint not null,
  work_id     bigint not null,
  dimension   text not null,
  stage       int not null check (stage between 1 and 4),
  source      text not null check (source in ('SELF', 'RECORDED', 'TEACHER')),
  material_id bigint references materials on delete set null,
  said_by     bigint references users on delete set null,
  at          timestamptz not null default now(),
  day         date not null,
  note        text not null default '',
  foreign key (work_id, learner_id) references works (id, learner_id) on delete cascade
);
create index evidence_work on evidence (work_id);
create index evidence_learner on evidence (learner_id);

create table creations (
  id          bigint generated always as identity primary key,
  learner_id  bigint not null references users on delete cascade,
  kind        text not null,
  title       text not null,
  work_id     bigint references works on delete set null,
  material_id bigint references materials on delete set null,
  note        text not null default '',
  day         date not null,
  created_at  timestamptz not null default now(),
  unique (id, learner_id)
);
create index creations_learner on creations (learner_id);

create table knowledge_links (
  id           bigint generated always as identity primary key,
  learner_id   bigint not null,
  knowledge_id bigint not null,
  work_id      bigint,
  creation_id  bigint,
  role         text not null check (role in ('MET', 'HEARD', 'APPLIED')),
  start_bar    int,
  end_bar      int,
  note         text not null default '',
  day          date not null,
  created_at   timestamptz not null default now(),
  foreign key (knowledge_id, learner_id) references knowledge (id, learner_id) on delete cascade,
  foreign key (work_id, learner_id) references works (id, learner_id) on delete cascade,
  foreign key (creation_id, learner_id) references creations (id, learner_id) on delete cascade,
  check (work_id is not null or creation_id is not null)
);
create index knowledge_links_learner on knowledge_links (learner_id);

create table goals (
  id          bigint generated always as identity primary key,
  learner_id  bigint not null references users on delete cascade,
  span        text not null check (span in ('DAY', 'WEEK', 'LONG')),
  title       text not null,
  note        text not null default '',
  work_id     bigint references works on delete set null,
  perspective text,
  target_day  date,
  status      text not null default 'OPEN' check (status in ('OPEN', 'DONE', 'LET_GO')),
  created_by  bigint references users on delete set null,
  created_at  timestamptz not null default now(),
  closed_at   timestamptz
);
create index goals_learner on goals (learner_id);

-- One conversation per learner and teacher; any message may point at a musical place.
create table messages (
  id          bigint generated always as identity primary key,
  learner_id  bigint not null references users on delete cascade,
  teacher_id  bigint not null references users on delete cascade,
  author_id   bigint not null references users on delete cascade,
  client_key  text not null,
  kind        text not null check (kind in ('NOTE', 'QUESTION', 'FEEDBACK')),
  body        text not null default '',
  file_id     uuid references files,
  work_id     bigint references works on delete set null,
  step_id     bigint references steps on delete set null,
  journal_id  bigint references journal on delete set null,
  material_id bigint references materials on delete set null,
  at_ms       bigint,
  start_bar   int,
  end_bar     int,
  reply_to    bigint references messages on delete set null,
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  resolved_at timestamptz,
  unique (author_id, client_key)
);
create index messages_talk on messages (learner_id, teacher_id, created_at desc);

-- The teacher's own working notes about a learner.
create table teacher_notes (
  teacher_id bigint not null references users on delete cascade,
  learner_id bigint not null references users on delete cascade,
  body       text not null default '',
  updated_at timestamptz not null default now(),
  primary key (teacher_id, learner_id)
);

-- ---------------------------------------------------------------- row level security

-- Who is asking is set for the length of one transaction; see Db.kt.
create function irz_me() returns bigint language sql stable
  as $$ select nullif(current_setting('app.user_id', true), '')::bigint $$;

-- Sign-in, migrations and maintenance. Never true for the restricted role.
create function irz_system() returns boolean language sql stable
  as $$ select current_setting('app.system', true) = 'on' and current_user <> 'irz_app' $$;

create function irz_sees(learner bigint) returns boolean language sql stable security definer set search_path = public
  as $$ select learner = irz_me() or exists (
    select 1 from teaching t where t.student_id = learner and t.teacher_id = irz_me() and t.status = 'ACTIVE') $$;

do $$
declare t text;
begin
  foreach t in array array['learner_profiles', 'works', 'work_levels', 'work_sections', 'knowledge',
                           'anchors', 'evidence', 'creations', 'knowledge_links', 'goals'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy %I on %I using (irz_system() or irz_sees(learner_id)) with check (irz_system() or irz_sees(learner_id))', t || '_seen', t);
  end loop;
  foreach t in array array['threads', 'steps', 'materials', 'journal', 'messages', 'teacher_notes'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
  end loop;
end $$;

create policy threads_seen on threads
  using (irz_system() or (irz_sees(learner_id) and (visible or learner_id <> irz_me() or created_by = irz_me())))
  with check (irz_system() or irz_sees(learner_id));
create policy steps_seen on steps
  using (irz_system() or (irz_sees(learner_id) and exists (select 1 from threads t where t.id = thread_id)))
  with check (irz_system() or irz_sees(learner_id));
create policy materials_seen on materials
  using (irz_system() or (irz_sees(learner_id) and (not private or learner_id = irz_me())))
  with check (irz_system() or irz_sees(learner_id));
create policy journal_seen on journal
  using (irz_system() or learner_id = irz_me() or (irz_sees(learner_id) and not private and not draft))
  with check (irz_system() or learner_id = irz_me());
create policy messages_seen on messages
  using (irz_system() or learner_id = irz_me() or (teacher_id = irz_me() and irz_sees(learner_id)))
  with check (irz_system() or (author_id = irz_me() and (learner_id = irz_me() or teacher_id = irz_me()) and irz_sees(learner_id))
              or learner_id = irz_me() or teacher_id = irz_me());
create policy teacher_notes_seen on teacher_notes
  using (irz_system() or (teacher_id = irz_me() and irz_sees(learner_id)))
  with check (irz_system() or (teacher_id = irz_me() and irz_sees(learner_id)));

alter table users enable row level security;
alter table users force row level security;
create policy users_seen on users
  using (irz_system() or irz_sees(id) or id in (select t.teacher_id from teaching t where t.student_id = irz_me()))
  with check (irz_system() or id = irz_me());
alter table teaching enable row level security;
alter table teaching force row level security;
create policy teaching_seen on teaching
  using (irz_system() or teacher_id = irz_me() or student_id = irz_me())
  with check (irz_system() or teacher_id = irz_me());
alter table files enable row level security;
alter table files force row level security;
-- A file is as visible as the material or the message that carries it.
create policy files_seen on files
  using (irz_system() or uploaded_by = irz_me()
         or exists (select 1 from materials m where m.file_id = files.id) or exists (select 1 from messages m where m.file_id = files.id))
  with check (irz_system() or uploaded_by = irz_me());
