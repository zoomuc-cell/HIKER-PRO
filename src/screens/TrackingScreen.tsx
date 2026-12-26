import React, {useEffect, useMemo, useRef, useState} from 'react';
import {View, StyleSheet, ScrollView, StatusBar, TouchableOpacity, Alert, AppState, Image, Linking, Modal, PermissionsAndroid, Platform} from 'react-native';
import type {ScrollViewInstance} from 'react-native';
import MapView, {Marker, Polyline, PROVIDER_GOOGLE} from 'react-native-maps';
import {launchCamera} from 'react-native-image-picker';
import ReactNativeBlobUtil from 'react-native-blob-util';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Text, Button, ProgressBar} from 'react-native-paper';
import {useIsFocused} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import LocationService from '../services/LocationService';
import {cameraErrorMessage, requestCameraPermission, requestLocationPermission} from '../utils/permissions';
import {exportActivityGpx} from '../utils/gpx';
import {usePro} from '../services/ProService';
import ProUpgradeModal from '../components/ProUpgradeModal';
import RecordingView from '../components/RecordingView';
import HistoryRow from '../components/HistoryRow';
import {setTrackingStatus} from '../services/trackingStatus';
import {colors} from '../theme';
import {
  clearDraft,
  deleteActivity,
  loadActivitySummaries,
  loadDraft,
  loadRoutePoints,
  saveActivity,
  saveDraft,
  type TrackingDraft,
} from '../services/ActivityStore';
import {startTrackingNotification, stopTrackingNotification} from '../services/TrackingForeground';
import {resolveAppFileUri, toStoredFileRef} from '../utils/appFiles';
import {
  WEEKLY_GOAL_KEY,
  WEEKLY_GOAL_OPTIONS_KM,
  activityStreak,
  elevationProfile,
  findNewRecords,
  formatDuration,
  formatKm,
  formatPace,
  goalProgress,
  isShortActivity,
  kmSplits,
  monthTrend,
  parseWeeklyGoal,
  profileAltitudes,
  weekTrend,
} from '../utils/insights';

const VISITED_KEY = 'hiker_visited_regions';
// 기록 중 임시 저장 주기 (앱이 꺼져도 이 간격 안의 기록만 잃는다)
const DRAFT_SAVE_INTERVAL_MS = 60 * 1000;
// 정확도가 이보다 나쁜 위치는 거리·고도 계산에서 뺀다
const MAX_POINT_ACCURACY_M = 50;
// 고도가 이만큼 이상 오른 경우에만 상승 고도로 센다 (GPS 고도의 잔떨림 제거)
const ELEVATION_STEP_M = 3;

type ActivityType =
  | 'hiking'
  | 'building'
  | 'walking'
  | 'running'
  | 'cycling';

type TrackingPoint = {
  latitude: number;
  longitude: number;
  altitude: number;
  timestamp: number;
};

type ActivityPhoto = {
  id: string;
  uri: string;
  timestamp: number;
  latitude?: number;
  longitude?: number;
};

type ActivityRecord = {
  id: string;
  activityType: ActivityType;
  activityLabel: string;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  distanceM: number;
  elevationM: number;
  calories: number;
  weightKgUsed?: number;
  calorieMethodVersion?: string;
  locationLabel: string;
  startLatitude: number;
  startLongitude: number;
  endLatitude: number;
  endLongitude: number;
  visitedRegionKeys: string[];
  pointsCount: number;
  estimatedFloors?: number;
  routePoints?: TrackingPoint[];
  hasRoute?: boolean;
  photos?: ActivityPhoto[];
  // 기록 목록에 그리는 간단한 고도 모양
  profile?: number[];
};

const ACTIVITY_META: Record<
  ActivityType,
  {label: string; icon: string; color: string; caloriesPerKm: number}
> = {
  hiking: {
    label: '등산',
    icon: 'terrain',
    color: '#2E7D32',
    caloriesPerKm: 70,
  },
  building: {
    label: '빌딩 오르기',
    icon: 'office-building',
    color: '#6A1B9A',
    caloriesPerKm: 65,
  },
  walking: {
    label: '걷기',
    icon: 'walk',
    color: '#00897B',
    caloriesPerKm: 45,
  },
  running: {
    label: '러닝',
    icon: 'run',
    color: '#EF6C00',
    caloriesPerKm: 75,
  },
  cycling: {
    label: '자전거',
    icon: 'bike',
    color: '#1565C0',
    caloriesPerKm: 35,
  },
};

// 경로에서 산 모양을 읽어 올 예전 기록 수 (그보다 오래된 기록은 종목 아이콘으로 보여 준다)
const SHAPE_LOAD_LIMIT = 20;
// 기록 중 고도 그래프를 다시 그리는 간격(초)
const LIVE_PROFILE_INTERVAL_SEC = 5;

type HistoryPeriod = 'daily' | 'weekly' | 'monthly' | 'all';

const PERIODS: [HistoryPeriod, string][] = [
  ['daily', '오늘'],
  ['weekly', '이번 주'],
  ['monthly', '이번 달'],
  ['all', '전체'],
];

const TrackingScreen = ({navigation, route}: any) => {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [selectedActivity, setSelectedActivity] =
    useState<ActivityType>(route?.params?.activityType || 'hiking');
  const [historyPeriod, setHistoryPeriod] = useState<HistoryPeriod>('monthly');
  const [isTracking, setIsTracking] = useState(false);
  const [distance, setDistance] = useState(0);
  const [duration, setDuration] = useState(0);
  const [elevation, setElevation] = useState(0);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [history, setHistory] = useState<ActivityRecord[]>([]);
  const [photos, setPhotos] = useState<ActivityPhoto[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<ActivityRecord | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<ActivityPhoto | null>(null);
  const [gpxUpgradeVisible, setGpxUpgradeVisible] = useState(false);
  const [weeklyGoalKm, setWeeklyGoalKm] = useState(10);
  const [goalEditing, setGoalEditing] = useState(false);
  const pro = usePro();

  useEffect(() => {
    AsyncStorage.getItem(WEEKLY_GOAL_KEY)
      .then(raw => setWeeklyGoalKm(parseWeeklyGoal(raw)))
      .catch(() => {});
  }, []);

  const changeWeeklyGoal = (km: number) => {
    setWeeklyGoalKm(km);
    setGoalEditing(false);
    AsyncStorage.setItem(WEEKLY_GOAL_KEY, String(km)).catch(() => {});
  };

  // 저장된 기록 하나 지우기 (0km 같은 잘못된 기록 정리용)
  const confirmDeleteRecord = (item: ActivityRecord) => {
    Alert.alert(
      '기록 삭제',
      `${new Date(item.startedAt).getMonth() + 1}월 ${new Date(item.startedAt).getDate()}일 ${item.activityLabel} 기록(${formatKm(item.distanceM)})을 지울까요? 되돌릴 수 없습니다.`,
      [
        {text: '취소', style: 'cancel'},
        {
          text: '삭제',
          style: 'destructive',
          onPress: async () => {
            try {
              setHistory(await deleteActivity(item.id));
              setSelectedRecord(null);
              setSelectedPhoto(null);
            } catch (error) {
              Alert.alert('기록 삭제', '기록을 지우지 못했습니다. 다시 시도해 주세요.');
            }
          },
        },
      ],
    );
  };

  const exportGpx = async (record: ActivityRecord) => {
    if (!pro.isPro) {
      setGpxUpgradeVisible(true);
      return;
    }
    const routePoints = record.routePoints || (await loadRoutePoints(record));
    if (routePoints.length < 2) {
      Alert.alert('GPX 내보내기', '이 활동에는 내보낼 경로가 없습니다.');
      return;
    }
    try {
      await exportActivityGpx({...record, routePoints});
    } catch (error: any) {
      Alert.alert('GPX 내보내기', error?.message || 'GPX 파일을 만들지 못했습니다.');
    }
  };
  const [cameraBusy, setCameraBusy] = useState(false);

  const watchRef = useRef<{remove: () => void} | null>(null);
  const pointsRef = useRef<TrackingPoint[]>([]);
  const photosRef = useRef<ActivityPhoto[]>([]);
  const cameraBusyRef = useRef(false);
  const lastLocationRef = useRef<{latitude: number; longitude: number; timestamp: number; accuracy: number} | null>(null);
  // 마지막으로 받은 위치의 정확도와 받은 시각 (기록에 쓰지 않은 부정확한 위치도 포함)
  const lastFixRef = useRef<{accuracy: number; at: number} | null>(null);
  const startingRef = useRef(false);
  // 끝낸 기록을 저장하는 중이면 그 작업. 새 기록은 이것이 끝난 뒤에 시작한다.
  const finishingRef = useRef<Promise<void> | null>(null);
  const distanceRef = useRef(0);
  const elevationRef = useRef(0);
  // 상승 고도 계산 기준 고도 (ELEVATION_STEP_M 이상 오르면 그만큼 더하고 기준을 올린다)
  const elevationAnchorRef = useRef<number | null>(null);
  const draftTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isTrackingRef = useRef(false);
  const startTimeRef = useRef<number | null>(null);
  const activityRef = useRef<ActivityType>('hiking');
  const activityWeightKgRef = useRef(70);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const historySectionYRef = useRef(0);

  // 프로필 '등산 히스토리'에서 navigate('Track', {historyRequestId}) 로 진입: 전체 기록을 보여 주고 기록 목록으로 스크롤
  const historyRequestId = route?.params?.historyRequestId;
  useEffect(() => {
    if (!historyRequestId) {
      return;
    }
    setHistoryPeriod('all');
    loadHistory();
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({y: historySectionYRef.current, animated: true});
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyRequestId]);

  useEffect(() => {
    loadHistory();
    // 홈에서 시작을 눌러 들어온 경우는 아래 activityRequestId 처리에서 묻는다
    if (!route?.params?.activityRequestId) {
      offerDraftRecovery();
    }

    // 백그라운드로 갈 때 바로 임시 저장 (iOS·Android 가 앱을 종료해도 그때까지의 기록은 남는다)
    const appStateSub = AppState.addEventListener('change', state => {
      if (state !== 'active' && isTrackingRef.current) {
        persistDraft();
      }
    });

    return () => {
      appStateSub.remove();
      stopDraftTimer();
      if (watchRef.current) {
        watchRef.current.remove();
        watchRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    activityRef.current = selectedActivity;
  }, [selectedActivity]);

  // 홈에서 활동을 누르면 바로 기록을 시작한다.
  // 저장되지 않은 지난 기록이 있으면 새 기록이 덮어쓰지 않도록 그것부터 처리한다.
  const activityRequestId = route?.params?.activityRequestId;
  useEffect(() => {
    const requested = route?.params?.activityType as ActivityType | undefined;
    if (!activityRequestId || !requested || !ACTIVITY_META[requested]) {
      return;
    }
    const begin = async () => {
      await finishingRef.current;
      if (isTrackingRef.current || startingRef.current) {
        return;
      }
      if (!(await offerDraftRecovery(requested))) {
        await startTracking(requested);
      }
    };
    begin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activityRequestId]);

  useEffect(() => {
    setTrackingStatus(isTracking ? ACTIVITY_META[selectedActivity].label : null);
  }, [isTracking, selectedActivity]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;

    if (isTracking && startTime) {
      interval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        setDuration(elapsed);
      }, 1000);
    }

    return () => {
      if (interval) {
        clearInterval(interval);
      }
    };
  }, [isTracking, startTime]);

  const loadHistory = async () => {
    try {
      setHistory(await loadActivitySummaries());
    } catch (error) {
      console.error('Failed to load activity history:', error);
      setHistory([]);
    }
  };

  const openRecord = async (item: ActivityRecord) => {
    setSelectedPhoto(null);
    const routePoints = await loadRoutePoints(item);
    setSelectedRecord({...item, routePoints});
  };

  const toRadians = (value: number) => (value * Math.PI) / 180;

  const getDistanceMeters = (a: TrackingPoint, b: TrackingPoint) => {
    const R = 6371000;
    const dLat = toRadians(b.latitude - a.latitude);
    const dLng = toRadians(b.longitude - a.longitude);
    const lat1 = toRadians(a.latitude);
    const lat2 = toRadians(b.latitude);

    const x =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) *
        Math.cos(lat2) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);

    const c = 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
    return R * c;
  };

  const estimateCalories = (
    distanceM: number,
    elevationM: number,
    durationSec: number,
    activityType: ActivityType,
    weightKg: number,
  ) => {
    const durationHours = Math.max(0, durationSec) / 3600;
    const safeWeightKg =
      Number.isFinite(weightKg) && weightKg >= 25 && weightKg <= 300
        ? weightKg
        : 70;

    const baseMet: Record<ActivityType, number> = {
      hiking: 6.0,
      building: 8.0,
      walking: 3.5,
      running: 8.3,
      cycling: 6.8,
    };

    let met = baseMet[activityType];

    if (durationHours > 0 && distanceM > 0) {
      const speedKmh = distanceM / 1000 / durationHours;

      if (activityType === 'walking') {
        if (speedKmh >= 6.5) met = 5.0;
        else if (speedKmh >= 5.0) met = 4.3;
        else if (speedKmh < 3.0) met = 2.8;
      } else if (activityType === 'running') {
        if (speedKmh >= 12.0) met = 11.5;
        else if (speedKmh >= 10.0) met = 10.0;
        else if (speedKmh >= 8.0) met = 8.3;
        else met = 6.0;
      } else if (activityType === 'cycling') {
        if (speedKmh >= 24.0) met = 10.0;
        else if (speedKmh >= 19.0) met = 8.0;
        else if (speedKmh >= 14.0) met = 6.8;
        else met = 4.0;
      }
    }

    const timeCalories = met * safeWeightKg * durationHours;

    const elevationFactor =
      activityType === 'building'
        ? 0.10
        : activityType === 'hiking'
          ? 0.07
          : 0.03;

    const elevationCalories =
      Math.max(0, elevationM) * safeWeightKg * elevationFactor / 70;

    return Math.max(0, Math.round(timeCalories + elevationCalories));
  };

  const makeRegionKey = (point: TrackingPoint) =>
    `${point.latitude.toFixed(2)},${point.longitude.toFixed(2)}`;

  const makeLocationLabel = (point?: TrackingPoint) => {
    if (!point) {
      return '위치 기록';
    }
    return `${point.latitude.toFixed(3)}, ${point.longitude.toFixed(3)}`;
  };

  const estimateFloors = (elevationM: number) => {
    return Math.max(0, Math.round(elevationM / 3));
  };

  const pushLocation = (location: any) => {
    const point: TrackingPoint = {
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
      altitude: Number(location.altitude || 0),
      timestamp: Number(location.timestamp || Date.now()),
    };

    if (
      Number.isNaN(point.latitude) ||
      Number.isNaN(point.longitude) ||
      !Number.isFinite(point.latitude) ||
      !Number.isFinite(point.longitude)
    ) {
      return;
    }

    // 정확도가 나쁜 위치(실내, 계곡 등)는 경로가 지그재그로 튀어 거리·고도가 부풀려지므로 버린다
    const accuracy = Number(location.accuracy);
    if (Number.isFinite(accuracy)) {
      lastFixRef.current = {accuracy, at: Date.now()};
    }
    if (Number.isFinite(accuracy) && accuracy > MAX_POINT_ACCURACY_M) {
      return;
    }

    const prev = pointsRef.current[pointsRef.current.length - 1];

    if (prev) {
      const segment = getDistanceMeters(prev, point);
      const seconds = Math.max(1, (point.timestamp - prev.timestamp) / 1000);
      // 위치가 잠시 끊겼다 이어진 경우도 거리에 넣되, 걷기·자전거로 불가능한 순간이동(초속 30m 초과)은 뺀다
      if (segment > 0.5 && segment / seconds < 30) {
        distanceRef.current += segment;
        setDistance(distanceRef.current);
      }
    }

    // 상승 고도: 기준 고도보다 ELEVATION_STEP_M 이상 올랐을 때만 더한다. 내려가면 기준을 낮춘다.
    {
      const anchor = elevationAnchorRef.current;
      if (anchor === null) {
        elevationAnchorRef.current = point.altitude;
      } else if (point.altitude - anchor >= ELEVATION_STEP_M) {
        elevationRef.current += point.altitude - anchor;
        elevationAnchorRef.current = point.altitude;
        setElevation(elevationRef.current);
      } else if (anchor - point.altitude >= ELEVATION_STEP_M) {
        elevationAnchorRef.current = point.altitude;
      }
    }

    pointsRef.current.push(point);
    lastLocationRef.current = {
      latitude: point.latitude,
      longitude: point.longitude,
      timestamp: point.timestamp,
      accuracy: Number(location.accuracy || 999),
    };
  };

  const takeActivityPhoto = async () => {
    if (!isTracking || cameraBusyRef.current) return;
    cameraBusyRef.current = true;
    setCameraBusy(true);
    try {
      if (Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
        );
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert('카메라 권한', '사진 촬영을 위해 카메라 권한이 필요합니다.');
          return;
        }
      } else if (Platform.OS === 'ios' && !(await requestCameraPermission())) {
        return;
      }
      const result = await launchCamera({
        mediaType: 'photo',
        includeBase64: true,
        saveToPhotos: false,
        maxWidth: 1600,
        maxHeight: 1600,
        quality: 0.8,
      });
      if (result.didCancel) return;
      if (result.errorCode) {
        Alert.alert('사진 촬영 실패', cameraErrorMessage(result.errorCode, result.errorMessage));
        return;
      }
      const asset = result.assets?.[0];
      if (!asset?.base64) {
        Alert.alert('사진 저장 실패', '촬영한 사진 데이터를 받지 못했습니다.');
        return;
      }
      const capturedAt = Date.now();
      const directory = ReactNativeBlobUtil.fs.dirs.DocumentDir + '/hiker_activity_photos';
      await ReactNativeBlobUtil.fs.mkdir(directory).catch(async () => {
        if (!(await ReactNativeBlobUtil.fs.exists(directory))) throw new Error('사진 폴더 생성 실패');
      });
      const path = directory + '/photo_' + capturedAt + '_' + Math.floor(Math.random() * 1000000) + '.jpg';
      await ReactNativeBlobUtil.fs.writeFile(path, asset.base64, 'base64');
      // iOS 는 앱 업데이트 때 앱 폴더 경로가 바뀌므로 Documents 아래 상대 경로만 저장한다
      const location = lastLocationRef.current;
      const validLocation = location &&
        capturedAt - location.timestamp <= 30000 &&
        location.accuracy <= 50 &&
        Number.isFinite(location.latitude) && Number.isFinite(location.longitude);
      const photo: ActivityPhoto = {
        id: 'photo_' + capturedAt,
        uri: toStoredFileRef(path),
        timestamp: capturedAt,
        ...(validLocation ? {latitude: location!.latitude, longitude: location!.longitude} : {}),
      };
      photosRef.current = [...photosRef.current, photo];
      setPhotos([...photosRef.current]);
      persistDraft();
    } catch (error) {
      console.error('Activity photo error:', error);
      Alert.alert('사진 저장 실패', '사진을 저장하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      cameraBusyRef.current = false;
      setCameraBusy(false);
    }
  };

  // ---- 기록 중 임시 저장 / 복구 ----

  const persistDraft = async () => {
    const startedAt = startTimeRef.current;
    if (!isTrackingRef.current || !startedAt) {
      return;
    }
    try {
      await saveDraft({
        activityType: activityRef.current,
        startedAt,
        distanceM: distanceRef.current,
        elevationM: elevationRef.current,
        weightKg: activityWeightKgRef.current,
        points: pointsRef.current,
        photos: photosRef.current,
      });
    } catch (error) {
      console.warn('Failed to save tracking draft:', error);
    }
  };

  const startDraftTimer = () => {
    stopDraftTimer();
    draftTimerRef.current = setInterval(persistDraft, DRAFT_SAVE_INTERVAL_MS);
  };

  const stopDraftTimer = () => {
    if (draftTimerRef.current) {
      clearInterval(draftTimerRef.current);
      draftTimerRef.current = null;
    }
  };

  // 지난번에 기록 중 앱이 꺼졌으면 이어서 기록하거나 저장할지 묻는다. 물었으면 true.
  // nextActivity 가 있으면 지난 기록을 처리한 뒤 그 활동을 시작한다.
  const offerDraftRecovery = async (nextActivity?: ActivityType): Promise<boolean> => {
    const draft = await loadDraft();
    if (!draft || isTrackingRef.current) {
      return false;
    }
    const startNext = () => {
      if (nextActivity) {
        startTracking(nextActivity);
      }
    };
    const type = (ACTIVITY_META as any)[draft.activityType] ? (draft.activityType as ActivityType) : 'hiking';
    const started = new Date(draft.startedAt);
    const km = (draft.distanceM / 1000).toFixed(2);
    Alert.alert(
      '기록 중이던 활동이 있습니다',
      `${started.getMonth() + 1}월 ${started.getDate()}일 ${started.getHours()}시 ${String(started.getMinutes()).padStart(2, '0')}분에 시작한 ${ACTIVITY_META[type].label} 기록(${km}km)이 저장되지 않은 채 앱이 종료되었습니다.`,
      [
        {
          text: '삭제',
          style: 'destructive',
          onPress: () =>
            Alert.alert('기록 삭제', '이 기록을 지울까요? 되돌릴 수 없습니다.', [
              {text: '취소', style: 'cancel', onPress: () => offerDraftRecovery(nextActivity)},
              {text: '삭제', style: 'destructive', onPress: () => clearDraft().then(startNext)},
            ]),
        },
        {
          text: '지금까지 저장',
          onPress: async () => {
            if (await saveDraftAsActivity(draft, type)) {
              startNext();
            }
          },
        },
        {text: '이어서 기록', onPress: () => startTracking(type, draft)},
      ],
      {cancelable: false},
    );
    return true;
  };

  const saveDraftAsActivity = async (draft: TrackingDraft, type: ActivityType): Promise<boolean> => {
    const ok = await finalizeActivity({
      activityType: type,
      startedAt: draft.startedAt,
      endedAt: Math.max(draft.savedAt, draft.startedAt),
      distanceM: draft.distanceM,
      elevationM: draft.elevationM,
      weightKg: draft.weightKg,
      points: draft.points as TrackingPoint[],
      photos: draft.photos as ActivityPhoto[],
    });
    if (ok) {
      Alert.alert('저장 완료', '앱이 종료되기 전까지의 기록을 저장했습니다.');
    }
    return ok;
  };

  const showLocationSettingsAlert = () => {
    Alert.alert(
      '위치 권한이 필요합니다',
      Platform.OS === 'ios'
        ? '활동 경로를 기록하려면 설정 > Hiker Pro > 위치에서 "앱을 사용하는 동안"을 선택해 주세요.'
        : '활동 경로를 기록하려면 설정 > 앱 > Hiker Pro > 권한 > 위치에서 "앱 사용 중에만 허용"과 "정확한 위치"를 켜 주세요.',
      [
        {text: '취소', style: 'cancel'},
        {text: '설정 열기', onPress: () => Linking.openSettings().catch(() => {})},
      ],
    );
  };

  const startTracking = async (activityType?: ActivityType, resumeDraft?: TrackingDraft) => {
    // 권한 창이 떠 있는 동안 시작이 두 번 눌려도 한 번만 시작한다
    if (startingRef.current || isTrackingRef.current) {
      return;
    }
    startingRef.current = true;
    try {
      const permissionGranted = await requestLocationPermission();

      if (!permissionGranted) {
        showLocationSettingsAlert();
        return;
      }

      const nextActivity = activityType || selectedActivity;

      setSelectedActivity(nextActivity);
      activityRef.current = nextActivity;

      let activityWeightKg = resumeDraft?.weightKg || 70;
      if (!resumeDraft) {
        try {
          const savedUser = await AsyncStorage.getItem('hiker_user');
          if (savedUser) {
            const parsedUser = JSON.parse(savedUser);
            const savedWeight = Number(parsedUser?.weightKg);
            if (
              Number.isFinite(savedWeight) &&
              savedWeight >= 25 &&
              savedWeight <= 300
            ) {
              activityWeightKg = savedWeight;
            }
          }
        } catch (error) {
          console.warn('Failed to load profile weight for activity:', error);
        }
      }
      activityWeightKgRef.current = activityWeightKg;

      if (watchRef.current) {
        watchRef.current.remove();
        watchRef.current = null;
      }

      const now = Date.now();
      const startedAt = resumeDraft ? resumeDraft.startedAt : now;
      const resumedPoints = (resumeDraft?.points || []) as TrackingPoint[];

      pointsRef.current = [...resumedPoints];
      photosRef.current = [...((resumeDraft?.photos || []) as ActivityPhoto[])];
      lastLocationRef.current = null;
      lastFixRef.current = null;
      setPhotos([...photosRef.current]);
      distanceRef.current = resumeDraft?.distanceM || 0;
      elevationRef.current = resumeDraft?.elevationM || 0;
      elevationAnchorRef.current = resumedPoints.length
        ? resumedPoints[resumedPoints.length - 1].altitude
        : null;
      startTimeRef.current = startedAt;
      isTrackingRef.current = true;
      startingRef.current = false;

      setIsTracking(true);
      setStartTime(startedAt);
      setDistance(distanceRef.current);
      setDuration(Math.floor((now - startedAt) / 1000));
      setElevation(elevationRef.current);

      // Android: 상단 '활동 기록 중' 알림과 함께 포그라운드 서비스를 켜서 화면이 꺼져도 위치를 계속 받는다
      startTrackingNotification(ACTIVITY_META[nextActivity].label);

      try {
        await LocationService.startTracking();
      } catch (error) {
        // 실내에서 첫 GPS 위치를 얻지 못해도 활동 시간과 사진 기록은 계속합니다.
        console.warn('Initial GPS unavailable; continuing activity:', error);
      }

      // 첫 위치를 기다리는 동안 기록을 끝냈으면 위치 수신을 새로 켜지 않는다
      if (!isTrackingRef.current || startTimeRef.current !== startedAt) {
        return;
      }

      const initial = LocationService.getLastKnownLocation();
      if (
        initial &&
        Number(initial.timestamp) >= now - 30000 &&
        Number(initial.accuracy) <= 50
      ) {
        pushLocation(initial);
      }

      watchRef.current = LocationService.watchPosition((location: any) => {
        pushLocation(location);
      });

      await persistDraft();
      startDraftTimer();
    } catch (error) {
      console.error('Failed to start tracking:', error);
      isTrackingRef.current = false;
      stopDraftTimer();
      stopTrackingNotification();
      setIsTracking(false);
      setStartTime(null);
      startTimeRef.current = null;
    } finally {
      startingRef.current = false;
    }
  };

  type FinalizeInput = {
    activityType: ActivityType;
    startedAt: number;
    endedAt: number;
    distanceM: number;
    elevationM: number;
    weightKg: number;
    points: TrackingPoint[];
    photos: ActivityPhoto[];
    // 저장 뒤 신기록이면 알려 줄지 (활동 종료 버튼으로 끝낼 때만)
    announceRecords?: boolean;
  };

  // 활동을 기록 목록에 저장한다. 성공하면 임시 저장본을 지우고 true.
  // 실패하면 임시 저장본을 남겨 두고(다음에 앱을 열면 다시 저장할 수 있음) 알림창을 띄운다.
  const finalizeActivity = async (input: FinalizeInput): Promise<boolean> => {
    const {activityType: finalActivity, startedAt, endedAt, points} = input;
    const finalDuration = Math.max(0, Math.floor((endedAt - startedAt) / 1000));
    const firstPoint = points[0];
    const lastPoint = points[points.length - 1] || firstPoint;

    const visitedRegionKeys = Array.from(
      new Set(points.map(point => makeRegionKey(point))),
    );

    const record: ActivityRecord = {
      id: `activity_${endedAt}`,
      activityType: finalActivity,
      activityLabel: ACTIVITY_META[finalActivity].label,
      startedAt,
      endedAt,
      durationSec: finalDuration,
      distanceM: Math.round(input.distanceM),
      elevationM: Math.round(input.elevationM),
      calories: estimateCalories(
        input.distanceM,
        input.elevationM,
        finalDuration,
        finalActivity,
        input.weightKg,
      ),
      weightKgUsed: input.weightKg,
      calorieMethodVersion: 'CALORIE_MET_V1',
      locationLabel: makeLocationLabel(firstPoint),
      startLatitude: firstPoint?.latitude || 0,
      startLongitude: firstPoint?.longitude || 0,
      endLatitude: lastPoint?.latitude || 0,
      endLongitude: lastPoint?.longitude || 0,
      visitedRegionKeys,
      pointsCount: points.length,
      estimatedFloors:
        finalActivity === 'building'
          ? estimateFloors(Math.round(input.elevationM))
          : undefined,
      routePoints: points,
      photos: input.photos,
      profile: profileAltitudes(elevationProfile(points, 24)),
    };

    let newRecords: ReturnType<typeof findNewRecords> = [];
    try {
      const saved = await saveActivity(record);
      setHistory(saved);
      if (input.announceRecords) {
        newRecords = findNewRecords(
          saved.filter(item => item.id !== record.id),
          record,
        );
      }
    } catch (error) {
      console.error('Failed to save activity result:', error);
      try {
        await saveDraft({
          activityType: finalActivity,
          startedAt,
          distanceM: input.distanceM,
          elevationM: input.elevationM,
          weightKg: input.weightKg,
          points,
          photos: input.photos,
        });
      } catch (e) {}
      Alert.alert(
        '기록 저장 실패',
        '활동 기록을 저장하지 못했습니다. 기록은 임시로 보관했으니, 앱을 다시 열면 저장을 다시 시도할 수 있습니다.\n기기 저장 공간이 부족한지 확인해 주세요.',
      );
      return false;
    }

    await clearDraft();

    // 방문 지역은 부가 정보라 실패해도 기록 저장에는 영향을 주지 않는다
    try {
      const rawVisited = await AsyncStorage.getItem(VISITED_KEY);
      const existingVisited = rawVisited ? JSON.parse(rawVisited) : [];
      const nextVisited = Array.from(
        new Set([
          ...(Array.isArray(existingVisited) ? existingVisited : []),
          ...visitedRegionKeys,
        ]),
      );
      await AsyncStorage.setItem(VISITED_KEY, JSON.stringify(nextVisited));
    } catch (error) {
      console.warn('Failed to save visited regions:', error);
    }

    if (newRecords.length > 0) {
      Alert.alert(
        '🎉 신기록 달성!',
        `${record.activityLabel} ` +
          newRecords
            .map(item => `${item.label}: ${item.value} (이전 ${item.previous})`)
            .join('\n'),
      );
    }
    return true;
  };

  const stopTracking = () => {
    if (!finishingRef.current) {
      finishingRef.current = finishTracking().finally(() => {
        finishingRef.current = null;
      });
    }
    return finishingRef.current;
  };

  const finishTracking = async () => {
    if (cameraBusyRef.current) {
      Alert.alert('사진 저장 중', '사진 저장이 끝난 뒤 활동을 종료해 주세요.');
      return;
    }
    const startedAt = startTimeRef.current;
    const endedAt = Date.now();

    isTrackingRef.current = false;
    stopDraftTimer();
    stopTrackingNotification();
    try {
      if (watchRef.current) {
        watchRef.current.remove();
        watchRef.current = null;
      }

      await LocationService.stopTracking();
    } catch (error) {
      console.error('Failed to stop tracking:', error);
    }

    setIsTracking(false);

    if (!startedAt) {
      setStartTime(null);
      return;
    }

    const finalDurationSec = Math.floor((endedAt - startedAt) / 1000);
    setDuration(finalDurationSec);

    // 너무 짧은 기록(1분 미만, 거의 움직이지 않음)은 저장할지 먼저 묻는다. 사진이 있으면 그냥 저장.
    if (
      photosRef.current.length === 0 &&
      isShortActivity(finalDurationSec, distanceRef.current, elevationRef.current)
    ) {
      const keep = await new Promise<boolean>(resolve =>
        Alert.alert(
          '기록이 아주 짧아요',
          `${formatDuration(finalDurationSec)} 동안 ${formatKm(distanceRef.current)} 이동했어요.\n이 기록을 저장할까요?`,
          [
            {text: '저장 안 함', style: 'destructive', onPress: () => resolve(false)},
            {text: '저장', onPress: () => resolve(true)},
          ],
          {cancelable: false},
        ),
      );
      if (!keep) {
        await clearDraft();
        setStartTime(null);
        startTimeRef.current = null;
        return;
      }
    }

    await finalizeActivity({
      announceRecords: true,
      activityType: activityRef.current,
      startedAt,
      endedAt,
      distanceM: distanceRef.current,
      elevationM: elevationRef.current,
      weightKg: activityWeightKgRef.current,
      points: [...pointsRef.current],
      photos: [...photosRef.current],
    });

    setStartTime(null);
    startTimeRef.current = null;
  };

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs}:${mins
      .toString()
      .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const currentMeta = ACTIVITY_META[selectedActivity];

  const now = new Date();

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );

  const startOfWeek = new Date(startOfToday);
  const dayOfWeek = startOfWeek.getDay();
  const daysFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  startOfWeek.setDate(startOfWeek.getDate() - daysFromMonday);

  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const periodStart =
    historyPeriod === 'daily'
      ? startOfToday
      : historyPeriod === 'weekly'
        ? startOfWeek
        : historyPeriod === 'monthly'
          ? startOfMonth
          : new Date(0);

  const periodHistory = history.filter(item => {
    const d = new Date(item.startedAt);
    return d >= periodStart && d <= now;
  });

  const periodCount = periodHistory.length;
  const periodDistance = periodHistory.reduce(
    (sum, item) => sum + item.distanceM,
    0,
  );
  const periodDuration = periodHistory.reduce(
    (sum, item) => sum + item.durationSec,
    0,
  );
  const periodCalories = periodHistory.reduce(
    (sum, item) => sum + item.calories,
    0,
  );
  const periodFloors = periodHistory.reduce(
    (sum, item) => sum + (item.estimatedFloors || 0),
    0,
  );

  const periodTitle = PERIODS.find(([period]) => period === historyPeriod)![1];

  const week = weekTrend(history, now);
  const month = monthTrend(history, now);
  const streak = activityStreak(history, now);
  const goalRatio = goalProgress(week.thisWeek.distanceM, weeklyGoalKm);
  const weekMaxM = Math.max(...week.dailyDistanceM, 1);
  // 비교할 지난 기록이 없으면 null
  const changeText = (pct: number | null, label: string, previousM: number) =>
    pct === null
      ? null
      : `${label}(${(previousM / 1000).toFixed(1)}km)보다 ${pct >= 0 ? '+' : ''}${pct}%`;

  // 경로 화면: 1km 구간 기록과 고도 그래프
  const routeSplits = useMemo(
    () => (selectedRecord?.routePoints ? kmSplits(selectedRecord.routePoints) : []),
    [selectedRecord],
  );
  const routeProfile = useMemo(
    () => (selectedRecord?.routePoints ? elevationProfile(selectedRecord.routePoints) : null),
    [selectedRecord],
  );
  const fastestSplit = routeSplits
    .filter(split => !split.partial)
    .reduce<number | null>((best, split) => (best === null || split.paceSecPerKm < best ? split.paceSecPerKm : best), null);
  const routeAvgPace =
    selectedRecord && selectedRecord.distanceM >= 100 && selectedRecord.durationSec > 0
      ? selectedRecord.durationSec / (selectedRecord.distanceM / 1000)
      : 0;

  // 기록 중 고도 그래프: 긴 산행에서도 가볍도록 몇 초마다만 다시 계산한다
  const liveTick = isTracking ? Math.floor(duration / LIVE_PROFILE_INTERVAL_SEC) : -1;
  const liveAltitudes = useMemo(
    () =>
      liveTick < 0
        ? []
        : (elevationProfile(pointsRef.current, 60)?.samples || []).map(sample => sample.altitude),
    [liveTick],
  );

  const gpsStatus = () => {
    const fix = lastFixRef.current;
    if (!fix) {
      return {text: 'GPS 찾는 중', good: false};
    }
    const minutes = Math.floor((Date.now() - fix.at) / 60000);
    if (minutes >= 1) {
      // 쉬느라 움직이지 않으면 새 위치가 오지 않으므로 경고 색은 쓰지 않는다
      return {text: `${minutes}분 전 위치`, good: fix.accuracy <= MAX_POINT_ACCURACY_M};
    }
    if (fix.accuracy > MAX_POINT_ACCURACY_M) {
      return {text: 'GPS 약함', good: false};
    }
    return {text: fix.accuracy <= 20 ? 'GPS 정확함' : 'GPS 보통', good: true};
  };

  if (isTracking) {
    return (
      <>
        {focused ? <StatusBar barStyle="dark-content" /> : null}
        <RecordingView
          label={currentMeta.label}
          distanceM={distance}
          time={formatTime(duration)}
          elevationM={elevation}
          floors={selectedActivity === 'building' ? estimateFloors(elevation) : undefined}
          altitudes={liveAltitudes}
          gps={gpsStatus()}
          photoCount={photos.length}
          cameraBusy={cameraBusy}
          onPhoto={takeActivityPhoto}
          onStop={stopTracking}
        />
      </>
    );
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={[styles.content, {paddingTop: insets.top + 12}]}>
      {focused ? <StatusBar barStyle="dark-content" /> : null}
      <Text style={styles.title} accessibilityRole="header">기록</Text>

      <View style={styles.weekHead}>
        <Text style={styles.weekKm}>{(week.thisWeek.distanceM / 1000).toFixed(1)}km</Text>
        <Text style={styles.weekSub}>이번 주, {week.thisWeek.count}번 활동</Text>
      </View>
      <View style={styles.weekBars}>
        {week.dailyDistanceM.map((meters, index) => {
          const today = index === week.todayIndex;
          return (
            <View
              key={index}
              style={styles.weekBarCol}
              accessible
              accessibilityLabel={`${'월화수목금토일'[index]}요일 ${(meters / 1000).toFixed(1)}킬로미터`}>
              <View style={styles.weekBarTrack}>
                <View
                  style={[
                    styles.weekBarFill,
                    {height: `${meters > 0 ? Math.max(6, (meters / weekMaxM) * 100) : 0}%`},
                    today && styles.weekBarToday,
                  ]}
                />
              </View>
              <Text style={[styles.weekBarLabel, today && styles.weekBarLabelToday]}>
                {'월화수목금토일'[index]}
              </Text>
            </View>
          );
        })}
      </View>
      {history.length > 0 ? (
        <Text style={styles.compare}>
          {[
            changeText(week.changePct, '지난주', week.lastWeek.distanceM),
            [
              `이번 달 ${(month.thisMonth.distanceM / 1000).toFixed(1)}km`,
              changeText(month.changePct, '지난달', month.lastMonth.distanceM),
            ]
              .filter(Boolean)
              .join(', '),
          ]
            .filter(Boolean)
            .join('\n')}
        </Text>
      ) : null}

      <View style={styles.goal}>
        <View style={styles.goalHead}>
          <View style={styles.goalText}>
            <Text style={styles.goalTitle}>주간 목표 {weeklyGoalKm}km</Text>
            <Text style={styles.goalSub}>
              {goalRatio >= 1
                ? '이번 주 목표를 채웠어요'
                : `${((weeklyGoalKm * 1000 - week.thisWeek.distanceM) / 1000).toFixed(1)}km 남았어요`}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="주간 목표 바꾸기"
            style={styles.goalEdit}
            onPress={() => setGoalEditing(!goalEditing)}>
            <Text style={styles.goalEditText}>{goalEditing ? '닫기' : '바꾸기'}</Text>
          </TouchableOpacity>
        </View>
        <ProgressBar progress={goalRatio} color={colors.pine} style={styles.goalBar} />
        {goalEditing && (
          <View style={styles.goalChips}>
            {WEEKLY_GOAL_OPTIONS_KM.map(km => {
              const active = km === weeklyGoalKm;
              return (
                <TouchableOpacity
                  key={km}
                  accessibilityRole="button"
                  accessibilityState={{selected: active}}
                  style={[styles.goalChip, active && styles.goalChipActive]}
                  onPress={() => changeWeeklyGoal(km)}>
                  <Text style={[styles.goalChipText, active && styles.goalChipTextActive]}>{km}km</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        {streak.current > 0 ? (
          <Text style={styles.streak}>
            {streak.current}일 연속 활동 중{streak.best > streak.current ? `, 최고 ${streak.best}일` : ''}.{' '}
            {streak.activeToday ? '오늘도 해냈어요.' : '오늘도 활동하면 이어져요.'}
          </Text>
        ) : null}
      </View>

      <View
        style={styles.periodTabs}
        onLayout={event => {
          historySectionYRef.current = event.nativeEvent.layout.y;
        }}>
        {PERIODS.map(([period, label]) => {
          const active = historyPeriod === period;
          return (
            <TouchableOpacity
              key={period}
              accessibilityRole="button"
              accessibilityState={{selected: active}}
              style={[styles.periodTab, active && styles.periodTabActive]}
              onPress={() => setHistoryPeriod(period)}>
              <Text
                style={[styles.periodTabText, active && styles.periodTabTextActive]}
                maxFontSizeMultiplier={1.3}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {periodHistory.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>
            {history.length === 0 ? '아직 기록이 없어요' : `${periodTitle} 기록이 없어요`}
          </Text>
          <Text style={styles.emptyText}>
            홈에서 등산, 걷기, 러닝을 시작하면 경로와 고도가 여기에 쌓입니다.
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.emptyButton}
            onPress={() => navigation.navigate('Home')}>
            <Text style={styles.emptyButtonText}>활동 시작하러 가기</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <Text style={styles.summary}>
            {periodCount}번, {(periodDistance / 1000).toFixed(1)}km, {formatDuration(periodDuration)},{' '}
            {periodCalories}kcal{periodFloors > 0 ? `, 빌딩 ${periodFloors}층` : ''}
          </Text>
          {periodHistory.slice(0, 100).map((item, index) => (
            <HistoryRow
              key={item.id}
              item={item}
              label={ACTIVITY_META[item.activityType]?.label || item.activityLabel}
              icon={ACTIVITY_META[item.activityType]?.icon || 'walk'}
              loadShape={index < SHAPE_LOAD_LIMIT}
              onPress={() => openRecord(item)}
            />
          ))}
        </>
      )}

      <Modal visible={!!selectedRecord} animationType="slide" onRequestClose={() => {setSelectedRecord(null); setSelectedPhoto(null);}}>
        <View style={[styles.routeModal, {paddingTop: insets.top, paddingBottom: insets.bottom}]}>
          <View style={styles.routeHeader}>
            <Text style={styles.routeTitle}>{selectedRecord?.activityLabel || '활동'} 기록</Text>
            <View style={styles.routeHeaderButtons}>
              {selectedRecord ? (
                <Button icon={pro.isPro ? 'export-variant' : 'lock'} onPress={() => exportGpx(selectedRecord)}>GPX</Button>
              ) : null}
              {selectedRecord ? (
                <Button textColor={colors.sosDark} onPress={() => confirmDeleteRecord(selectedRecord)}>삭제</Button>
              ) : null}
              <Button onPress={() => {setSelectedRecord(null); setSelectedPhoto(null);}}>닫기</Button>
            </View>
          </View>
          <ProUpgradeModal
            visible={gpxUpgradeVisible}
            featureName="GPX 경로 내보내기"
            onClose={() => setGpxUpgradeVisible(false)}
          />
          {selectedRecord?.routePoints && selectedRecord.routePoints.length > 0 ? (
            <MapView
              provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
              style={styles.routeMap}
              initialRegion={{
                latitude: selectedRecord.routePoints[0].latitude,
                longitude: selectedRecord.routePoints[0].longitude,
                latitudeDelta: 0.012,
                longitudeDelta: 0.012,
              }}>
              {selectedRecord.routePoints.length > 1 && (
                <Polyline coordinates={selectedRecord.routePoints} strokeColor={colors.pine} strokeWidth={4} />
              )}
              {selectedRecord.photos?.filter(photo => photo.latitude !== undefined && photo.longitude !== undefined).map(photo => (
                <Marker
                  key={photo.id}
                  coordinate={{latitude: photo.latitude!, longitude: photo.longitude!}}
                  onPress={() => setSelectedPhoto(photo)}
                  title="촬영 사진"
                  description={new Date(photo.timestamp).toLocaleString()} />
              ))}
            </MapView>
          ) : (
            <Text style={styles.noRouteText}>저장된 GPS 경로가 없습니다. 사진은 아래에서 확인할 수 있습니다.</Text>
          )}
          {selectedRecord && (routeSplits.length > 0 || routeProfile) ? (
            <ScrollView style={styles.routeInsights} contentContainerStyle={styles.routeInsightsContent}>
              <View style={styles.routeSummaryRow}>
                <View style={styles.routeSummaryItem}>
                  <Text style={styles.routeSummaryValue}>{formatKm(selectedRecord.distanceM)}</Text>
                  <Text style={styles.routeSummaryLabel}>거리</Text>
                </View>
                <View style={styles.routeSummaryItem}>
                  <Text style={styles.routeSummaryValue}>{formatDuration(selectedRecord.durationSec)}</Text>
                  <Text style={styles.routeSummaryLabel}>시간</Text>
                </View>
                <View style={styles.routeSummaryItem}>
                  <Text style={styles.routeSummaryValue}>{formatPace(routeAvgPace)}</Text>
                  <Text style={styles.routeSummaryLabel}>1km 평균</Text>
                </View>
                <View style={styles.routeSummaryItem}>
                  <Text style={styles.routeSummaryValue}>{selectedRecord.elevationM}m</Text>
                  <Text style={styles.routeSummaryLabel}>상승 고도</Text>
                </View>
              </View>

              {routeProfile && (
                <>
                  <Text style={styles.routeSectionTitle}>고도 그래프</Text>
                  <View style={styles.elevationRow}>
                    <View style={styles.elevationAxis}>
                      <Text style={styles.elevationAxisText}>{Math.round(routeProfile.maxAltitude)}m</Text>
                      <Text style={styles.elevationAxisText}>{Math.round(routeProfile.minAltitude)}m</Text>
                    </View>
                    <View style={styles.elevationChart}>
                      {routeProfile.samples.map((sample, index) => {
                        const range = routeProfile.maxAltitude - routeProfile.minAltitude;
                        const ratio = range > 0 ? (sample.altitude - routeProfile.minAltitude) / range : 0.5;
                        return <View key={index} style={[styles.elevationBar, {height: 6 + ratio * 74}]} />;
                      })}
                    </View>
                  </View>
                  <View style={styles.elevationFooter}>
                    <Text style={styles.elevationAxisText}>0km</Text>
                    <Text style={styles.elevationAxisText}>{formatKm(routeProfile.totalDistanceM)}</Text>
                  </View>
                </>
              )}

              {routeSplits.length > 0 && (
                <>
                  <Text style={styles.routeSectionTitle}>1km 구간 기록</Text>
                  {routeSplits.map(split => {
                    const fastest = !split.partial && split.paceSecPerKm === fastestSplit && routeSplits.length > 1;
                    return (
                      <View key={split.index} style={styles.splitRow}>
                        <Text style={styles.splitKm}>
                          {split.partial ? `+${(split.distanceM / 1000).toFixed(2)}km` : `${split.index}km`}
                        </Text>
                        <Text style={[styles.splitPace, fastest && styles.splitPaceFastest]}>
                          {formatPace(split.paceSecPerKm)}/km{fastest ? ' ⚡' : ''}
                        </Text>
                        <Text style={styles.splitTime}>{formatDuration(split.durationSec)}</Text>
                      </View>
                    );
                  })}
                </>
              )}
            </ScrollView>
          ) : null}
          {selectedPhoto && (
            <View style={styles.selectedPhotoBox}>
              <Image source={{uri: resolveAppFileUri(selectedPhoto.uri)}} style={styles.selectedPhotoImage} resizeMode="contain" />
              <Text>{new Date(selectedPhoto.timestamp).toLocaleString()}</Text>
            </View>
          )}
          <ScrollView horizontal style={styles.photoStrip} contentContainerStyle={styles.photoStripContent}>
            {selectedRecord?.photos?.map(photo => (
              <TouchableOpacity key={photo.id} onPress={() => setSelectedPhoto(photo)}>
                <Image source={{uri: resolveAppFileUri(photo.uri)}} style={styles.photoThumbnail} />
                <Text style={styles.photoTime}>{new Date(photo.timestamp).toLocaleTimeString()}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </Modal>
     </ScrollView>
   );
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.white},
  content: {paddingHorizontal: 20, paddingBottom: 32},
  title: {marginBottom: 6, fontSize: 27, fontWeight: '800', color: colors.ink},
  weekHead: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12},
  weekKm: {fontSize: 46, lineHeight: 56, fontWeight: '800', letterSpacing: -1.5, color: colors.ink},
  weekSub: {fontSize: 17, fontWeight: '600', color: colors.muted},
  weekBars: {flexDirection: 'row', marginTop: 8},
  weekBarCol: {flex: 1, alignItems: 'center'},
  weekBarTrack: {
    height: 80,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderBottomWidth: 2,
    borderBottomColor: colors.line,
  },
  weekBarFill: {width: 26, backgroundColor: colors.mist, borderTopLeftRadius: 4, borderTopRightRadius: 4},
  weekBarToday: {backgroundColor: colors.pine},
  weekBarLabel: {marginTop: 5, fontSize: 15, fontWeight: '600', color: colors.muted},
  weekBarLabelToday: {fontWeight: '800', color: colors.ink},
  compare: {marginTop: 10, fontSize: 15, lineHeight: 22, color: colors.muted},
  goal: {marginTop: 16, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line},
  goalHead: {flexDirection: 'row', alignItems: 'center'},
  goalText: {flex: 1},
  goalTitle: {fontSize: 18, fontWeight: '800', color: colors.ink},
  goalSub: {marginTop: 2, fontSize: 15, color: colors.muted},
  goalEdit: {minHeight: 48, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center'},
  goalEditText: {fontSize: 16, fontWeight: '800', color: colors.pine},
  goalBar: {height: 8, borderRadius: 4, marginTop: 8},
  goalChips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14},
  goalChip: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.ink,
  },
  goalChipActive: {backgroundColor: colors.ink},
  goalChipText: {fontSize: 16, fontWeight: '700', color: colors.ink},
  goalChipTextActive: {color: colors.white},
  streak: {marginTop: 12, fontSize: 15, lineHeight: 22, color: colors.ink},
  periodTabs: {
    flexDirection: 'row',
    marginTop: 20,
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: 12,
    overflow: 'hidden',
  },
  periodTab: {flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center'},
  periodTabActive: {backgroundColor: colors.ink},
  periodTabText: {fontSize: 16, fontWeight: '700', color: colors.ink},
  periodTabTextActive: {color: colors.white},
  summary: {marginTop: 14, fontSize: 15, lineHeight: 22, color: colors.muted},
  empty: {paddingVertical: 26},
  emptyTitle: {fontSize: 20, fontWeight: '800', color: colors.ink},
  emptyText: {marginTop: 6, fontSize: 16, lineHeight: 24, color: colors.muted},
  emptyButton: {
    minHeight: 58,
    marginTop: 18,
    borderRadius: 14,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyButtonText: {fontSize: 19, fontWeight: '800', color: colors.white},
  routeModal: {flex: 1, backgroundColor: colors.white},
  routeHeader: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12},
  routeTitle: {fontSize: 18, fontWeight: 'bold', color: colors.ink, flexShrink: 1},
  routeHeaderButtons: {flexDirection: 'row', alignItems: 'center'},
  routeMap: {flex: 1},
  noRouteText: {flex: 1, padding: 24, textAlign: 'center', color: colors.muted},
  selectedPhotoBox: {height: 220, alignItems: 'center', padding: 8},
  selectedPhotoImage: {height: 180, width: '100%'},
  photoStrip: {flexGrow: 0, maxHeight: 120},
  photoStripContent: {padding: 8, gap: 10},
  photoThumbnail: {height: 76, width: 76, borderRadius: 8},
  photoTime: {fontSize: 13, color: colors.muted},
  routeInsights: {flexGrow: 0, maxHeight: 260, borderTopWidth: 1, borderTopColor: colors.line},
  routeInsightsContent: {padding: 12},
  routeSummaryRow: {flexDirection: 'row', justifyContent: 'space-between'},
  routeSummaryItem: {flex: 1, alignItems: 'center'},
  routeSummaryValue: {fontSize: 18, fontWeight: 'bold', color: colors.ink},
  routeSummaryLabel: {fontSize: 13, color: colors.muted, marginTop: 2},
  routeSectionTitle: {fontSize: 17, fontWeight: 'bold', color: colors.ink, marginTop: 14, marginBottom: 6},
  elevationRow: {flexDirection: 'row', height: 84},
  elevationAxis: {width: 44, justifyContent: 'space-between'},
  elevationAxisText: {fontSize: 13, color: colors.muted},
  elevationChart: {flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 1},
  elevationBar: {flex: 1, backgroundColor: colors.pine, borderTopLeftRadius: 2, borderTopRightRadius: 2},
  elevationFooter: {flexDirection: 'row', justifyContent: 'space-between', marginLeft: 44},
  splitRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line},
  splitKm: {width: 76, fontSize: 16, color: colors.muted},
  splitPace: {flex: 1, fontSize: 16, color: colors.ink},
  splitPaceFastest: {color: '#E65100', fontWeight: 'bold'},
  splitTime: {fontSize: 15, color: colors.muted},
});

export default TrackingScreen;
