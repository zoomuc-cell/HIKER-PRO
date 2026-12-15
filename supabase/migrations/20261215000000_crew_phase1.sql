-- HIKER PRO 크루 기능 1단계 (크루·초대·일정·참석·함께 기록·게시판·신고·차단)
--
-- 원칙
-- - 모든 테이블은 행 단위 보안(RLS)을 켠다. "그 크루의 승인된 멤버"만 읽고 쓴다.
-- - 여러 행을 함께 바꿔야 하는 일(크루 만들기, 초대 코드로 가입, 승인, 참석 응답)은
--   security definer 함수(RPC)로만 한다. 앱은 테이블에 직접 넣지 않는다.
-- - 개인 활동 기록 원본은 폰에만 있다. 여기에는 사용자가 "크루에 올리기"를 누른 요약만 온다.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- 테이블

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 20),
  avatar_path text,
  region text check (char_length(region) <= 40),
  created_at timestamptz not null default now()
);

create table public.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 30),
  kind text not null check (kind in ('hiking', 'running', 'cycling', 'walking', 'building', 'mixed')),
  region text check (char_length(region) <= 40),
  intro text check (char_length(intro) <= 500),
  photo_path text,
  join_policy text not null default 'approval' check (join_policy in ('invite', 'approval', 'open')),
  is_public boolean not null default false,
  open_chat_url text check (open_chat_url is null or open_chat_url like 'https://open.kakao.com/%'),
  tier text not null default 'free' check (tier in ('free', 'premium')),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.crew_members (
  crew_id uuid not null references public.crews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('leader', 'staff', 'member')),
  status text not null default 'active' check (status in ('pending', 'active', 'banned')),
  joined_at timestamptz not null default now(),
  primary key (crew_id, user_id)
);
create index crew_members_user_idx on public.crew_members (user_id);

create table public.crew_invites (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  crew_id uuid not null references public.crews (id) on delete cascade,
  created_by uuid not null references auth.users (id),
  expires_at timestamptz not null,
  uses_left int not null check (uses_left >= 0),
  created_at timestamptz not null default now()
);

create table public.crew_events (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  starts_at timestamptz not null,
  ends_at timestamptz,
  meet_place text check (char_length(meet_place) <= 80),
  meet_lat double precision,
  meet_lng double precision,
  course jsonb,                       -- 등산계획 화면의 계획 데이터 (SharedPlanData)
  difficulty text check (difficulty in ('easy', 'normal', 'hard')),
  capacity int check (capacity is null or capacity between 1 and 300),
  fee_note text check (char_length(fee_note) <= 200),
  canceled boolean not null default false,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);
create index crew_events_crew_time_idx on public.crew_events (crew_id, starts_at);

create table public.event_rsvps (
  event_id uuid not null references public.crew_events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  answer text not null check (answer in ('going', 'not_going', 'maybe', 'waitlist')),
  fee_paid boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table public.crew_activities (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews (id) on delete cascade,
  event_id uuid references public.crew_events (id) on delete set null,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('hiking', 'running', 'cycling', 'walking', 'building')),
  distance_m int not null check (distance_m >= 0),
  duration_s int not null check (duration_s >= 0),
  ascent_m int check (ascent_m >= 0),
  route jsonb,                        -- 선택. 앱이 출발·도착 가리기를 적용한 뒤 보낸다
  started_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index crew_activities_event_idx on public.crew_activities (event_id);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'review' check (kind in ('notice', 'review')),
  body text not null check (char_length(body) between 1 and 2000),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 10),
  activity_id uuid references public.crew_activities (id) on delete set null,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index posts_crew_time_idx on public.posts (crew_id, created_at desc);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index comments_post_idx on public.comments (post_id, created_at);

create table public.reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  crew_id uuid references public.crews (id) on delete set null,
  target_type text not null check (target_type in ('post', 'comment', 'user', 'crew')),
  target_id uuid not null,
  reason text not null check (reason in ('abuse', 'sexual', 'spam', 'other')),
  detail text check (char_length(detail) <= 500),
  status text not null default 'open' check (status in ('open', 'resolved', 'rejected')),
  created_at timestamptz not null default now()
);

create table public.blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- ---------------------------------------------------------------- 도우미 함수
-- security definer: 정책 안에서 crew_members 를 다시 읽을 때 RLS 가 자기 자신을 부르는 것을 막는다.

create function public.crew_role(p_crew uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from crew_members
  where crew_id = p_crew and user_id = auth.uid() and status = 'active'
$$;

create function public.is_crew_member(p_crew uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.crew_role(p_crew) is not null
$$;

create function public.is_crew_staff(p_crew uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.crew_role(p_crew) in ('leader', 'staff'), false)
$$;

create function public.is_blocked_by_me(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where blocker_id = auth.uid() and blocked_id = p_user)
$$;

create function public.crew_member_limit(p_crew uuid) returns int
language sql stable security definer set search_path = public as $$
  select case tier when 'premium' then 300 else 30 end from crews where id = p_crew
$$;

create function public.crew_active_count(p_crew uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from crew_members where crew_id = p_crew and status = 'active'
$$;

-- ---------------------------------------------------------------- RLS

alter table public.profiles enable row level security;
alter table public.crews enable row level security;
alter table public.crew_members enable row level security;
alter table public.crew_invites enable row level security;
alter table public.crew_events enable row level security;
alter table public.event_rsvps enable row level security;
alter table public.crew_activities enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;

-- 프로필: 나, 그리고 같은 크루 사람(가입 신청 중인 사람 포함)만 본다
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or exists (
    select 1 from crew_members other
    where other.user_id = profiles.id and other.status in ('active', 'pending')
      and public.is_crew_member(other.crew_id)
  )
);
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- 크루: 멤버와 (공개 크루라면) 누구나 소개를 본다. 만들기는 create_crew() 로만.
create policy crews_select on public.crews for select to authenticated using (is_public or public.is_crew_member(id));
create policy crews_update on public.crews for update to authenticated using (public.is_crew_staff(id)) with check (public.is_crew_staff(id));
create policy crews_delete on public.crews for delete to authenticated using (public.crew_role(id) = 'leader');

-- 등급(tier)은 결제 확인 서버만 바꾼다
create function public.crews_guard_tier() returns trigger language plpgsql as $$
begin
  if new.tier is distinct from old.tier and current_user = 'authenticated' then
    raise exception 'tier can only be changed by the billing server';
  end if;
  return new;
end $$;
create trigger crews_guard_tier before update on public.crews for each row execute function public.crews_guard_tier();

-- 멤버 목록: 같은 크루 멤버, 그리고 내 가입 신청 행. 바꾸기는 함수로만. 나가기(내 행 지우기)는 크루장 빼고 가능.
create policy members_select on public.crew_members for select to authenticated using (
  user_id = auth.uid() or public.is_crew_member(crew_id)
);
create policy members_leave on public.crew_members for delete to authenticated using (
  user_id = auth.uid() and role <> 'leader'
);

-- 초대 코드: 운영진만 본다. 만들기는 create_invite(), 쓰기는 join_with_code()
create policy invites_select on public.crew_invites for select to authenticated using (public.is_crew_staff(crew_id));
create policy invites_delete on public.crew_invites for delete to authenticated using (public.is_crew_staff(crew_id));

-- 일정: 멤버가 보고, 운영진이 만들고 고친다
create policy events_select on public.crew_events for select to authenticated using (public.is_crew_member(crew_id));
create policy events_insert on public.crew_events for insert to authenticated with check (
  public.is_crew_staff(crew_id) and created_by = auth.uid()
);
create policy events_update on public.crew_events for update to authenticated using (public.is_crew_staff(crew_id)) with check (public.is_crew_staff(crew_id));
create policy events_delete on public.crew_events for delete to authenticated using (public.is_crew_staff(crew_id));

-- 참석 응답: 멤버가 본다. 응답은 rsvp() 로만 (정원·대기 처리)
create policy rsvps_select on public.event_rsvps for select to authenticated using (
  exists (select 1 from crew_events e where e.id = event_id and public.is_crew_member(e.crew_id))
);
-- 회비 체크는 운영진이 한다
create policy rsvps_fee_update on public.event_rsvps for update to authenticated using (
  exists (select 1 from crew_events e where e.id = event_id and public.is_crew_staff(e.crew_id))
) with check (
  exists (select 1 from crew_events e where e.id = event_id and public.is_crew_staff(e.crew_id))
);

-- 함께 기록: 멤버가 보고, 내 기록만 올리고 지운다
create policy activities_select on public.crew_activities for select to authenticated using (public.is_crew_member(crew_id));
create policy activities_insert on public.crew_activities for insert to authenticated with check (
  user_id = auth.uid() and public.is_crew_member(crew_id)
  and (event_id is null or exists (select 1 from crew_events e where e.id = event_id and e.crew_id = crew_activities.crew_id))
);
create policy activities_delete on public.crew_activities for delete to authenticated using (user_id = auth.uid());

-- 게시판: 멤버만 본다. 지우기는 delete_content() 로. 지운 글과 내가 차단한 사람의 글은 안 보인다.
create policy posts_select on public.posts for select to authenticated using (
  public.is_crew_member(crew_id) and deleted_at is null and not public.is_blocked_by_me(author_id)
);
create policy posts_insert on public.posts for insert to authenticated with check (
  author_id = auth.uid() and public.is_crew_member(crew_id)
  and (kind = 'review' or public.is_crew_staff(crew_id))
  and pinned = false and deleted_at is null
);
create policy posts_update_own on public.posts for update to authenticated using (
  author_id = auth.uid() and public.is_crew_member(crew_id)
) with check (author_id = auth.uid());

-- 글 고치기 규칙: 작성자는 본문·사진만, 고정(pinned)은 운영진만
create function public.posts_guard_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' then
    if new.crew_id <> old.crew_id or new.author_id <> old.author_id or new.kind <> old.kind then
      raise exception 'cannot move a post';
    end if;
    if new.pinned <> old.pinned and not public.is_crew_staff(old.crew_id) then
      raise exception 'only crew staff can pin';
    end if;
  end if;
  return new;
end $$;
create trigger posts_guard_update before update on public.posts for each row execute function public.posts_guard_update();

create policy comments_select on public.comments for select to authenticated using (
  deleted_at is null and not public.is_blocked_by_me(author_id)
  and exists (select 1 from posts p where p.id = post_id and public.is_crew_member(p.crew_id) and p.deleted_at is null)
);
create policy comments_insert on public.comments for insert to authenticated with check (
  author_id = auth.uid() and deleted_at is null
  and exists (select 1 from posts p where p.id = post_id and public.is_crew_member(p.crew_id) and p.deleted_at is null)
);
create policy comments_update_own on public.comments for update to authenticated using (author_id = auth.uid()) with check (
  author_id = auth.uid()
  and exists (select 1 from posts p where p.id = post_id and public.is_crew_member(p.crew_id))
);

create policy reactions_select on public.reactions for select to authenticated using (
  exists (select 1 from posts p where p.id = post_id and public.is_crew_member(p.crew_id))
);
create policy reactions_insert on public.reactions for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from posts p where p.id = post_id and public.is_crew_member(p.crew_id))
);
create policy reactions_delete on public.reactions for delete to authenticated using (user_id = auth.uid());

-- 신고: 누구나 넣고 내 신고만 본다. 처리는 운영 관리 화면(서비스 키)에서.
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid() and status = 'open');
create policy reports_select on public.reports for select to authenticated using (reporter_id = auth.uid());

-- 차단: 내 목록만
create policy blocks_all on public.blocks for all to authenticated using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- ---------------------------------------------------------------- RPC

-- 크루 만들기: 크루 + 크루장 멤버십을 함께 만든다
create function public.create_crew(
  p_name text, p_kind text, p_region text default null, p_intro text default null,
  p_join_policy text default 'approval', p_is_public boolean default false, p_open_chat_url text default null
) returns public.crews
language plpgsql security definer set search_path = public as $$
declare v crews;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if (select count(*) from crew_members where user_id = auth.uid() and role = 'leader') >= 5 then
    raise exception 'a user can lead at most 5 crews';
  end if;
  insert into crews (name, kind, region, intro, join_policy, is_public, open_chat_url, created_by)
  values (p_name, p_kind, p_region, p_intro, p_join_policy, p_is_public, p_open_chat_url, auth.uid())
  returning * into v;
  insert into crew_members (crew_id, user_id, role, status) values (v.id, auth.uid(), 'leader', 'active');
  return v;
end $$;

-- 초대 코드 만들기 (헷갈리는 글자 0 O 1 I 를 뺀 6자리)
create function public.create_invite(p_crew uuid, p_days int default 7, p_uses int default 50)
returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  b bytea;
  i int;
begin
  if not public.is_crew_staff(p_crew) then raise exception 'only crew staff can invite'; end if;
  if p_days not between 1 and 30 or p_uses not between 1 and 300 then raise exception 'invalid invite limits'; end if;
  loop
    b := gen_random_bytes(6);
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from crew_invites where code = v_code);
  end loop;
  insert into crew_invites (code, crew_id, created_by, expires_at, uses_left)
  values (v_code, p_crew, auth.uid(), now() + make_interval(days => p_days), p_uses);
  return v_code;
end $$;

-- 초대 링크를 연 사람에게 보여 줄 크루 소개 (가입 전이라 crews 를 직접 못 읽는다)
create function public.preview_invite(p_code text)
returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'crew_id', c.id, 'name', c.name, 'kind', c.kind, 'region', c.region, 'intro', c.intro,
    'photo_path', c.photo_path, 'join_policy', c.join_policy,
    'member_count', public.crew_active_count(c.id),
    'invited_by', (select nickname from profiles where id = i.created_by)
  )
  from crew_invites i join crews c on c.id = i.crew_id
  where i.code = upper(p_code) and i.expires_at > now() and i.uses_left > 0
$$;

-- 초대 코드로 가입. 승인제면 'pending', 아니면 'active' 를 돌려준다.
create function public.join_with_code(p_code text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  inv crew_invites;
  c crews;
  existing crew_members;
  v_status text;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select * into inv from crew_invites where code = upper(p_code) for update;
  if not found or inv.expires_at <= now() or inv.uses_left <= 0 then
    raise exception 'invite code is invalid or expired';
  end if;
  select * into c from crews where id = inv.crew_id;
  select * into existing from crew_members where crew_id = c.id and user_id = auth.uid();
  if found then
    if existing.status = 'banned' then raise exception 'you cannot join this crew'; end if;
    return existing.status;
  end if;
  v_status := case when c.join_policy = 'approval' then 'pending' else 'active' end;
  if v_status = 'active' and public.crew_active_count(c.id) >= public.crew_member_limit(c.id) then
    raise exception 'crew is full';
  end if;
  insert into crew_members (crew_id, user_id, role, status) values (c.id, auth.uid(), 'member', v_status);
  update crew_invites set uses_left = uses_left - 1 where code = inv.code;
  return v_status;
end $$;

-- 공개·자유 가입 크루에 코드 없이 가입 (크루 찾기, 2단계)
create function public.join_open_crew(p_crew uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare c crews;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select * into c from crews where id = p_crew;
  if not found or not c.is_public or c.join_policy = 'invite' then raise exception 'crew is not open'; end if;
  if exists (select 1 from crew_members where crew_id = p_crew and user_id = auth.uid()) then
    return (select status from crew_members where crew_id = p_crew and user_id = auth.uid());
  end if;
  insert into crew_members (crew_id, user_id, role, status)
  values (p_crew, auth.uid(), 'member', case when c.join_policy = 'approval' then 'pending' else 'active' end);
  return (select status from crew_members where crew_id = p_crew and user_id = auth.uid());
end $$;

-- 가입 승인 (운영진)
create function public.approve_member(p_crew uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_crew_staff(p_crew) then raise exception 'only crew staff can approve'; end if;
  if public.crew_active_count(p_crew) >= public.crew_member_limit(p_crew) then raise exception 'crew is full'; end if;
  update crew_members set status = 'active', joined_at = now()
  where crew_id = p_crew and user_id = p_user and status = 'pending';
  if not found then raise exception 'no pending request'; end if;
end $$;

-- 내보내기 / 다시 못 들어오게 하기 (운영진). 크루장과 운영진끼리는 크루장만 정리할 수 있다.
create function public.remove_member(p_crew uuid, p_user uuid, p_ban boolean default false)
returns void
language plpgsql security definer set search_path = public as $$
declare target crew_members;
begin
  if not public.is_crew_staff(p_crew) then raise exception 'only crew staff can remove members'; end if;
  select * into target from crew_members where crew_id = p_crew and user_id = p_user;
  if not found then raise exception 'not a member'; end if;
  if target.role = 'leader' then raise exception 'the leader cannot be removed'; end if;
  if target.role = 'staff' and public.crew_role(p_crew) <> 'leader' then raise exception 'only the leader can remove staff'; end if;
  if p_ban then
    update crew_members set status = 'banned', role = 'member' where crew_id = p_crew and user_id = p_user;
  else
    delete from crew_members where crew_id = p_crew and user_id = p_user;
  end if;
end $$;

-- 역할 바꾸기 (크루장). 'leader' 를 주면 크루장을 넘기고 자신은 운영진이 된다.
create function public.set_member_role(p_crew uuid, p_user uuid, p_role text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.crew_role(p_crew) is distinct from 'leader' then raise exception 'only the leader can change roles'; end if;
  if p_role not in ('leader', 'staff', 'member') then raise exception 'invalid role'; end if;
  if p_user = auth.uid() then raise exception 'pick another member'; end if;
  if not exists (select 1 from crew_members where crew_id = p_crew and user_id = p_user and status = 'active') then
    raise exception 'not an active member';
  end if;
  if p_role = 'staff' and (select count(*) from crew_members where crew_id = p_crew and role = 'staff')
       >= (case when (select tier from crews where id = p_crew) = 'premium' then 5 else 2 end) then
    raise exception 'staff limit reached';
  end if;
  if p_role = 'leader' then
    update crew_members set role = 'staff' where crew_id = p_crew and user_id = auth.uid();
  end if;
  update crew_members set role = p_role where crew_id = p_crew and user_id = p_user;
end $$;

-- 참석 응답. 정원이 차면 'going' 은 'waitlist' 가 된다. 실제로 저장된 응답을 돌려준다.
-- 참석자가 빠지면 가장 먼저 기다린 사람이 자동으로 참석으로 바뀐다.
create function public.rsvp(p_event uuid, p_answer text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  ev crew_events;
  v_answer text := p_answer;
  was_going boolean;
  next_user uuid;
begin
  if p_answer not in ('going', 'not_going', 'maybe') then raise exception 'invalid answer'; end if;
  select * into ev from crew_events where id = p_event for update;
  if not found or not public.is_crew_member(ev.crew_id) then raise exception 'not a member of this crew'; end if;
  if ev.canceled then raise exception 'event is canceled'; end if;
  select answer = 'going' into was_going from event_rsvps where event_id = p_event and user_id = auth.uid();
  if p_answer = 'going' and not coalesce(was_going, false) and ev.capacity is not null
     and (select count(*) from event_rsvps where event_id = p_event and answer = 'going') >= ev.capacity then
    v_answer := 'waitlist';
  end if;
  insert into event_rsvps (event_id, user_id, answer) values (p_event, auth.uid(), v_answer)
  on conflict (event_id, user_id) do update set answer = excluded.answer, updated_at = now();
  if coalesce(was_going, false) and v_answer <> 'going' then
    select user_id into next_user from event_rsvps
    where event_id = p_event and answer = 'waitlist' order by updated_at limit 1;
    if next_user is not null then
      update event_rsvps set answer = 'going', updated_at = now() where event_id = p_event and user_id = next_user;
    end if;
  end if;
  return v_answer;
end $$;

-- 글·댓글 지우기: 작성자 본인 또는 그 크루 운영진. 지운 글은 deleted_at 으로 숨긴다.
create function public.delete_content(p_type text, p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare v_crew uuid; v_author uuid;
begin
  if p_type = 'post' then
    select crew_id, author_id into v_crew, v_author from posts where id = p_id;
  elsif p_type = 'comment' then
    select p.crew_id, cm.author_id into v_crew, v_author from comments cm join posts p on p.id = cm.post_id where cm.id = p_id;
  else
    raise exception 'invalid type';
  end if;
  if v_crew is null or not (public.is_crew_staff(v_crew) or (v_author = auth.uid() and public.is_crew_member(v_crew))) then
    raise exception 'not allowed to delete';
  end if;
  if p_type = 'post' then
    update posts set deleted_at = now() where id = p_id;
  else
    update comments set deleted_at = now() where id = p_id;
  end if;
end $$;

-- 크루 홈의 "이번 달 크루 합계"
create function public.crew_month_summary(p_crew uuid, p_month date default date_trunc('month', now())::date)
returns json
language sql stable security definer set search_path = public as $$
  select case when public.is_crew_member(p_crew) then json_build_object(
    'distance_m', coalesce(sum(a.distance_m), 0),
    'events', (select count(*) from crew_events e where e.crew_id = p_crew and not e.canceled
               and e.starts_at >= p_month and e.starts_at < (p_month + interval '1 month')),
    'members', count(distinct a.user_id)
  ) end
  from crew_activities a
  where a.crew_id = p_crew and a.started_at >= p_month and a.started_at < (p_month + interval '1 month')
$$;

-- 함수는 로그인한 사용자만 부른다
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
