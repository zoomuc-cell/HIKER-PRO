# 웹 참석 응답 페이지

`club-event.html` 은 앱이 없는 클럽 회원이 일정 링크로 참석 여부를 답하는 페이지다.

- 주소: `https://dramagee.com/hikerpro/event?t=토큰` (앱의 `WEB_RSVP_BASE`)
- 올리는 곳: dramagee.com Cloudflare Pages 프로젝트의 `hikerpro/event.html`
- 올리기 전에 파일 아래쪽 `SUPABASE_URL`, `SUPABASE_KEY` 에 앱과 같은 공개 값(URL, publishable 키)을 넣는다. service_role 키는 절대 넣지 않는다.
- 페이지는 서버 함수 `web_event_preview`, `web_rsvp` 두 개만 부른다 (`supabase/migrations/20261215000300_web_rsvp.sql`).
