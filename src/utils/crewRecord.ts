// 내 활동 기록을 크루에 올릴 때 보낼 내용 만들기
// - 기록 원본은 폰에만 있다. 크루에는 요약과 (고른 경우) 가린 경로만 보낸다.
// - 출발·도착 가리기: 처음과 끝에서 hideMeters 안쪽 점을 뺀다. 집 위치가 드러나지 않게 하려는 것.
import type {RoutePoint} from '../services/ActivityStore';

export type CrewActivityKind = 'hiking' | 'running' | 'cycling' | 'walking' | 'building';

export type CrewActivityUpload = {
  kind: CrewActivityKind;
  distance_m: number;
  duration_s: number;
  ascent_m: number | null;
  started_at: string;
  route: {lat: number; lng: number}[] | null;
};

export const DEFAULT_HIDE_METERS = 500;
export const MAX_UPLOAD_POINTS = 500;

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;
export const distanceMeters = (a: {latitude: number; longitude: number}, b: {latitude: number; longitude: number}) => {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

// 처음 점과 마지막 점에서 직선거리 hideMeters 안에 있는 점을 모두 뺀다 (경로가 되돌아와도 다시 들어오면 빠짐)
export const hideRouteEnds = (points: RoutePoint[], hideMeters = DEFAULT_HIDE_METERS): RoutePoint[] => {
  if (points.length === 0 || hideMeters <= 0) {
    return points.slice();
  }
  const start = points[0];
  const end = points[points.length - 1];
  return points.filter(p => distanceMeters(p, start) > hideMeters && distanceMeters(p, end) > hideMeters);
};

// 점이 너무 많으면 고르게 줄인다 (첫 점과 끝 점은 남김)
export const thinPoints = <T>(points: T[], max = MAX_UPLOAD_POINTS): T[] => {
  if (points.length <= max) {
    return points.slice();
  }
  const out: T[] = [];
  const step = (points.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) {
    out.push(points[Math.round(i * step)]);
  }
  return out;
};

// 누적 상승 고도 (1m 미만 흔들림은 무시)
export const ascentMeters = (points: RoutePoint[]) => {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const diff = (Number(points[i].altitude) || 0) - (Number(points[i - 1].altitude) || 0);
    if (diff >= 1) {
      total += diff;
    }
  }
  return Math.round(total);
};

const KINDS: CrewActivityKind[] = ['hiking', 'running', 'cycling', 'walking', 'building'];

// record: 활동 기록 화면(TrackingScreen)이 저장하는 ActivityRecord 요약 (distanceM·durationSec·elevationM·startedAt)
export const buildCrewActivityUpload = (
  record: {activityType?: string; distanceM?: number; durationSec?: number; elevationM?: number; startedAt?: number},
  points: RoutePoint[] | null,
  options: {shareRoute: boolean; hideMeters?: number},
): CrewActivityUpload => {
  const kind = KINDS.includes(record.activityType as CrewActivityKind) ? (record.activityType as CrewActivityKind) : 'hiking';
  const started = new Date(Number(record.startedAt) || Date.now());
  const safePoints = Array.isArray(points) ? points : [];
  let route: CrewActivityUpload['route'] = null;
  if (options.shareRoute && safePoints.length > 1) {
    const hidden = hideRouteEnds(safePoints, options.hideMeters ?? DEFAULT_HIDE_METERS);
    route = hidden.length > 1 ? thinPoints(hidden).map(p => ({lat: p.latitude, lng: p.longitude})) : null;
  }
  const elevation = Number(record.elevationM);
  return {
    kind,
    distance_m: Math.max(0, Math.round(Number(record.distanceM) || 0)),
    duration_s: Math.max(0, Math.round(Number(record.durationSec) || 0)),
    ascent_m: Number.isFinite(elevation) && elevation >= 0 ? Math.round(elevation) : safePoints.length > 1 ? ascentMeters(safePoints) : null,
    started_at: started.toISOString(),
    route,
  };
};
