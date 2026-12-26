import {PermissionsAndroid, Platform} from 'react-native';
import LocationService from '../services/LocationService';
import {hasIosLocationPermission} from './permissions';

const FRESH_LOCATION_TIMEOUT_MS = 10000;

// 이미 위치 권한이 있을 때만 true (새 권한 팝업을 띄우지 않음)
const hasLocationPermission = async (): Promise<boolean> => {
  if (Platform.OS === 'ios') {
    return hasIosLocationPermission();
  }
  if (Platform.OS !== 'android') {
    return true;
  }
  try {
    return await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    );
  } catch (e) {
    return false;
  }
};

// 현재 위치 1회 요청 (권한이 없거나 10초 안에 못 받으면 null)
export const fetchFreshLocation = async (): Promise<any | null> => {
  if (!(await hasLocationPermission())) {
    return null;
  }
  try {
    return await Promise.race([
      LocationService.getCurrentPosition(),
      new Promise<null>(resolve =>
        setTimeout(() => resolve(null), FRESH_LOCATION_TIMEOUT_MS),
      ),
    ]);
  } catch (e) {
    return null;
  }
};
