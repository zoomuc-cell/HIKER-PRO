import React, {useCallback, useEffect, useRef} from 'react';
import {Linking, StatusBar} from 'react-native';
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
import {initPro} from './src/services/ProService';
import {colors, paperTheme} from './src/theme';

// Services

const Tab = createBottomTabNavigator();

// 딥링크(hikerpro://plan/import) 처리용 navigation ref
const navigationRef = createNavigationContainerRef<any>();

const AppTabs = () => {
  const insets = useSafeAreaInsets();

  const bottomInset = Math.max(insets.bottom, 10);
  const tabBarHeight = 82 + bottomInset;

  // 등산계획 공유 링크 → 숨겨진 HikingPlan route 로 전달 (저장은 화면에서 사용자 확인 후)
  const pendingPlanUrlRef = useRef<string | null>(null);

  const openPlanImport = useCallback((url: string | null | undefined) => {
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
              iconName = 'chart-line';
            } else if (route.name === 'Profile') {
              iconName = focused ? 'account' : 'account-outline';
            }

            return <Icon name={iconName} size={28} color={color} />;
          },
          tabBarActiveTintColor: colors.pine,
          tabBarInactiveTintColor: colors.muted,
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
            headerShown: false,
          }}
        />
        <Tab.Screen
          name="Map"
          component={MapScreen}
          options={{
            title: '지도',
            tabBarLabel: '지도',
            headerShown: false,
          }}
        />
        <Tab.Screen
          name="Track"
          component={TrackingScreen}
          options={{
            title: '기록',
            tabBarLabel: '기록',
            headerShown: false,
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
      {/* 초록 머리글이 있는 화면용. 흰 바탕 화면(홈·지도·기록)은 화면 안에서 어두운 글자로 바꾼다 */}
      <StatusBar barStyle="light-content" />
      <PaperProvider theme={paperTheme}>
        <AppTabs />
      </PaperProvider>
    </SafeAreaProvider>
  );
};

export default App;


