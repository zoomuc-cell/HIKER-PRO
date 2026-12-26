import React, {useCallback, useRef, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  ImageBackground,
  Pressable,
  StatusBar,
  useWindowDimensions,
  Alert,
  Platform,
  PermissionsAndroid,
  ActivityIndicator,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useFocusEffect, useIsFocused} from '@react-navigation/native';
import {launchCamera} from 'react-native-image-picker';
import ReactNativeBlobUtil from 'react-native-blob-util';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LocationService from '../services/LocationService';
import {loadActivitySummariesSafe} from '../services/ActivityStore';
import {useTrackingStatus} from '../services/trackingStatus';
import {cameraErrorMessage, requestCameraPermission} from '../utils/permissions';
import {fetchFreshLocation} from '../utils/freshLocation';
import {toValidLocation} from '../utils/sos';
import {WEEKLY_GOAL_KEY, parseWeeklyGoal, weekTrend} from '../utils/insights';
import HomeShareSheet from '../components/HomeShareSheet';
import SosBar from '../components/SosBar';
import {toStoredFileRef} from '../utils/appFiles';
import {colors} from '../theme';

type ActivityType =
  | 'hiking'
  | 'walking'
  | 'running'
  | 'cycling'
  | 'building';

const HIKING_IMAGE = require('../../assets/activities/home-hiking.jpg');

const OTHER_ACTIVITIES: {type: ActivityType; label: string; image: number}[] = [
  {type: 'walking', label: '걷기', image: require('../../assets/activities/home-walking.jpg')},
  {type: 'running', label: '러닝', image: require('../../assets/activities/home-running.jpg')},
  {type: 'cycling', label: '자전거', image: require('../../assets/activities/home-cycling.jpg')},
  {type: 'building', label: '빌딩 오르기', image: require('../../assets/activities/home-building.jpg')},
];

// 홈 독립 사진 (활동 사진 photosRef / hiker_activity_photos 와 별도)
const PHOTO_LIBRARY_KEY = 'hiker_photo_library';
const PHOTO_DIR_NAME = 'hiker_photos';

// 사진 위치: TrackingScreen 과 동일 기준 (30초 이내, 정확도 50m 이하)
const PHOTO_LOCATION_MAX_AGE_MS = 30000;
const PHOTO_LOCATION_MAX_ACCURACY_M = 50;

type LibraryPhoto = {
  id: string;
  uri: string;
  timestamp: number;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
};

type QuickAction = 'location' | 'photo' | 'album' | 'plan' | 'share';

const QUICK_MENU: {key: QuickAction; icon: string; label: string; a11y: string}[] = [
  {key: 'location', icon: 'crosshairs-gps', label: '현위치', a11y: '현위치 보기'},
  {key: 'photo', icon: 'camera', label: '사진', a11y: '사진 찍기'},
  {key: 'album', icon: 'image-multiple', label: '사진첩', a11y: '내 사진첩 열기'},
  {key: 'plan', icon: 'calendar-check', label: '등산계획', a11y: '등산계획하기'},
  {key: 'share', icon: 'share-variant', label: '공유', a11y: '사진·경로·계획 공유하기'},
];

const HomeScreen = ({navigation}: any) => {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const {height: windowHeight} = useWindowDimensions();
  // 작은 휴대폰에서도 다른 활동까지 한 화면에 보이도록 사진 높이를 줄인다
  const heroHeight = Math.min(250, Math.round(windowHeight * 0.29));
  const trackingLabel = useTrackingStatus();
  const [weekKm, setWeekKm] = useState(0);
  const [goalKm, setGoalKm] = useState(10);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoBusyRef = useRef(false);
  const [shareSheetVisible, setShareSheetVisible] = useState(false);

  // 활동을 저장하고 돌아올 때마다 이번 주 거리를 다시 계산
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        loadActivitySummariesSafe(),
        AsyncStorage.getItem(WEEKLY_GOAL_KEY).catch(() => null),
      ]).then(([history, goal]) => {
        if (active) {
          setWeekKm(weekTrend(history).thisWeek.distanceM / 1000);
          setGoalKm(parseWeeklyGoal(goal));
        }
      });
      return () => {
        active = false;
      };
    }, []),
  );

  // 누르면 바로 기록을 시작한다 (잘못 눌러 곧 끝낸 기록은 저장할지 묻는다)
  const startActivity = (activityType: ActivityType) => {
    navigation.navigate('Track', {
      activityType,
      activityRequestId: Date.now(),
    });
  };

  // 홈 독립 사진 찍기 (활동 여부와 무관)
  const takeHomePhoto = async () => {
    if (photoBusyRef.current) {
      return;
    }
    photoBusyRef.current = true;
    setPhotoBusy(true);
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
      if (result.didCancel) {
        return;
      }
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
      const directory = ReactNativeBlobUtil.fs.dirs.DocumentDir + '/' + PHOTO_DIR_NAME;
      await ReactNativeBlobUtil.fs.mkdir(directory).catch(async () => {
        if (!(await ReactNativeBlobUtil.fs.exists(directory))) {
          throw new Error('사진 폴더 생성 실패');
        }
      });
      const id = 'libphoto_' + capturedAt + '_' + Math.floor(Math.random() * 1000000);
      const path = directory + '/' + id + '.jpg';
      await ReactNativeBlobUtil.fs.writeFile(path, asset.base64, 'base64');

      // 위치: 최근 수신 위치 → 없으면 1회 요청. 기준 미달이면 위치 없이 저장
      let location = toValidLocation(
        LocationService.getLastKnownLocation(),
        capturedAt,
        PHOTO_LOCATION_MAX_AGE_MS,
        PHOTO_LOCATION_MAX_ACCURACY_M,
      );
      if (!location) {
        location = toValidLocation(
          await fetchFreshLocation(),
          capturedAt,
          PHOTO_LOCATION_MAX_AGE_MS,
          PHOTO_LOCATION_MAX_ACCURACY_M,
        );
      }

      const photo: LibraryPhoto = {
        id,
        // iOS 는 앱 업데이트 때 앱 폴더 경로가 바뀌므로 Documents 아래 상대 경로만 저장한다
        uri: toStoredFileRef(path),
        timestamp: capturedAt,
        ...(location
          ? {
              latitude: location.latitude,
              longitude: location.longitude,
              accuracy: location.accuracy,
            }
          : {}),
      };

      // 기존 metadata 가 손상된 경우 덮어쓰지 않음
      const raw = await AsyncStorage.getItem(PHOTO_LIBRARY_KEY);
      let library: LibraryPhoto[] = [];
      if (raw) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch (e) {
          parsed = null;
        }
        if (!Array.isArray(parsed)) {
          Alert.alert(
            '사진 기록 저장 실패',
            '사진 파일은 저장했지만 기존 사진 목록을 읽지 못해 목록에 추가하지 않았습니다.',
          );
          return;
        }
        library = parsed as LibraryPhoto[];
      }
      await AsyncStorage.setItem(
        PHOTO_LIBRARY_KEY,
        JSON.stringify([...library, photo]),
      );

      Alert.alert(
        '사진 저장 완료',
        location
          ? '촬영 시각과 위치를 함께 저장했습니다.'
          : '사진을 저장했습니다. 신뢰할 수 있는 GPS 위치가 없어 위치 정보는 저장하지 않았습니다.',
        [
          {text: '확인', style: 'cancel'},
          {text: '사진첩 보기', onPress: () => navigation.navigate('PhotoAlbum')},
        ],
      );
    } catch (error) {
      console.error('Home photo error:', error);
      Alert.alert('사진 저장 실패', '사진을 저장하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      photoBusyRef.current = false;
      setPhotoBusy(false);
    }
  };

  const onQuickAction = (key: QuickAction) => {
    switch (key) {
      case 'location':
        navigation.navigate('Map', {centerRequestId: Date.now()});
        break;
      case 'photo':
        takeHomePhoto();
        break;
      case 'album':
        navigation.navigate('PhotoAlbum');
        break;
      case 'plan':
        navigation.navigate('HikingPlan');
        break;
      case 'share':
        setShareSheetVisible(true);
        break;
    }
  };

  const goalText =
    weekKm >= goalKm
      ? `목표 ${goalKm}km를 채웠어요`
      : `목표까지 ${(goalKm - weekKm).toFixed(1)}km 남았어요`;

  return (
    <View style={styles.container}>
      {focused ? <StatusBar barStyle="dark-content" /> : null}

      <ScrollView
        contentContainerStyle={[styles.content, {paddingTop: insets.top + 12}]}
        showsVerticalScrollIndicator={false}>
        <Text style={styles.title} accessibilityRole="header">오늘은 어디로 갈까요?</Text>

        <ImageBackground source={HIKING_IMAGE} style={[styles.hero, {height: heroHeight}]} imageStyle={styles.heroImage}>
          {trackingLabel ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('Track')}
              style={({pressed}) => [styles.start, pressed && styles.startPressed]}>
              <View style={styles.liveDot} />
              <Text style={styles.startText} maxFontSizeMultiplier={1.3}>{trackingLabel} 기록 중</Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => startActivity('hiking')}
              style={({pressed}) => [styles.start, pressed && styles.startPressed]}>
              <Icon name="play" size={28} color={colors.white} />
              <Text style={styles.startText} maxFontSizeMultiplier={1.3}>등산 시작</Text>
            </Pressable>
          )}
        </ImageBackground>

        {trackingLabel ? null : (
          <View style={styles.activities}>
            {OTHER_ACTIVITIES.map(item => (
              <Pressable
                key={item.type}
                accessibilityRole="button"
                accessibilityLabel={`${item.label} 시작`}
                onPress={() => startActivity(item.type)}
                style={({pressed}) => [styles.activity, pressed && styles.pressed]}>
                <Image source={item.image} style={styles.activityImage} />
                <Text style={styles.activityText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityHint="활동 기록을 엽니다"
          onPress={() => navigation.navigate('Track')}
          style={({pressed}) => [styles.week, pressed && styles.pressed]}>
          <View style={styles.weekText}>
            <Text style={styles.weekTitle}>이번 주 {weekKm.toFixed(1)}km</Text>
            <Text style={styles.weekSub}>{goalText}</Text>
          </View>
          <Icon name="chevron-right" size={28} color={colors.muted} />
        </Pressable>

        <View style={styles.quickMenu}>
          {QUICK_MENU.map(item => {
            const busy = item.key === 'photo' && photoBusy;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={item.a11y}
                disabled={busy}
                onPress={() => onQuickAction(item.key)}
                style={({pressed}) => [styles.quickButton, pressed && styles.pressed]}>
                {busy ? (
                  <ActivityIndicator size="small" color={colors.pine} />
                ) : (
                  <Icon name={item.icon} size={28} color={colors.pine} />
                )}
                <Text style={styles.quickText} numberOfLines={1} maxFontSizeMultiplier={1.15}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <HomeShareSheet
        visible={shareSheetVisible}
        onClose={() => setShareSheetVisible(false)}
      />

      <SosBar />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.white},
  content: {paddingHorizontal: 16, paddingBottom: 16},
  title: {marginLeft: 4, marginBottom: 14, fontSize: 27, fontWeight: '800', color: colors.ink},
  hero: {justifyContent: 'flex-end', padding: 12},
  heroImage: {borderRadius: 20},
  start: {
    minHeight: 62,
    borderRadius: 14,
    backgroundColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startPressed: {backgroundColor: colors.pine},
  startText: {fontSize: 23, fontWeight: '800', color: colors.white},
  liveDot: {width: 13, height: 13, borderRadius: 7, backgroundColor: '#FF5A65'},
  activities: {flexDirection: 'row', gap: 10, marginTop: 14},
  activity: {flex: 1, alignItems: 'center'},
  activityImage: {width: '100%', height: 74, borderRadius: 14},
  activityText: {marginTop: 7, fontSize: 14, fontWeight: '700', color: colors.ink, letterSpacing: -0.4},
  week: {
    marginTop: 16,
    paddingVertical: 13,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
  },
  weekText: {flex: 1},
  weekTitle: {fontSize: 19, fontWeight: '800', color: colors.ink},
  weekSub: {marginTop: 2, fontSize: 15, color: colors.muted},
  quickMenu: {flexDirection: 'row', marginTop: 12, marginHorizontal: -6},
  quickButton: {flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center'},
  quickText: {marginTop: 5, fontSize: 15, fontWeight: '700', color: colors.ink, letterSpacing: -0.4},
  pressed: {opacity: 0.6},
});

export default HomeScreen;
