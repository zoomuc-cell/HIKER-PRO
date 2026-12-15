import {describe, expect, it} from '@jest/globals';
import {crewErrorMessage} from '../src/utils/crewErrors';
import {
  buildCrewInviteMessage,
  buildCrewInviteUrl,
  isCrewJoinUrl,
  normalizeInviteCode,
  parseCrewJoinUrl,
} from '../src/utils/crewLinks';
import {
  buildCrewActivityUpload,
  distanceMeters,
  hideRouteEnds,
  thinPoints,
} from '../src/utils/crewRecord';

describe('crew invite links', () => {
  it('normalizes hand-typed codes', () => {
    expect(normalizeInviteCode(' abc-234 ')).toBe('ABC234');
    expect(normalizeInviteCode('ABC23')).toBeNull();
    expect(normalizeInviteCode('ABCO34')).toBeNull(); // O 는 코드에 없는 글자
    expect(normalizeInviteCode(123456)).toBeNull();
  });

  it('round-trips a link', () => {
    const url = buildCrewInviteUrl('abc234');
    expect(url).toBe('hikerpro://crew/join?code=ABC234');
    expect(isCrewJoinUrl(url)).toBe(true);
    expect(parseCrewJoinUrl(url)).toBe('ABC234');
  });

  it('rejects other or broken links', () => {
    expect(isCrewJoinUrl('hikerpro://plan/import?v=1')).toBe(false);
    expect(parseCrewJoinUrl('https://evil.example/crew/join?code=ABC234')).toBeNull();
    expect(parseCrewJoinUrl('hikerpro://crew/join?code=%E0%A4%A')).toBeNull();
    expect(parseCrewJoinUrl('hikerpro://crew/join?code=<script>')).toBeNull();
    expect(parseCrewJoinUrl('hikerpro://crew/join?x=1&code=zzz999')).toBe('ZZZ999');
    expect(parseCrewJoinUrl('hikerpro://crew/join?code=ABC234' + 'x'.repeat(400))).toBeNull();
  });

  it('puts the link and the code in the invite message', () => {
    const text = buildCrewInviteMessage('청계산 새벽회', 'abc234');
    expect(text).toContain('hikerpro://crew/join?code=ABC234');
    expect(text).toContain('ABC234 를');
    expect(text).toContain('청계산 새벽회');
  });
});

// 위도 0.001도 ≈ 111m 인 직선 경로
const line = (n: number) =>
  Array.from({length: n}, (_, i) => ({latitude: 37.4 + i * 0.001, longitude: 127.05, altitude: 100 + i, timestamp: i}));

describe('crew activity upload', () => {
  it('hides points near the start and the end', () => {
    const pts = line(31); // 약 3.3km
    const hidden = hideRouteEnds(pts, 500);
    hidden.forEach(p => {
      expect(distanceMeters(p, pts[0])).toBeGreaterThan(500);
      expect(distanceMeters(p, pts[30])).toBeGreaterThan(500);
    });
    expect(hidden.length).toBe(31 - 5 * 2);
  });

  it('hides a loop route that comes back home entirely near home', () => {
    const out = line(11);
    const loop = [...out, ...out.slice().reverse()];
    expect(hideRouteEnds(loop, 500).every(p => distanceMeters(p, loop[0]) > 500)).toBe(true);
  });

  it('thins long routes but keeps both ends', () => {
    const pts = line(2000);
    const thin = thinPoints(pts, 500);
    expect(thin.length).toBe(500);
    expect(thin[0]).toBe(pts[0]);
    expect(thin[499]).toBe(pts[1999]);
  });

  it('builds the summary without the route unless asked', () => {
    const record = {activityType: 'running', distanceM: 6800.4, durationSec: 11520, elevationM: 520, startedAt: Date.UTC(2026, 11, 20, 22)};
    const up = buildCrewActivityUpload(record, line(31), {shareRoute: false});
    expect(up).toEqual({
      kind: 'running',
      distance_m: 6800,
      duration_s: 11520,
      ascent_m: 520,
      started_at: '2026-12-20T22:00:00.000Z',
      route: null,
    });
    const withRoute = buildCrewActivityUpload(record, line(31), {shareRoute: true});
    expect(withRoute.route?.length).toBe(21);
    expect(withRoute.route?.[0]).toEqual({lat: 37.405, lng: 127.05});
  });

  it('falls back safely on odd records', () => {
    const up = buildCrewActivityUpload({activityType: 'swim'}, null, {shareRoute: true});
    expect(up.kind).toBe('hiking');
    expect(up.distance_m).toBe(0);
    expect(up.route).toBeNull();
  });
});

describe('crew error messages (review feedback)', () => {
  it('maps server errors to Korean text', () => {
    expect(crewErrorMessage({message: 'invite code is invalid or expired'})).toContain('초대 코드');
    expect(crewErrorMessage({message: 'new row violates row-level security policy for table "posts"'})).toBe('이 클럽에서 할 수 없는 일이에요.');
    expect(crewErrorMessage(new TypeError('Network request failed'))).toBe('인터넷 연결을 확인해 주세요.');
    expect(crewErrorMessage(null)).toBe('잠시 후 다시 시도해 주세요.');
  });
});

import {
  formatDday,
  formatDuration,
  formatEventWhen,
  formatKm,
  isOpenChatUrl,
  parseEventStart,
} from '../src/utils/crewFormat';

describe('crew formatting', () => {
  it('parses event date and time typed by hand', () => {
    const iso = parseEventStart('2026-12-20', '07:30');
    expect(iso).not.toBeNull();
    const d = new Date(iso as string);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 20, 7, 30]);
    expect(parseEventStart('2026.12.20', '7:05')).not.toBeNull();
    expect(parseEventStart('2026-02-30', '07:30')).toBeNull();
    expect(parseEventStart('2026-12-20', '25:00')).toBeNull();
    expect(parseEventStart('내일', '07:30')).toBeNull();
  });

  it('formats when, d-day, distance and duration', () => {
    const start = new Date(2026, 11, 20, 7, 30).toISOString();
    expect(formatEventWhen(start)).toBe('12월 20일 (일) 07:30');
    expect(formatDday(start, new Date(2026, 11, 20, 1))).toBe('오늘');
    expect(formatDday(start, new Date(2026, 11, 19, 23))).toBe('내일');
    expect(formatDday(start, new Date(2026, 11, 15))).toBe('D-5');
    expect(formatKm(12345)).toBe('12.3km');
    expect(formatDuration(3 * 3600 + 25 * 60)).toBe('3시간 25분');
  });

  it('accepts only KakaoTalk open chat links', () => {
    expect(isOpenChatUrl('https://open.kakao.com/o/gAbC123')).toBe(true);
    expect(isOpenChatUrl('https://evil.example.com/o/gAbC123')).toBe(false);
    expect(isOpenChatUrl('http://open.kakao.com/o/gAbC123')).toBe(false);
  });
});

describe('crew error messages (review feedback)', () => {
  it('explains a repeated report', () => {
    expect(
      crewErrorMessage({message: 'duplicate key value violates unique constraint "reports_one_per_reporter"'}),
    ).toBe('이미 신고했어요. 운영자가 확인 중입니다.');
    expect(crewErrorMessage({message: 'crew is full'})).toBe('클럽 정원이 찼어요.');
  });
});

import {buildEventWebMessage, buildEventWebUrl} from '../src/utils/crewLinks';

describe('web RSVP links', () => {
  it('builds a link only from an https base and a 12-character token', () => {
    expect(buildEventWebUrl('https://example.com/club/e', 'AbCdEfGh_-12')).toBe('https://example.com/club/e?t=AbCdEfGh_-12');
    expect(buildEventWebUrl('', 'AbCdEfGh_-12')).toBeNull();
    expect(buildEventWebUrl('http://example.com/e', 'AbCdEfGh_-12')).toBeNull();
    expect(buildEventWebUrl('https://example.com/e', 'short')).toBeNull();
  });

  it('writes a KakaoTalk-ready message', () => {
    const text = buildEventWebMessage('청계산 새벽회', '토요 산행', '12월 20일 (일) 07:30', 'https://e.com/e?t=AbCdEfGh_-12');
    expect(text).toContain('[청계산 새벽회] 토요 산행');
    expect(text).toContain('앱이 없어도 됩니다');
    expect(text.endsWith('https://e.com/e?t=AbCdEfGh_-12')).toBe(true);
  });
});
