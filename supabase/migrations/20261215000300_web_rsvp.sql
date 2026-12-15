-- 앱 없이 웹에서 참석 응답 (외부 검토 반영, 2026-12-15)
-- 운영진이 일정의 웹 링크를 만들면, 카톡방에서 링크를 누른 사람이 로그인 없이 이름만 적고 참석/미정/불참을 고른다.
-- 브라우저는 무작위 guest_key 를 기억해 두었다가 같은 사람이 답을 바꿀 때 쓴다.
-- 정원은 앱 응답과 웹 응답을 합쳐 센다. 자리가 나면 두 쪽 대기자 중 먼저 기다린 사람부터 참석으로 바뀐다.

alter table public.crew_events add column web_token text unique check (web_token ~ '^[A-Za-z0-9_-]{12}$');

create table public.event_guest_rsvps (
  event_id uuid not null references public.crew_events (id) on delete cascade,
  guest_key text not null check (guest_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  name text not null check (char_length(name) between 1 and 20),
  answer text not null check (answer in ('going', 'not_going', 'maybe', 'waitlist')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, guest_key)
);
alter table public.event_guest_rsvps enable row level security;

-- 클럽 회원은 웹 응답을 보고, 운영진은 장난 응답을 지울 수 있다. 쓰기는 서버 함수(web_rsvp)로만.
create policy guest_rsvps_select on public.event_guest_rsvps for select to authenticated using (
  exists (select 1 from crew_events e where e.id = event_id and public.is_crew_member(e.crew_id))
);
create policy guest_rsvps_delete on public.event_guest_rsvps for delete to authenticated using (
  exists (select 1 from crew_events e where e.id = event_id and public.is_crew_staff(e.crew_id))
);
grant select, delete on public.event_guest_rsvps to authenticated;

create function public.event_going_count(p_event uuid) returns int
language sql stable security definer set search_path = public as $$
  select (select count(*) from event_rsvps where event_id = p_event and answer = 'going')::int
       + (select count(*) from event_guest_rsvps where event_id = p_event and answer = 'going')::int
$$;

-- 정원에 자리가 있으면 가장 오래 기다린 대기자(앱·웹 합쳐서)를 참석으로 올린다
create function public.promote_waitlist(p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  cap int;
  w record;
begin
  select capacity into cap from crew_events where id = p_event;
  loop
    exit when cap is not null and public.event_going_count(p_event) >= cap;
    select * into w from (
      select 'user' as who, user_id::text as k, updated_at from event_rsvps where event_id = p_event and answer = 'waitlist'
      union all
      select 'guest', guest_key, updated_at from event_guest_rsvps where event_id = p_event and answer = 'waitlist'
    ) q order by updated_at limit 1;
    exit when not found;
    if w.who = 'user' then
      update event_rsvps set answer = 'going', updated_at = now() where event_id = p_event and user_id = w.k::uuid;
    else
      update event_guest_rsvps set answer = 'going', updated_at = now() where event_id = p_event and guest_key = w.k;
    end if;
  end loop;
end $$;

-- 앱 회원의 참석 응답: 정원을 웹 응답과 합쳐 센다
create or replace function public.rsvp(p_event uuid, p_answer text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  ev crew_events;
  v_answer text := p_answer;
  prev text;
begin
  if p_answer not in ('going', 'not_going', 'maybe') then raise exception 'invalid answer'; end if;
  select * into ev from crew_events where id = p_event for update;
  if not found or not public.is_crew_member(ev.crew_id) then raise exception 'not a member of this crew'; end if;
  if ev.canceled then raise exception 'event is canceled'; end if;
  select answer into prev from event_rsvps where event_id = p_event and user_id = auth.uid();
  if p_answer = 'going' and prev in ('going', 'waitlist') then
    return prev; -- 이미 참석·대기 중이면 순서를 잃지 않게 그대로 둔다
  end if;
  if p_answer = 'going' and ev.capacity is not null and public.event_going_count(p_event) >= ev.capacity then
    v_answer := 'waitlist';
  end if;
  insert into event_rsvps (event_id, user_id, answer) values (p_event, auth.uid(), v_answer)
  on conflict (event_id, user_id) do update set answer = excluded.answer, updated_at = now();
  perform public.promote_waitlist(p_event);
  return (select answer from event_rsvps where event_id = p_event and user_id = auth.uid());
end $$;

-- 운영진: 일정의 웹 응답 링크 토큰 (한 번 만들면 같은 값을 돌려준다)
create function public.create_event_web_link(p_event uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  ev crew_events;
  t text;
begin
  select * into ev from crew_events where id = p_event for update;
  if not found or not public.is_crew_staff(ev.crew_id) then raise exception 'only crew staff'; end if;
  if ev.web_token is not null then return ev.web_token; end if;
  loop
    t := translate(encode(gen_random_bytes(9), 'base64'), '+/', '-_');
    exit when not exists (select 1 from crew_events where web_token = t);
  end loop;
  update crew_events set web_token = t where id = p_event;
  return t;
end $$;

create function public.disable_event_web_link(p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from crew_events e where e.id = p_event and public.is_crew_staff(e.crew_id)) then
    raise exception 'only crew staff';
  end if;
  update crew_events set web_token = null where id = p_event;
end $$;

-- 웹 페이지(로그인 없음)가 부르는 함수 두 개. 이름 목록은 돌려주지 않는다 (숫자와 내 응답만).
create function public.web_event_preview(p_token text, p_guest_key text default null) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'title', e.title,
    'crew_name', c.name,
    'starts_at', e.starts_at,
    'meet_place', e.meet_place,
    'fee_note', e.fee_note,
    'capacity', e.capacity,
    'canceled', e.canceled,
    'going', public.event_going_count(e.id),
    'waitlist', (select count(*) from event_rsvps where event_id = e.id and answer = 'waitlist')
              + (select count(*) from event_guest_rsvps where event_id = e.id and answer = 'waitlist'),
    'my_name', g.name,
    'my_answer', g.answer
  )
  from crew_events e
  join crews c on c.id = e.crew_id
  left join event_guest_rsvps g on g.event_id = e.id and g.guest_key = p_guest_key
  where p_token is not null and e.web_token = p_token
$$;

create function public.web_rsvp(p_token text, p_guest_key text, p_name text, p_answer text) returns text
language plpgsql security definer set search_path = public as $$
declare
  ev crew_events;
  v_name text := btrim(coalesce(p_name, ''));
  v_answer text := p_answer;
  prev text;
begin
  if p_answer not in ('going', 'not_going', 'maybe') then raise exception 'invalid answer'; end if;
  if p_guest_key is null or p_guest_key !~ '^[A-Za-z0-9_-]{16,64}$' then raise exception 'invalid guest key'; end if;
  if char_length(v_name) not between 1 and 20 then raise exception 'name must be 1-20 characters'; end if;
  select * into ev from crew_events where p_token is not null and web_token = p_token for update;
  if not found then raise exception 'web link is invalid or expired'; end if;
  if ev.canceled then raise exception 'event is canceled'; end if;
  if ev.starts_at < now() - interval '12 hours' then raise exception 'event is over'; end if;
  select answer into prev from event_guest_rsvps where event_id = ev.id and guest_key = p_guest_key;
  if prev is null and (select count(*) from event_guest_rsvps where event_id = ev.id) >= 100 then
    raise exception 'too many web answers';
  end if;
  if p_answer = 'going' and prev in ('going', 'waitlist') then
    update event_guest_rsvps set name = v_name where event_id = ev.id and guest_key = p_guest_key;
    return prev;
  end if;
  if p_answer = 'going' and ev.capacity is not null and public.event_going_count(ev.id) >= ev.capacity then
    v_answer := 'waitlist';
  end if;
  insert into event_guest_rsvps (event_id, guest_key, name, answer) values (ev.id, p_guest_key, v_name, v_answer)
  on conflict (event_id, guest_key) do update set name = excluded.name, answer = excluded.answer, updated_at = now();
  perform public.promote_waitlist(ev.id);
  return (select answer from event_guest_rsvps where event_id = ev.id and guest_key = p_guest_key);
end $$;

-- 권한: 새 함수는 기본으로 아무도 못 부르게 한 뒤 필요한 것만 연다
revoke execute on function public.event_going_count(uuid), public.promote_waitlist(uuid),
  public.create_event_web_link(uuid), public.disable_event_web_link(uuid),
  public.web_event_preview(text, text), public.web_rsvp(text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_event_web_link(uuid), public.disable_event_web_link(uuid) to authenticated;
grant execute on function public.web_event_preview(text, text), public.web_rsvp(text, text, text, text) to anon, authenticated;
-- 앞 단계의 트리거 함수도 직접 부를 수 없게
revoke execute on function public.guard_hidden_at(), public.auto_hide_reported() from public, anon, authenticated;
