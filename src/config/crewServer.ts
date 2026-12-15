// 클럽 서버(Supabase) 연결 정보
// URL 과 publishable(anon) 키는 앱에 들어가도 되는 공개 값이다. 데이터는 서버의 행 단위 보안 규칙이 지킨다.
// 서비스 키(service_role)는 절대 여기에 넣지 않는다.
// 시험용 프로젝트와 출시용 프로젝트를 나눠 쓴다. 값이 비어 있으면 클럽 탭이 "서버 준비 중"을 보여 준다.
export const CREW_SERVER = {
  url: '',
  publishableKey: '',
};

export const AUTH_REDIRECT_URL = 'hikerpro://auth-callback';

// 앱 없이 참석 응답하는 웹 페이지 주소 (web/club-event.html 을 올린 곳). ?t=토큰 이 붙는다.
// dramagee.com 아래에 둔다 (2026-12-15 결정). Cloudflare Pages 가 /hikerpro/event.html 을 이 주소로 보여 준다. 비어 있으면 앱에서 '웹 응답 링크' 버튼이 보이지 않는다.
export const WEB_RSVP_BASE = 'https://dramagee.com/hikerpro/event';
