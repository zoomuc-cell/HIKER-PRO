import React, {useCallback, useEffect, useRef} from 'react';
import {Linking} from 'react-native';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {Provider as PaperProvider} from 'react-native-paper';

// Screens
// 맛집·쿠폰 화면은 예시 데이터뿐이라 코드에서 지웠다 (출시 빌드에 들어가지 않던 미사용 파일).
// 실제 제휴 가게 기능을 만들면 새로 설계해 보이는 탭으로 넣는다.
import HomeScreen from './src/screens/HomeScreen';
import MapScreen from './src/screens/MapScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import TrackingScreen from './src/screens/TrackingScreen';
import HikingPlanScreen from './src/screens/HikingPlanScreen';
import StatsScreen from './src/screens/StatsScreen';
import PhotoAlbumScreen from './src/screens/PhotoAlbumScreen';
import {isPlanImportUrl} from './src/utils/planShare';
import CrewScreen from './src/screens/crew/CrewScreen';
import CrewCreateScreen from './src/screens/crew/CrewCreateScreen';
import CrewJoinScreen from './src/screens/crew/CrewJoinScreen';
import CrewHomeScreen from './src/screens/crew/CrewHomeScreen';
import CrewEventScreen from './src/screens/crew/CrewEventScreen';
import CrewPostScreen from './src/screens/crew/CrewPostScreen';
import {parseCrewJoinUrl} from './src/utils/crewLinks';
import {completeLoginFromUrl, isAuthCallbackUrl, isCrewServerConfigured} from './src/services/CrewService';
import {initPro} from './src/services/ProService';

// Services

const Tab = createBottomTabNavigator();

// 클럽 탭은 클럽 서버 주소가 설정된 빌드에서만 보인다 (출시 버전은 비어 있어 기존 화면 그대로)
const CREW_ENABLED = isCrewServerConfigured();

// 딥링크(hikerpro://plan/import, hikerpro://crew/join, hikerpro://auth-callback) 처리용 navigation ref
const navigationRef = createNavigationContainerRef<any>();

const AppTabs = () => {
  const insets = useSafeAreaInsets();

  const bottomInset = Math.max(insets.bottom, 10);
  const tabBarHeight = 82 + bottomInset;

  // 등산계획 공유 링크 → 숨겨진 HikingPlan route 로 전달 (저장은 화면에서 사용자 확인 후)
  const pendingPlanUrlRef = useRef<string | null>(null);

  const openPlanImport = useCallback((url: string | null | undefined) => {
    if (CREW_ENABLED && isAuthCallbackUrl(url)) {
      // 카카오·Apple 로그인에서 돌아옴: 세션으로 바꾸면 클럽 탭이 알아서 다시 읽는다
      completeLoginFromUrl(url).catch(() => {});
      return;
    }
    const crewCode = CREW_ENABLED ? parseCrewJoinUrl(url) : null;
    if (crewCode) {
      if (navigationRef.isReady()) {
        navigationRef.navigate('CrewJoin', {code: crewCode, requestId: Date.now()});
      } else {
        pendingPlanUrlRef.current = url ?? null;
      }
      return;
    }
    if (!isPlanImportUrl(url)) {
      return;
    }
    if (navigationRef.isReady()) {
      navigationRef.navigate('HikingPlan', {
        importUrl: url,
        importRequestId: Date.now(),
      });
    } else {
      pendingPlanUrlRef.current = url;
    }
  }, []);

  useEffect(() => {
    let active = true;
    // cold start: 앱이 종료된 상태에서 링크로 실행
    Linking.getInitialURL()
      .then(url => {
        if (active) {
          openPlanImport(url);
        }
      })
      .catch(() => {});
    // running: 실행 중 링크 수신
    const subscription = Linking.addEventListener('url', ({url}) => {
      openPlanImport(url);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [openPlanImport]);

  const onNavigationReady = () => {
    const url = pendingPlanUrlRef.current;
    if (url) {
      pendingPlanUrlRef.current = null;
      openPlanImport(url);
    }
  };

  return (
    <NavigationContainer ref={navigationRef} onReady={onNavigationReady}>
      <Tab.Navigator
        screenOptions={({route}) => ({
          tabBarIcon: ({focused, color}) => {
            let iconName = 'help-circle-outline';

            if (route.name === 'Home') {
              iconName = focused ? 'home' : 'home-outline';
            } else if (route.name === 'Map') {
              iconName = focused ? 'map-marker' : 'map-marker-outline';
            } else if (route.name === 'Track') {
              iconName = 'walk';
            } else if (route.name === 'Crew') {
              iconName = focused ? 'account-group' : 'account-group-outline';
            } else if (route.name === 'Profile') {
              iconName = focused ? 'account' : 'account-outline';
            }

            return <Icon name={iconName} size={28} color={color} />;
          },
          tabBarActiveTintColor: '#2E7D32',
          tabBarInactiveTintColor: '#666666',
          tabBarShowIcon: true,
          tabBarHideOnKeyboard: true,
          tabBarStyle: {
            height: tabBarHeight,
            paddingTop: 6,
            paddingBottom: bottomInset,
          },
          tabBarItemStyle: {
            paddingTop: 2,
            paddingBottom: 2,
          },
          tabBarIconStyle: {
            marginTop: 2,
            marginBottom: 1,
          },
          tabBarLabelStyle: {
            fontSize: 15,
            fontWeight: '700',
            lineHeight: 19,
            marginBottom: 2,
          },
          headerStyle: {
            backgroundColor: '#2E7D32',
          },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: 'bold',
            fontSize: 18,
          },
          headerTitleAlign: 'center',
        })}>
        <Tab.Screen
          name="Home"
          component={HomeScreen}
          options={{
            title: 'HIKERPRO',
            tabBarLabel: '홈',
          }}
        />
        <Tab.Screen
          name="Map"
          component={MapScreen}
          options={{
            title: '지도',
            tabBarLabel: '지도',
          }}
        />
        <Tab.Screen
          name="Track"
          component={TrackingScreen}
          options={{
            title: '활동 기록',
            tabBarLabel: '활동 기록',
          }}
        />
        {/* 클럽 탭: 클럽 서버가 설정된 빌드에서만 버튼이 보인다 */}
        <Tab.Screen
          name="Crew"
          component={CrewScreen}
          options={{
            title: '클럽',
            tabBarLabel: '클럽',
            ...(CREW_ENABLED ? {} : {tabBarButton: () => null}),
          }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileScreen}
          options={{
            title: '프로필',
            tabBarLabel: '프로필',
          }}
        />
        {/* 숨겨진 route: 프로필 '상세 통계'(Pro)에서 진입 */}
        <Tab.Screen
          name="Stats"
          component={StatsScreen}
          options={{
            title: '상세 통계',
            tabBarLabel: '상세 통계',
            tabBarButton: () => null,
          }}
        />
        {/* 숨겨진 route: 홈 '내 사진첩' / 프로필 '사진첩'에서 진입 */}
        <Tab.Screen
          name="PhotoAlbum"
          component={PhotoAlbumScreen}
          options={{
            title: '사진첩',
            tabBarLabel: '사진첩',
            tabBarButton: () => null,
          }}
        />
        {/* 숨겨진 route: 홈 '등산계획'에서만 진입. tabBarButton 이 null 을 반환해 하단 탭 버튼/공간이 생기지 않음 */}
        <Tab.Screen
          name="HikingPlan"
          component={HikingPlanScreen}
          options={{
            title: '등산계획',
            tabBarLabel: '등산계획',
            tabBarButton: () => null,
          }}
        />
        {/* 숨겨진 route: 클럽 탭 안에서만 진입 */}
        <Tab.Screen
          name="CrewCreate"
          component={CrewCreateScreen}
          options={{
            title: '클럽 만들기',
            tabBarLabel: '클럽 만들기',
            tabBarButton: () => null,
          }}
        />
        <Tab.Screen
          name="CrewJoin"
          component={CrewJoinScreen}
          options={{
            title: '초대 코드로 가입',
            tabBarLabel: '초대 코드로 가입',
            tabBarButton: () => null,
          }}
        />
        <Tab.Screen
          name="CrewHome"
          component={CrewHomeScreen}
          options={{
            title: '클럽',
            tabBarLabel: '클럽',
            tabBarButton: () => null,
          }}
        />
        <Tab.Screen
          name="CrewEvent"
          component={CrewEventScreen}
          options={{
            title: '일정',
            tabBarLabel: '일정',
            tabBarButton: () => null,
          }}
        />
        <Tab.Screen
          name="CrewPost"
          component={CrewPostScreen}
          options={{
            title: '글',
            tabBarLabel: '글',
            tabBarButton: () => null,
          }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
};

const App = () => {
  // 스토어 연결과 구독 상태 확인 (Google Play 결제 / Apple 인앱 결제)
  useEffect(() => {
    initPro();
  }, []);

    return (
    <SafeAreaProvider>
      <PaperProvider>
        <AppTabs />
      </PaperProvider>
    </SafeAreaProvider>
  );
};

export default App;


