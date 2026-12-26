import React, {useEffect, useState, useRef} from 'react';
import {View, StatusBar, StyleSheet, Text, TouchableOpacity, Alert, Platform} from 'react-native';
import {useIsFocused} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MapView, {Marker, Polyline, PROVIDER_GOOGLE} from 'react-native-maps';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import LocationService from '../services/LocationService';
import SosBar from '../components/SosBar';
import {colors} from '../theme';

type Coordinate = {
  latitude: number;
  longitude: number;
};

const MapScreen = ({route}: {route?: any}) => {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const mapRef = useRef<MapView | null>(null);
  const [currentLocation, setCurrentLocation] = useState<Coordinate | null>(null);
  const [altitude, setAltitude] = useState<number | null>(null);
  const [trail, setTrail] = useState<Coordinate[]>([]);
  const [accuracy, setAccuracy] = useState(999);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    const locationSubscription = LocationService.watchPosition(location => {
      const nextLocation = {
        latitude: location.latitude,
        longitude: location.longitude,
      };

      setCurrentLocation(nextLocation);
      setAltitude(location.altitude || 0);
      setAccuracy(location.accuracy || 999);
      // 지도를 오래 켜 두어도 메모리가 계속 늘지 않도록 최근 2000개 지점만 표시
      setTrail(prev => [...prev.slice(-1999), nextLocation]);
    });

    return () => {
      locationSubscription.remove();
    };
  }, []);

  const centerOnUser = async () => {
    if (currentLocation) {
      mapRef.current?.animateToRegion({
        ...currentLocation,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      });
      return;
    }

    if (locating) {
      return;
    }

    // 아직 watchPosition 첫 수신 전: 1회 위치 요청
    setLocating(true);
    try {
      const pos = (await LocationService.getCurrentPosition()) as {
        latitude: number;
        longitude: number;
      } | null;
      if (!pos || typeof pos.latitude !== 'number' || typeof pos.longitude !== 'number') {
        throw new Error('invalid position');
      }
      const coord = {latitude: pos.latitude, longitude: pos.longitude};
      setCurrentLocation(prev => prev ?? coord);
      mapRef.current?.animateToRegion({
        ...coord,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      });
    } catch (e) {
      Alert.alert(
        '위치 확인 실패',
        '현재 위치를 가져오지 못했습니다. 위치 권한과 GPS가 켜져 있는지 확인한 뒤 다시 시도해 주세요.',
      );
    } finally {
      setLocating(false);
    }
  };

  // 홈 '현위치 보기'에서 navigate('Map', {centerRequestId}) 로 진입 시 기존 centerOnUser 재사용
  const centerRequestId = route?.params?.centerRequestId;
  useEffect(() => {
    if (!centerRequestId) {
      return;
    }
    // 탭 최초 진입 시 MapView 레이아웃 이후 이동하도록 약간 지연
    const timer = setTimeout(() => {
      centerOnUser();
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerRequestId]);

  return (
    <View style={styles.container}>
      {focused ? <StatusBar barStyle="dark-content" /> : null}
      <View style={styles.mapArea}>
        <MapView
          ref={mapRef}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          style={styles.map}
          initialRegion={{
            latitude: 37.4449,
            longitude: 127.1388,
            latitudeDelta: 0.05,
            longitudeDelta: 0.05,
          }}
          showsUserLocation={true}
          showsMyLocationButton={false}>
          {/* 지나온 길 */}
          {trail.length > 1 && (
            <Polyline coordinates={trail} strokeColor={colors.pine} strokeWidth={5} />
          )}
        </MapView>

        {/* 고도와 위치 정확도. 위성 개수·GNSS 종류는 기기에서 실제로 알 수 없어 표시하지 않는다 */}
        <View style={[styles.altitudeCard, {top: insets.top + 12}]}>
          {altitude === null ? (
            <Text style={styles.waitingText}>위치를 찾고 있어요</Text>
          ) : (
            <>
              <Text style={styles.altitudeText}>고도 {altitude.toFixed(0)}m</Text>
              {accuracy < 999 && (
                <Text style={[styles.accuracyText, accuracy > 20 && styles.accuracyWeak]}>
                  위치 오차 약 {Math.max(1, Math.round(accuracy))}m
                </Text>
              )}
            </>
          )}
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="현위치로 이동"
          style={styles.centerButton}
          onPress={centerOnUser}>
          <Icon name="crosshairs-gps" size={26} color={colors.pine} />
          <Text style={styles.centerButtonText} maxFontSizeMultiplier={1.3}>
            {locating ? '찾는 중' : '현위치'}
          </Text>
        </TouchableOpacity>
      </View>
      <SosBar />
    </View>
  );
};

const floating = {
  backgroundColor: colors.white,
  borderRadius: 14,
  shadowColor: '#000',
  shadowOffset: {width: 0, height: 2},
  shadowOpacity: 0.25,
  shadowRadius: 4,
  elevation: 5,
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.white},
  mapArea: {flex: 1},
  map: {flex: 1},
  altitudeCard: {...floating, position: 'absolute', left: 16, paddingHorizontal: 16, paddingVertical: 11},
  altitudeText: {fontSize: 24, fontWeight: '800', color: colors.ink},
  waitingText: {fontSize: 17, fontWeight: '700', color: colors.ink},
  accuracyText: {fontSize: 15, fontWeight: '700', color: colors.pine},
  accuracyWeak: {color: colors.sosDark},
  centerButton: {
    ...floating,
    position: 'absolute',
    right: 16,
    bottom: 16,
    minHeight: 56,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  centerButtonText: {fontSize: 18, fontWeight: '800', color: colors.ink},
});

export default MapScreen;
