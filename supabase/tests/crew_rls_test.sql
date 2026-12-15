-- 크루 보안 규칙 시험. 실패하면 예외가 나고 psql 이 멈춘다 (ON_ERROR_STOP).
\set ON_ERROR_STOP on
\set QUIET on

-- 사용자: A 크루장, B 가입 신청자, C 외부인, D 자유 가입자
insert into auth.users values
 ('aaaaaaaa-0000-0000-0000-000000000001'), ('bbbbbbbb-0000-0000-0000-000000000002'),
 ('cccccccc-0000-0000-0000-000000000003'), ('dddddddd-0000-0000-0000-000000000004');

create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u, false);
  execute 'set role authenticated';
end $$;
create function pg_temp.expect_error(q text, label text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    raise notice 'ok  %', label; return;
  end;
  raise exception 'FAIL (should have failed): %', label;
end $$;
create function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FAIL: %', label; end if;
  raise notice 'ok  %', label;
end $$;
create table pg_temp.ids (k text primary key, v text);
grant all on pg_temp.ids to authenticated, anon;

-- 1. 프로필
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
insert into profiles (id, nickname) values (auth.uid(), '김대장');
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
insert into profiles (id, nickname) values (auth.uid(), '이산');
select pg_temp.as_user('cccccccc-0000-0000-0000-000000000003');
insert into profiles (id, nickname) values (auth.uid(), '외부인');
select pg_temp.expect_error($q$insert into profiles (id, nickname) values ('dddddddd-0000-0000-0000-000000000004', '사칭')$q$, '남의 프로필은 만들 수 없다');
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
insert into profiles (id, nickname) values (auth.uid(), '자유');

-- 2. 크루 만들기 (A)
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.expect_error($q$insert into crews (name, kind, created_by) values ('직접', 'hiking', auth.uid())$q$, '크루는 테이블에 직접 넣을 수 없다');
insert into pg_temp.ids select 'crew', (create_crew('청계산 새벽회', 'hiking', '서울 서초구', '매주 토요일 새벽')).id;
select pg_temp.check((select role from crew_members where crew_id = (select v::uuid from pg_temp.ids where k='crew') and user_id = auth.uid()) = 'leader', '만든 사람은 크루장');
select pg_temp.expect_error($q$update crews set tier = 'premium'$q$, '등급은 앱에서 못 바꾼다');
select pg_temp.expect_error($q$select create_crew('x', 'hiking')$q$, '크루 이름 2자 미만 거절');
insert into pg_temp.ids select 'code', create_invite((select v::uuid from pg_temp.ids where k='crew'));
select pg_temp.check((select v from pg_temp.ids where k='code') ~ '^[A-HJ-NP-Z2-9]{6}$', '초대 코드 6자리');

-- 3. 외부인 C: 아무것도 못 본다
select pg_temp.as_user('cccccccc-0000-0000-0000-000000000003');
select pg_temp.check((select count(*) from crews) = 0, '외부인은 비공개 크루를 못 본다');
select pg_temp.check((select count(*) from crew_members) = 0, '외부인은 멤버 목록을 못 본다');
select pg_temp.check((select count(*) from profiles) = 1, '외부인은 자기 프로필만 본다');
select pg_temp.expect_error($q$select create_invite((select v::uuid from pg_temp.ids where k='crew'))$q$, '외부인은 초대 코드를 못 만든다');
select pg_temp.expect_error($q$select join_with_code('ZZZZZZ')$q$, '틀린 코드 거절');

-- 4. B: 코드로 미리보기 → 가입 신청(승인제) → 아직 아무것도 못 본다
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check((select preview_invite((select v from pg_temp.ids where k='code')) ->> 'name') = '청계산 새벽회', '초대 미리보기에 크루 이름');
select pg_temp.check((select preview_invite((select v from pg_temp.ids where k='code')) ->> 'invited_by') = '김대장', '초대 미리보기에 초대한 사람');
select pg_temp.check(join_with_code(lower((select v from pg_temp.ids where k='code'))) = 'pending', '승인제 크루는 신청 상태');
select pg_temp.check((select count(*) from crews) = 0, '신청 중에는 크루 내용을 못 본다');
select pg_temp.check((select count(*) from crew_members) = 1, '신청 중에는 내 신청 행만 본다');

-- 5. A: 일정·공지 작성, 신청 승인
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from profiles) = 2, '크루장은 신청자 프로필을 본다');
insert into crew_events (crew_id, title, starts_at, capacity, created_by)
values ((select v::uuid from pg_temp.ids where k='crew'), '12월 정기 산행', now() + interval '5 days', 2, auth.uid());
insert into pg_temp.ids select 'event', id from crew_events limit 1;
insert into posts (crew_id, author_id, kind, body) values ((select v::uuid from pg_temp.ids where k='crew'), auth.uid(), 'notice', '12월 정기 산행 안내');
select approve_member((select v::uuid from pg_temp.ids where k='crew'), 'bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check(rsvp((select v::uuid from pg_temp.ids where k='event'), 'going') = 'going', '크루장 참석');
update crews set join_policy = 'open', is_public = true where id = (select v::uuid from pg_temp.ids where k='crew');

-- 6. B: 이제 멤버. 공지는 못 쓰고 후기는 쓴다. 정원 2명 중 두 번째로 참석.
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) from posts) = 1, '승인 뒤에는 게시판을 본다');
select pg_temp.expect_error($q$insert into posts (crew_id, author_id, kind, body) values ((select v::uuid from pg_temp.ids where k='crew'), auth.uid(), 'notice', '내가 공지')$q$, '일반 멤버는 공지를 못 쓴다');
select pg_temp.expect_error($q$insert into posts (crew_id, author_id, body) values ((select v::uuid from pg_temp.ids where k='crew'), 'aaaaaaaa-0000-0000-0000-000000000001', '사칭 글')$q$, '남의 이름으로 글을 못 쓴다');
insert into posts (crew_id, author_id, body) values ((select v::uuid from pg_temp.ids where k='crew'), auth.uid(), '매봉 일출 최고');
insert into pg_temp.ids select 'post_b', id from posts where author_id = auth.uid();
select pg_temp.expect_error($q$update posts set pinned = true where author_id = auth.uid()$q$, '일반 멤버는 글을 고정 못 한다');
select pg_temp.expect_error($q$insert into crew_events (crew_id, title, starts_at, created_by) values ((select v::uuid from pg_temp.ids where k='crew'), '번개', now(), auth.uid())$q$, '일반 멤버는 일정을 못 만든다');
select pg_temp.check(rsvp((select v::uuid from pg_temp.ids where k='event'), 'going') = 'going', '정원 안이면 참석');
insert into crew_activities (crew_id, event_id, user_id, kind, distance_m, duration_s, ascent_m, started_at)
values ((select v::uuid from pg_temp.ids where k='crew'), (select v::uuid from pg_temp.ids where k='event'), auth.uid(), 'hiking', 6800, 11520, 520, now());
select pg_temp.expect_error($q$insert into crew_activities (crew_id, user_id, kind, distance_m, duration_s, started_at) values ((select v::uuid from pg_temp.ids where k='crew'), 'aaaaaaaa-0000-0000-0000-000000000001', 'hiking', 1, 1, now())$q$, '남의 기록은 못 올린다');
select pg_temp.check((crew_month_summary((select v::uuid from pg_temp.ids where k='crew')) ->> 'distance_m')::int = 6800, '이번 달 크루 합계');
select pg_temp.expect_error($q$select remove_member((select v::uuid from pg_temp.ids where k='crew'), 'aaaaaaaa-0000-0000-0000-000000000001')$q$, '일반 멤버는 내보내기 못 한다');

-- 7. D: 공개·자유 가입 크루에 가입 → 정원이 차서 대기
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from crews) = 1, '공개 크루는 소개가 보인다');
select pg_temp.check((select count(*) from posts) = 0, '가입 전에는 공개 크루 게시판도 안 보인다');
select pg_temp.check(join_open_crew((select v::uuid from pg_temp.ids where k='crew')) = 'active', '자유 가입');
select pg_temp.check(rsvp((select v::uuid from pg_temp.ids where k='event'), 'going') = 'waitlist', '정원이 차면 대기');
-- 차단: D 가 B 를 차단하면 B 글이 안 보인다
insert into blocks (blocker_id, blocked_id) values (auth.uid(), 'bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) from posts where author_id = 'bbbbbbbb-0000-0000-0000-000000000002') = 0, '차단한 사람 글은 안 보인다');
insert into reports (reporter_id, crew_id, target_type, target_id, reason)
values (auth.uid(), (select v::uuid from pg_temp.ids where k='crew'), 'post', (select v::uuid from pg_temp.ids where k='post_b'), 'abuse');
select pg_temp.check((select count(*) from reports) = 1, '신고는 내 것만 보인다');
select pg_temp.expect_error($q$select delete_content('post', (select v::uuid from pg_temp.ids where k='post_b'))$q$, '남의 글은 못 지운다');

-- 8. B 가 참석을 취소하면 D 가 자동으로 참석
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check(rsvp((select v::uuid from pg_temp.ids where k='event'), 'not_going') = 'not_going', '참석 취소');
select pg_temp.check((select answer from event_rsvps where user_id = 'dddddddd-0000-0000-0000-000000000004') = 'going', '대기자가 자동으로 참석');
select delete_content('post', (select v::uuid from pg_temp.ids where k='post_b'));
select pg_temp.check((select count(*) from posts where author_id = auth.uid()) = 0, '내 글 지우기');

-- 9. A: B 를 내보내고 다시 못 들어오게
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select remove_member((select v::uuid from pg_temp.ids where k='crew'), 'bbbbbbbb-0000-0000-0000-000000000002', true);
select pg_temp.expect_error($q$select set_member_role((select v::uuid from pg_temp.ids where k='crew'), 'bbbbbbbb-0000-0000-0000-000000000002', 'staff')$q$, '차단된 사람은 운영진이 될 수 없다');
select set_member_role((select v::uuid from pg_temp.ids where k='crew'), 'dddddddd-0000-0000-0000-000000000004', 'staff');
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.expect_error($q$select join_with_code((select v from pg_temp.ids where k='code'))$q$, '내보내진 사람은 코드로 다시 못 들어온다');
select pg_temp.check((select count(*) from posts) = 0, '내보내진 사람은 게시판을 못 본다');

-- 10. 크루장은 나갈 수 없다 (넘기고 나가야 함)
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
delete from crew_members where user_id = auth.uid();
reset role;
select pg_temp.check((select count(*) from crew_members where role = 'leader') = 1, '크루장 행은 지워지지 않는다');

-- 11. 사진 저장소: D(운영진)는 자기 폴더에만 올리고, 내보내진 B 는 못 읽는다
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
insert into storage.objects (bucket_id, name) values ('crew-photos', (select v from pg_temp.ids where k='crew') || '/dddddddd-0000-0000-0000-000000000004/1.jpg');
select pg_temp.expect_error($q$insert into storage.objects (bucket_id, name) values ('crew-photos', (select v from pg_temp.ids where k='crew') || '/aaaaaaaa-0000-0000-0000-000000000001/x.jpg')$q$, '남의 폴더에는 사진을 못 올린다');
select pg_temp.check((select count(*) from storage.objects) = 1, '멤버는 크루 사진을 본다');
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) from storage.objects) = 0, '내보내진 사람은 크루 사진을 못 본다');
select pg_temp.expect_error($q$insert into storage.objects (bucket_id, name) values ('crew-photos', (select v from pg_temp.ids where k='crew') || '/bbbbbbbb-0000-0000-0000-000000000002/y.jpg')$q$, '내보내진 사람은 사진을 못 올린다');

-- 12. 신고 3명이 쌓이면 글이 자동으로 숨는다 (같은 사람의 중복 신고는 안 된다)
reset role;
insert into auth.users values ('eeeeeeee-0000-0000-0000-000000000005'), ('ffffffff-0000-0000-0000-000000000006');
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
insert into pg_temp.ids select 'post_a', (select id from posts where author_id = auth.uid() limit 1);
reset role;
select pg_temp.check((select crew_member_limit((select v::uuid from pg_temp.ids where k='crew'))) = 15, '무료 크루 정원은 15명');
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
insert into reports (reporter_id, crew_id, target_type, target_id, reason)
  select auth.uid(), (select v::uuid from pg_temp.ids where k='crew'), 'post', (select v::uuid from pg_temp.ids where k='post_a'), 'spam';
select pg_temp.expect_error($q$insert into reports (reporter_id, target_type, target_id, reason) select auth.uid(), 'post', (select v::uuid from pg_temp.ids where k='post_a'), 'spam'$q$, '같은 글을 두 번 신고할 수 없다');
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
insert into reports (reporter_id, target_type, target_id, reason) select auth.uid(), 'post', (select v::uuid from pg_temp.ids where k='post_a'), 'spam';
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from posts where id = (select v::uuid from pg_temp.ids where k='post_a')) = 1, '신고 2명까지는 글이 보인다');
select pg_temp.as_user('ffffffff-0000-0000-0000-000000000006');
insert into reports (reporter_id, target_type, target_id, reason) select auth.uid(), 'post', (select v::uuid from pg_temp.ids where k='post_a'), 'abuse';
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from posts where id = (select v::uuid from pg_temp.ids where k='post_a')) = 0, '신고 3명이면 글이 숨는다');
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from posts where id = (select v::uuid from pg_temp.ids where k='post_a')) = 0, '글쓴이에게도 숨는다');
update posts set hidden_at = null where author_id = auth.uid();
reset role;
select pg_temp.check((select hidden_at is not null from posts where id = (select v::uuid from pg_temp.ids where k='post_a')), '앱에서 숨김을 풀 수 없다');

-- 13. 앱 없이 웹 응답: 정원은 앱·웹 합쳐 세고, 자리가 나면 대기자가 순서대로 참석
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
insert into crew_events (crew_id, title, starts_at, capacity, created_by)
  values ((select v::uuid from pg_temp.ids where k='crew'), '웹 응답 시험 산행', now() + interval '3 days', 2, auth.uid());
insert into pg_temp.ids select 'ev2', id from crew_events where title = '웹 응답 시험 산행';
select pg_temp.check(rsvp((select v::uuid from pg_temp.ids where k='ev2'), 'going') = 'going', '클럽장 참석 (1/2)');
insert into pg_temp.ids select 'tok', create_event_web_link((select v::uuid from pg_temp.ids where k='ev2'));
select pg_temp.check(create_event_web_link((select v::uuid from pg_temp.ids where k='ev2')) = (select v from pg_temp.ids where k='tok'), '웹 링크는 한 번 만들면 같은 값');
select pg_temp.as_user('');
reset role; set role anon;
select pg_temp.check((web_event_preview((select v from pg_temp.ids where k='tok')) ->> 'going')::int = 1, '웹에서 일정과 참석 수를 본다');
select pg_temp.check(web_rsvp((select v from pg_temp.ids where k='tok'), 'guest-key-0000000001', '철수', 'going') = 'going', '웹 손님 참석 (2/2)');
select pg_temp.check(web_rsvp((select v from pg_temp.ids where k='tok'), 'guest-key-0000000002', '영희', 'going') = 'waitlist', '정원이 차면 웹 손님도 대기');
select pg_temp.check(web_event_preview((select v from pg_temp.ids where k='tok'), 'guest-key-0000000002') ->> 'my_answer' = 'waitlist', '웹 손님은 자기 응답을 다시 본다');
select pg_temp.check(web_event_preview('AAAAAAAAAAAA') is null, '없는 링크는 아무것도 안 보인다');
select pg_temp.expect_error($q$select web_rsvp('AAAAAAAAAAAA', 'guest-key-0000000003', '민수', 'going')$q$, '없는 링크로는 응답 못 한다');
select pg_temp.expect_error($q$select web_rsvp((select v from pg_temp.ids where k='tok'), 'short', '민수', 'going')$q$, '이상한 손님 키는 거절');
select pg_temp.expect_error($q$select count(*) from event_guest_rsvps$q$, '로그인 안 한 사람은 응답 목록을 못 본다');
select pg_temp.expect_error($q$select rsvp((select v::uuid from pg_temp.ids where k='ev2'), 'going')$q$, '로그인 안 한 사람은 앱 응답 함수를 못 부른다');
select pg_temp.expect_error($q$select create_event_web_link((select v::uuid from pg_temp.ids where k='ev2'))$q$, '로그인 안 한 사람은 링크를 못 만든다');
reset role;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select rsvp((select v::uuid from pg_temp.ids where k='ev2'), 'not_going');
select pg_temp.check((select answer from event_guest_rsvps where name = '영희') = 'going', '클럽장이 빠지면 웹 대기자가 참석으로');
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from event_guest_rsvps) = 2, '회원은 웹 응답을 본다');
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select disable_event_web_link((select v::uuid from pg_temp.ids where k='ev2'));
reset role; set role anon;
select pg_temp.check(web_event_preview((select v from pg_temp.ids where k='tok')) is null, '링크를 끄면 웹에서 안 보인다');
reset role;

\echo ALL CREW RLS TESTS PASSED
