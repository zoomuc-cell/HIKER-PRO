import {useSyncExternalStore} from 'react';

// 지금 기록 중인 활동 이름. 홈 화면이 '기록 중'을 보여 주는 데 쓴다.
let current: string | null = null;
const listeners = new Set<() => void>();

export const setTrackingStatus = (label: string | null) => {
  if (current === label) {
    return;
  }
  current = label;
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useTrackingStatus = () => useSyncExternalStore(subscribe, () => current);
