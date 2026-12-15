// 크루 서버(Supabase) 연결 정보
// URL 과 publishable(anon) 키는 앱에 들어가도 되는 공개 값이다. 데이터는 서버의 행 단위 보안 규칙이 지킨다.
// 서비스 키(service_role)는 절대 여기에 넣지 않는다.
// 시험용 프로젝트와 출시용 프로젝트를 나눠 쓴다. 값이 비어 있으면 크루 탭이 "서버 준비 중"을 보여 준다.
export const CREW_SERVER = {
  url: '',
  publishableKey: '',
};

export const AUTH_REDIRECT_URL = 'hikerpro://auth-callback';
