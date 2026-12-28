-- ============================================================
-- 빛의 왕국 1단계: 새 테이블 만들기
-- * 새 테이블은 모두 lk_ 로 시작한다. 기존 테이블은 건드리지 않는다.
-- * RLS를 켜고 정책을 만들지 않는다 → 서버(secret 키)만 접근할 수 있다.
-- * Supabase SQL Editor에 전부 붙여넣고 Run. 중간에 실패하면 아무것도 바뀌지 않는다.
-- ============================================================
begin;

create table lk_churches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  code text not null unique check (code ~ '^[a-z0-9]{3,20}$'),
  tz text not null default 'Asia/Seoul',
  stage int not null default 0 check (stage between 0 and 10),
  created_at timestamptz not null default now()
);

create table lk_teachers (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references lk_churches on delete cascade,
  name text not null,
  login_id text not null,
  password_hash text not null,
  is_owner boolean not null default false,
  created_at timestamptz not null default now(),
  unique (church_id, login_id)
);

-- 부모 코드 하나를 형제자매가 같이 쓴다. 부모 코드는 6자리, 아이 코드는 4자리라 서로 겹치지 않는다.
create table lk_guardians (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references lk_churches on delete cascade,
  code text not null check (code ~ '^[0-9]{6}$'),
  unique (church_id, code)
);

create table lk_kids (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references lk_churches on delete cascade,
  guardian_id uuid not null references lk_guardians,
  name text not null check (char_length(name) between 1 and 12),
  code text not null check (code ~ '^[0-9]{4}$'),
  job text check (job in ('knight','archer','healer')),            -- 고르기 전이면 null
  look jsonb not null default '{"skin":0,"hair":0,"hc":0,"eye":0}',
  gear jsonb not null default '{"hat":0,"body":0,"shd":0,"cape":0,"foot":0}',
  weapons jsonb not null default '{"knight":1,"archer":3,"healer":4}', -- 직업마다 들고 있는 무기
  own jsonb not null default '{"hat":[0],"body":[0],"shd":[0],"cape":[0],"foot":[0],"wep":[1,3,4]}',
  skills jsonb not null default '{"knight":1,"archer":1,"healer":1}',  -- 직업마다 따로 쌓이는 기술 단계
  start_xp int not null default 0 check (start_xp >= 0),
  teacher_guardian boolean not null default false,
  created_at timestamptz not null default now(),
  unique (church_id, code)
);
create index on lk_kids (guardian_id);

create table lk_quests (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references lk_churches on delete cascade,
  kid_id uuid not null references lk_kids on delete cascade,
  kind text not null check (kind in ('qt','verse')),
  day date not null,
  week date not null,                 -- 그 주의 주일
  ref text not null default '',       -- 암송 장절
  body text not null default '',      -- QT 한 줄
  status text not null default 'wait' check (status in ('wait','ok','again')),
  cheer text not null default '',
  reviewed_by text check (reviewed_by in ('parent','teacher')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index lk_quests_qt on lk_quests (kid_id, day) where kind = 'qt';
create unique index lk_quests_verse on lk_quests (kid_id, week, ref) where kind = 'verse';
create index on lk_quests (church_id, status);

create table lk_attendance (
  church_id uuid not null references lk_churches on delete cascade,
  kid_id uuid not null references lk_kids on delete cascade,
  sunday date not null,
  primary key (kid_id, sunday)
);
create index on lk_attendance (church_id, sunday);

-- 빛의 조각 원장. 잔액과 경험치는 모두 여기서 계산한다. (kid, kind, ref)가 같으면 두 번 기록되지 않는다.
create table lk_ledger (
  id bigint generated always as identity primary key,
  church_id uuid not null references lk_churches on delete cascade,
  kid_id uuid not null references lk_kids on delete cascade,
  amount int not null check (amount <> 0),
  kind text not null check (kind in ('qt','verse','attendance','boss','shop','skill')),
  ref text not null,
  created_at timestamptz not null default now(),
  unique (kid_id, kind, ref)
);

create table lk_weekly (
  church_id uuid not null references lk_churches on delete cascade,
  week date not null,
  data jsonb not null,
  primary key (church_id, week)
);

create table lk_battles (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references lk_churches on delete cascade,
  stage int not null check (stage between 0 and 9),
  kid_ids uuid[] not null,
  state jsonb not null,
  status text not null default 'active' check (status in ('active','won','ended')),
  created_at timestamptz not null default now()
);
create unique index lk_battles_active on lk_battles (church_id) where status = 'active';

create table lk_attempts (
  key text primary key,
  tries int not null,
  since timestamptz not null default now()
);

create view lk_totals with (security_invoker = true) as
select k.id as kid_id, k.church_id,
  coalesce((select sum(amount) from lk_ledger l where l.kid_id = k.id), 0)::int as gems,
  coalesce((select sum(amount) from lk_ledger l where l.kid_id = k.id and amount > 0), 0)::int as earned,
  (select count(distinct day) from lk_quests q where q.kid_id = k.id and q.status = 'ok')::int as days
from lk_kids k;

-- ---------- 함수: 여러 단계를 한 번에(원자적으로) 처리 ----------

-- 시도 횟수 제한. 확인 전에 먼저 횟수를 올리므로 동시에 여러 번 보내도 뚫리지 않는다. 허용되면 true.
create function lk_try(p_key text, p_max int, p_minutes int) returns boolean
language plpgsql set search_path = public as $$
declare n int;
begin
  insert into lk_attempts as a (key, tries) values (p_key, 1)
  on conflict (key) do update set
    tries = case when a.since < now() - make_interval(mins => p_minutes) then 1 else a.tries + 1 end,
    since = case when a.since < now() - make_interval(mins => p_minutes) then now() else a.since end
  returning tries into n;
  return n <= p_max;
end $$;

-- 퀘스트 보내기. 결과: ok | done(이미 보냄) | full(이번 주 암송 3절 끝)
create function lk_send_quest(p_kid uuid, p_kind text, p_day date, p_week date, p_ref text, p_body text) returns text
language plpgsql set search_path = public as $$
declare k lk_kids; q lk_quests;
begin
  select * into strict k from lk_kids where id = p_kid for update;
  if p_kind = 'qt' then
    select * into q from lk_quests where kid_id = p_kid and kind = 'qt' and day = p_day;
  else
    select * into q from lk_quests where kid_id = p_kid and kind = 'verse' and week = p_week and ref = p_ref;
  end if;
  if q.id is not null and q.status <> 'again' then return 'done'; end if;
  if p_kind = 'verse' and (select count(*) from lk_quests where kid_id = p_kid and kind = 'verse' and week = p_week and status <> 'again') >= 3 then
    return 'full';
  end if;
  if q.id is not null then
    update lk_quests set status = 'wait', body = p_body, day = p_day, reviewed_by = null, reviewed_at = null, created_at = now() where id = q.id;
  else
    insert into lk_quests (church_id, kid_id, kind, day, week, ref, body) values (k.church_id, p_kid, p_kind, p_day, p_week, p_ref, p_body);
  end if;
  return 'ok';
end $$;

-- 승인 또는 다시. 기다리는 퀘스트만 처리하므로 부모와 선생님이 동시에 눌러도 한 번만 적립된다.
create function lk_review(p_quest uuid, p_ok boolean, p_cheer text, p_by text) returns int
language plpgsql set search_path = public as $$
declare q lk_quests; g int;
begin
  update lk_quests set status = case when p_ok then 'ok' else 'again' end, cheer = p_cheer, reviewed_by = p_by, reviewed_at = now()
  where id = p_quest and status = 'wait' returning * into q;
  if q.id is null then return -1; end if;
  if not p_ok then return 0; end if;
  g := case q.kind when 'qt' then 10 else 20 end;
  insert into lk_ledger (church_id, kid_id, amount, kind, ref) values (q.church_id, q.kid_id, g, q.kind, q.id::text);
  return g;
end $$;

create function lk_attend(p_kid uuid, p_sunday date, p_on boolean) returns void
language plpgsql set search_path = public as $$
declare k lk_kids;
begin
  select * into strict k from lk_kids where id = p_kid for update;
  if p_on then
    insert into lk_attendance values (k.church_id, p_kid, p_sunday) on conflict do nothing;
    insert into lk_ledger (church_id, kid_id, amount, kind, ref) values (k.church_id, p_kid, 30, 'attendance', p_sunday::text) on conflict do nothing;
  else
    delete from lk_attendance where kid_id = p_kid and sunday = p_sunday;
    delete from lk_ledger where kid_id = p_kid and kind = 'attendance' and ref = p_sunday::text;
  end if;
end $$;

-- 장비 사기. 가격은 서버 코드가 정한다. 결과: ok | own | poor
create function lk_buy(p_kid uuid, p_slot text, p_item int, p_cost int) returns text
language plpgsql set search_path = public as $$
declare k lk_kids;
begin
  select * into strict k from lk_kids where id = p_kid for update;
  if k.own -> p_slot @> to_jsonb(p_item) then return 'own'; end if;
  if (select coalesce(sum(amount), 0) from lk_ledger where kid_id = p_kid) < p_cost then return 'poor'; end if;
  insert into lk_ledger (church_id, kid_id, amount, kind, ref) values (k.church_id, p_kid, -p_cost, 'shop', p_slot || ':' || p_item);
  update lk_kids set own = jsonb_set(own, array[p_slot], (own -> p_slot) || to_jsonb(p_item)) where id = p_kid;
  return 'ok';
end $$;

-- 직업별 기술 올리기. p_to는 지금 단계 + 1이어야 한다. 결과: ok | stale | poor
create function lk_skill_up(p_kid uuid, p_job text, p_to int, p_cost int) returns text
language plpgsql set search_path = public as $$
declare k lk_kids;
begin
  select * into strict k from lk_kids where id = p_kid for update;
  if (k.skills ->> p_job)::int + 1 <> p_to or p_to > 5 then return 'stale'; end if;
  if (select coalesce(sum(amount), 0) from lk_ledger where kid_id = p_kid) < p_cost then return 'poor'; end if;
  insert into lk_ledger (church_id, kid_id, amount, kind, ref) values (k.church_id, p_kid, -p_cost, 'skill', p_job || ':' || p_to);
  update lk_kids set skills = jsonb_set(skills, array[p_job], to_jsonb(p_to)) where id = p_kid;
  return 'ok';
end $$;

-- 보스전 승리 보상. 같은 전투로 두 번 받을 수 없다. 받은 양을 돌려준다(-1이면 이미 끝난 전투).
create function lk_win(p_battle uuid) returns int
language plpgsql set search_path = public as $$
declare b lk_battles; s int; g int;
begin
  update lk_battles set status = 'won' where id = p_battle and status = 'active' returning * into b;
  if b.id is null then return -1; end if;
  select stage into s from lk_churches where id = b.church_id for update;
  g := case when b.stage >= s then 50 else 20 end;
  if b.stage >= s then update lk_churches set stage = b.stage + 1 where id = b.church_id; end if;
  insert into lk_ledger (church_id, kid_id, amount, kind, ref)
    select b.church_id, k.id, g, 'boss', b.id::text from lk_kids k where k.id = any (b.kid_ids) and k.church_id = b.church_id;
  return g;
end $$;

-- ---------- 잠그기 ----------
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' and tablename like 'lk\_%' loop
    execute format('alter table public.%I enable row level security', r.tablename);
    execute format('revoke all on public.%I from anon, authenticated', r.tablename);
    execute format('grant all on public.%I to service_role', r.tablename);
  end loop;
  revoke all on public.lk_totals from anon, authenticated;
  grant select on public.lk_totals to service_role;
  for r in select oid::regprocedure as f from pg_proc where pronamespace = 'public'::regnamespace and proname like 'lk\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', r.f);
    execute format('grant execute on function %s to service_role', r.f);
  end loop;
end $$;

commit;

-- 확인: 모두 rowsecurity = true 로 10줄이 나오면 성공
select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename like 'lk\_%' order by 1;
