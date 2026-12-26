// SOS 위치 판정과 문자 내용 (화면과 분리해 테스트한다)

export type ValidLocation = {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
};

// SOS 위치: 최근 10분 이내, 정확도 100m 이하만 표시
export const SOS_LOCATION_MAX_AGE_MS = 10 * 60 * 1000;
export const SOS_LOCATION_MAX_ACCURACY_M = 100;

// 신뢰할 수 있는 위치만 반환. 조건 미달이면 null (좌표를 임의 생성하지 않음)
export const toValidLocation = (
  loc: any,
  refTime: number,
  maxAgeMs: number,
  maxAccuracyM: number,
): ValidLocation | null => {
  if (!loc) {
    return null;
  }
  const {latitude, longitude, accuracy, timestamp} = loc;
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    (latitude === 0 && longitude === 0)
  ) {
    return null;
  }
  if (typeof accuracy !== 'number' || !Number.isFinite(accuracy) || accuracy > maxAccuracyM) {
    return null;
  }
  if (typeof timestamp !== 'number' || Math.abs(refTime - timestamp) > maxAgeMs) {
    return null;
  }
  return {latitude, longitude, accuracy, timestamp};
};

export const toSosLocation = (loc: any, now: number) =>
  toValidLocation(loc, now, SOS_LOCATION_MAX_AGE_MS, SOS_LOCATION_MAX_ACCURACY_M);

const ageMinutes = (loc: ValidLocation, now: number) =>
  Math.max(0, Math.floor((now - loc.timestamp) / 60000));

// 전화로 그대로 읽을 수 있는 좌표
export const spokenLocation = (loc: ValidLocation) => ({
  latitude: `${loc.latitude >= 0 ? '북위' : '남위'} ${Math.abs(loc.latitude).toFixed(5)}`,
  longitude: `${loc.longitude >= 0 ? '동경' : '서경'} ${Math.abs(loc.longitude).toFixed(5)}`,
});

export const locationNote = (loc: ValidLocation, now: number) => {
  const age = ageMinutes(loc, now);
  return `오차 약 ${Math.max(1, Math.round(loc.accuracy))}m, ${age >= 1 ? `${age}분 전 위치` : '방금 확인'}`;
};

// 문자에는 위치가 반드시 들어가고, 위치를 못 받았으면 그 사실과 전화 요청을 분명히 적는다
export const sosMessage = (loc: ValidLocation | null, now: number) => {
  if (!loc) {
    return '긴급 구조 요청! 위치 확인 불가 - 전화 요망';
  }
  const lat = loc.latitude.toFixed(6);
  const lng = loc.longitude.toFixed(6);
  const age = ageMinutes(loc, now);
  return (
    `긴급 구조 요청! 위치: 위도 ${lat}, 경도 ${lng}` +
    (age >= 1 ? ` (약 ${age}분 전 위치)` : '') +
    ` https://maps.google.com/?q=${lat},${lng}`
  );
};

export const phoneForUrl = (phone: string) => phone.replace(/[^0-9+]/g, '');

// 문자 앱 링크: iOS 는 'sms:번호&body=', Android 는 'sms:번호?body=' 형식을 사용
export const smsUrl = (phone: string, body: string, os: string) =>
  'sms:' + phone + (os === 'ios' ? '&' : '?') + 'body=' + encodeURIComponent(body);

export type EmergencyContact = {name: string; phone: string};

export const parseContact = (raw: string | null): EmergencyContact | null => {
  if (!raw) {
    return null;
  }
  try {
    const c = JSON.parse(raw);
    const phone = typeof c?.phone === 'string' ? c.phone.trim() : '';
    return phone ? {name: String(c?.name || '').trim(), phone} : null;
  } catch (e) {
    return null;
  }
};
