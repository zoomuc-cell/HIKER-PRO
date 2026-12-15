// 클럽 초대 링크 / 초대 코드 (외부 입력 검증 포함)
// 형식: hikerpro://crew/join?code=ABC234
// 코드는 서버(create_invite)가 만든다. 헷갈리는 글자 0 O 1 I 를 뺀 대문자·숫자 6자리.

export const CREW_JOIN_BASE = 'hikerpro://crew/join';
export const INVITE_CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

// 사람이 손으로 입력한 코드 정리: 공백·하이픈 제거, 대문자, 헷갈리는 글자 바로잡기 (O→0 이 아니라 코드에 없는 글자는 그대로 두어 거절)
export const normalizeInviteCode = (raw: unknown): string | null => {
  if (typeof raw !== 'string') {
    return null;
  }
  const code = raw.replace(/[\s-]/g, '').toUpperCase();
  return INVITE_CODE_RE.test(code) ? code : null;
};

export const buildCrewInviteUrl = (code: string) => {
  const clean = normalizeInviteCode(code);
  if (!clean) {
    throw new Error('잘못된 초대 코드입니다.');
  }
  return `${CREW_JOIN_BASE}?code=${clean}`;
};

export const isCrewJoinUrl = (url: unknown): url is string =>
  typeof url === 'string' && /^hikerpro:\/\/crew\/join(\?|$)/i.test(url.trim());

// 링크에서 코드만 꺼낸다. 다른 값이 붙어 있어도 code 만 본다.
export const parseCrewJoinUrl = (url: unknown): string | null => {
  if (!isCrewJoinUrl(url) || url.length > 300) {
    return null;
  }
  const query = url.trim().split('?')[1] || '';
  for (const pair of query.split('&')) {
    const [key, value = ''] = pair.split('=');
    if (key === 'code') {
      try {
        return normalizeInviteCode(decodeURIComponent(value));
      } catch (e) {
        return null;
      }
    }
  }
  return null;
};

// 카카오톡·문자로 보낼 초대 문구
export const buildCrewInviteMessage = (crewName: string, code: string) =>
  [
    `[HIKER PRO] '${crewName}' 클럽에 초대합니다.`,
    '',
    '아래 링크를 누르면 HIKER PRO 에서 클럽 소개가 열립니다.',
    buildCrewInviteUrl(code),
    '',
    `링크가 열리지 않으면 앱의 클럽 탭 > 초대 코드 입력에 ${normalizeInviteCode(code)} 를 넣어 주세요.`,
  ].join('\n');

// 웹 참석 응답 링크: {base}?t={12자 토큰}
export const WEB_TOKEN_RE = /^[A-Za-z0-9_-]{12}$/;

export const buildEventWebUrl = (base: string, token: string): string | null => {
  if (!/^https:\/\/[^\s?#]+$/.test(base) || !WEB_TOKEN_RE.test(token)) {
    return null;
  }
  return `${base}?t=${token}`;
};

export const buildEventWebMessage = (clubName: string, title: string, when: string, url: string) =>
  [
    `[${clubName}] ${title}`,
    when,
    '',
    '아래 링크에서 이름만 적고 참석 여부를 눌러 주세요. 앱이 없어도 됩니다.',
    url,
  ].join('\n');
