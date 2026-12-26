import {describe, expect, it} from '@jest/globals';
import {
  locationNote,
  parseContact,
  smsUrl,
  sosMessage,
  spokenLocation,
  toSosLocation,
} from '../src/utils/sos';
import {profileAltitudes, terrainHeights} from '../src/utils/insights';

const NOW = 1_800_000_000_000;
const loc = {latitude: 37.658412, longitude: 126.978021, accuracy: 8.4, timestamp: NOW};

describe('SOS location', () => {
  it('rejects old, inaccurate and empty positions', () => {
    expect(toSosLocation(loc, NOW)).toEqual(loc);
    expect(toSosLocation({...loc, timestamp: NOW - 11 * 60000}, NOW)).toBeNull();
    expect(toSosLocation({...loc, accuracy: 101}, NOW)).toBeNull();
    expect(toSosLocation({...loc, latitude: 0, longitude: 0}, NOW)).toBeNull();
    expect(toSosLocation(null, NOW)).toBeNull();
  });

  it('always tells the rescuer where, or that the position is unknown', () => {
    expect(sosMessage(loc, NOW)).toBe(
      '긴급 구조 요청! 위치: 위도 37.658412, 경도 126.978021 https://maps.google.com/?q=37.658412,126.978021',
    );
    expect(sosMessage({...loc, timestamp: NOW - 3 * 60000}, NOW)).toContain('(약 3분 전 위치)');
    expect(sosMessage(null, NOW)).toBe('긴급 구조 요청! 위치 확인 불가 - 전화 요망');
  });

  it('reads the position in words for a phone call', () => {
    expect(spokenLocation(loc)).toEqual({latitude: '북위 37.65841', longitude: '동경 126.97802'});
    expect(locationNote(loc, NOW)).toBe('오차 약 8m, 방금 확인');
    expect(locationNote({...loc, timestamp: NOW - 2 * 60000}, NOW)).toBe('오차 약 8m, 2분 전 위치');
  });

  it('builds the SMS link each platform understands', () => {
    expect(smsUrl('119', '가', 'ios')).toBe('sms:119&body=%EA%B0%80');
    expect(smsUrl('119', '가', 'android')).toBe('sms:119?body=%EA%B0%80');
  });

  it('ignores a broken or empty saved contact', () => {
    expect(parseContact('{')).toBeNull();
    expect(parseContact('{"name":"가족","phone":" "}')).toBeNull();
    expect(parseContact('{"name":"가족","phone":"010-1234-5678"}')).toEqual({name: '가족', phone: '010-1234-5678'});
  });
});

describe('terrain shape', () => {
  it('keeps small GPS altitude noise flat and lets big climbs fill the height', () => {
    expect(terrainHeights([100, 105, 100], 100)).toEqual([0, 0.05, 0]);
    expect(terrainHeights([100, 700], 600)).toEqual([0, 1]);
    expect(terrainHeights([], 100)).toEqual([]);
    expect(profileAltitudes(null)).toEqual([]);
  });
});
