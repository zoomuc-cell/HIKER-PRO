// 클럽 화면에서 쓰는 날짜·숫자 표시와 입력 해석 (화면과 분리해 테스트한다)

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n: number) => String(n).padStart(2, '0');

// "2026-12-20" + "07:30" → 기기 시간대 기준 ISO 문자열. 형식이 틀리거나 없는 날짜면 null.
export const parseEventStart = (dateText: string, timeText: string): string | null => {
  const d = /^\s*(\d{4})[-./](\d{1,2})[-./](\d{1,2})\s*$/.exec(dateText || '');
  const t = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(timeText || '');
  if (!d || !t) {
    return null;
  }
  const [y, m, day, hh, mm] = [d[1], d[2], d[3], t[1], t[2]].map(Number);
  if (m < 1 || m > 12 || day < 1 || day > 31 || hh > 23 || mm > 59) {
    return null;
  }
  const date = new Date(y, m - 1, day, hh, mm);
  if (date.getMonth() !== m - 1 || date.getDate() !== day) {
    return null; // 2월 30일 같은 없는 날짜
  }
  return date.toISOString();
};

// "12월 20일 (토) 07:30"
export const formatEventWhen = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]}) ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
};

// 오늘·내일·D-n
export const formatDday = (iso: string, now = new Date()) => {
  const date = new Date(iso);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(date) - start(now)) / 86400000);
  if (days === 0) {
    return '오늘';
  }
  if (days === 1) {
    return '내일';
  }
  return days > 0 ? `D-${days}` : '지난 일정';
};

export const formatKm = (meters: number | null | undefined) =>
  `${((meters || 0) / 1000).toFixed((meters || 0) >= 100000 ? 0 : 1)}km`;

export const formatDuration = (seconds: number | null | undefined) => {
  const total = Math.max(0, Math.round(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
};

// 게시글 시각: 방금 / n분 전 / n시간 전 / 12월 20일
export const formatAgo = (iso: string, now = new Date()) => {
  const diff = (now.getTime() - new Date(iso).getTime()) / 1000;
  if (diff < 60) {
    return '방금';
  }
  if (diff < 3600) {
    return `${Math.floor(diff / 60)}분 전`;
  }
  if (diff < 86400) {
    return `${Math.floor(diff / 3600)}시간 전`;
  }
  const date = new Date(iso);
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
};

// 카카오톡 오픈채팅 주소만 받는다 (다른 주소로 연결되는 것을 막는다)
export const isOpenChatUrl = (url: string) => /^https:\/\/open\.kakao\.com\/o\/[A-Za-z0-9]+$/.test(url.trim());
