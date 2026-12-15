-- 외부 검토 반영 (2026-12-15)
-- 1) 무료 크루 정원 30 → 15명 (프리미엄 300명 그대로)
-- 2) 서로 다른 3명이 신고한 글·댓글은 자동으로 숨긴다. 운영자가 확인한 뒤 되살리거나 지운다.
--    한 사람이 같은 대상을 여러 번 신고해도 1건으로 센다.

create or replace function public.crew_member_limit(p_crew uuid) returns int
language sql stable security definer set search_path = public as $$
  select case tier when 'premium' then 300 else 15 end from crews where id = p_crew
$$;

alter table public.posts add column hidden_at timestamptz;
alter table public.comments add column hidden_at timestamptz;

create unique index reports_one_per_reporter on public.reports (reporter_id, target_type, target_id);

drop policy posts_select on public.posts;
create policy posts_select on public.posts for select to authenticated using (
  public.is_crew_member(crew_id) and deleted_at is null and hidden_at is null
  and not public.is_blocked_by_me(author_id)
);

drop policy comments_select on public.comments;
create policy comments_select on public.comments for select to authenticated using (
  deleted_at is null and hidden_at is null and not public.is_blocked_by_me(author_id)
  and exists (
    select 1 from posts p
    where p.id = post_id and public.is_crew_member(p.crew_id) and p.deleted_at is null and p.hidden_at is null
  )
);

-- 앱이 hidden_at 을 직접 바꾸지 못하게 한다 (글쓴이가 스스로 되살리는 것 방지)
create function public.guard_hidden_at() returns trigger language plpgsql as $$
begin
  if new.hidden_at is distinct from old.hidden_at and current_user = 'authenticated' then
    raise exception 'hidden_at is managed by the server';
  end if;
  return new;
end $$;
create trigger posts_guard_hidden before update on public.posts for each row execute function public.guard_hidden_at();
create trigger comments_guard_hidden before update on public.comments for each row execute function public.guard_hidden_at();

create function public.auto_hide_reported() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  if new.target_type not in ('post', 'comment') then
    return new;
  end if;
  select count(distinct reporter_id) into n from reports
  where target_type = new.target_type and target_id = new.target_id and status = 'open';
  if n >= 3 then
    if new.target_type = 'post' then
      update posts set hidden_at = now() where id = new.target_id and hidden_at is null;
    else
      update comments set hidden_at = now() where id = new.target_id and hidden_at is null;
    end if;
  end if;
  return new;
end $$;
create trigger reports_auto_hide after insert on public.reports for each row execute function public.auto_hide_reported();
