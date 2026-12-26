import React from 'react';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import HoldToStopButton from './HoldToStopButton';
import SosBar from './SosBar';
import Terrain, {TERRAIN_BASE} from './Terrain';
import {terrainHeights} from '../utils/insights';
import {colors} from '../theme';

// 이 고도 차이까지는 그래프를 꽉 채우지 않는다 (평지에서 GPS 오차가 산처럼 보이지 않게)
const FULL_RANGE_M = 100;

type Props = {
  label: string;
  distanceM: number;
  time: string;
  elevationM: number;
  floors?: number;
  altitudes: number[];
  gps: {text: string; good: boolean};
  photoCount: number;
  cameraBusy: boolean;
  onPhoto: () => void;
  onStop: () => void;
};

// 기록 중 화면. 걷다가 힐끗 봐도 읽히도록 거리·시간·오른 높이만 크게 보여 준다.
const RecordingView = ({
  label, distanceM, time, elevationM, floors, altitudes, gps, photoCount, cameraBusy, onPhoto, onStop,
}: Props) => {
  const insets = useSafeAreaInsets();
  const compact = useWindowDimensions().height < 720;
  const heights = terrainHeights(altitudes, FULL_RANGE_M);
  const lastHeight = heights.length ? (TERRAIN_BASE + heights[heights.length - 1] * (1 - TERRAIN_BASE)) * 100 : 0;

  return (
    <View style={[styles.container, {paddingTop: insets.top + 12}]}>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.status}>
          <View style={styles.statusLabel}>
            <View style={styles.dot} />
            <Text style={styles.statusText}>{label} 기록 중</Text>
          </View>
          <View style={styles.statusLabel}>
            <Icon
              name={gps.good ? 'crosshairs-gps' : 'crosshairs-question'}
              size={19}
              color={gps.good ? colors.pine : colors.sosDark}
            />
            <Text style={[styles.gpsText, !gps.good && styles.gpsWeak]}>{gps.text}</Text>
          </View>
        </View>

        <Text
          style={[styles.distance, compact && styles.distanceCompact]}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1}
          accessibilityLabel={`거리 ${(distanceM / 1000).toFixed(2)}킬로미터`}>
          {(distanceM / 1000).toFixed(2)}
          <Text style={styles.distanceUnit}> km</Text>
        </Text>

        <View style={styles.metrics}>
          <View style={styles.metricTime}>
            <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>
              {time}
            </Text>
            <Text style={styles.metricLabel} maxFontSizeMultiplier={1.3}>지난 시간</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>
              {elevationM.toFixed(0)}
              <Text style={styles.metricUnit}> m</Text>
            </Text>
            <Text style={styles.metricLabel} maxFontSizeMultiplier={1.3}>
              {floors === undefined ? '오른 높이' : `오른 높이, 약 ${floors}층`}
            </Text>
          </View>
        </View>

        <View style={styles.terrainArea}>
          {altitudes.length > 1 ? (
            <View style={styles.terrainBox}>
              <Terrain altitudes={altitudes} fullRangeM={FULL_RANGE_M} style={styles.terrain} />
              <View style={[styles.marker, {bottom: `${lastHeight}%`}]} />
              <Text style={[styles.nowText, {bottom: `${lastHeight}%`}]} maxFontSizeMultiplier={1.2}>
                지금 {Math.round(altitudes[altitudes.length - 1])}m
              </Text>
            </View>
          ) : (
            <Text style={styles.terrainHint}>움직이면 지나온 길의 높낮이가 그려집니다.</Text>
          )}
        </View>
      </ScrollView>

      <View style={styles.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={photoCount > 0 ? `사진 찍기, 지금까지 ${photoCount}장` : '사진 찍기'}
          disabled={cameraBusy}
          onPress={onPhoto}
          style={({pressed}) => [styles.photo, pressed && styles.pressed]}>
          {cameraBusy ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <Icon name="camera" size={27} color={colors.ink} />
          )}
          <Text style={styles.photoText} maxFontSizeMultiplier={1.2}>
            {photoCount > 0 ? `${photoCount}장` : '사진'}
          </Text>
        </Pressable>
        <HoldToStopButton onStop={onStop} />
      </View>
      <SosBar />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.white},
  body: {flexGrow: 1},
  status: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    gap: 6,
  },
  statusLabel: {flexDirection: 'row', alignItems: 'center', gap: 8},
  dot: {width: 13, height: 13, borderRadius: 7, backgroundColor: colors.sos},
  statusText: {fontSize: 20, fontWeight: '800', color: colors.ink},
  gpsText: {fontSize: 16, fontWeight: '700', color: colors.pine},
  gpsWeak: {color: colors.sosDark},
  distance: {
    paddingHorizontal: 20,
    fontSize: 108,
    lineHeight: 124,
    fontWeight: '800',
    letterSpacing: -4,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  distanceCompact: {fontSize: 80, lineHeight: 92, letterSpacing: -3},
  distanceUnit: {fontSize: 34, letterSpacing: 0},
  metrics: {flexDirection: 'row', paddingHorizontal: 20, gap: 16},
  metricTime: {flex: 1.3},
  metric: {flex: 1},
  metricValue: {fontSize: 38, lineHeight: 48, letterSpacing: -1, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums']},
  metricUnit: {fontSize: 22},
  metricLabel: {fontSize: 17, fontWeight: '600', color: colors.muted},
  terrainArea: {flex: 1, minHeight: 120, paddingTop: 48, justifyContent: 'flex-end'},
  terrainBox: {flex: 1, width: '78%'},
  terrain: {flex: 1},
  marker: {
    position: 'absolute',
    right: -10,
    width: 20,
    height: 20,
    marginBottom: -11,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: colors.ink,
    backgroundColor: colors.marker,
  },
  nowText: {position: 'absolute', right: 4, marginBottom: 14, fontSize: 20, fontWeight: '800', color: colors.ink},
  terrainHint: {paddingHorizontal: 20, paddingBottom: 24, fontSize: 17, lineHeight: 25, color: colors.muted},
  controls: {flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8},
  photo: {
    width: 106,
    minHeight: 72,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  photoText: {fontSize: 20, fontWeight: '800', color: colors.ink},
  pressed: {opacity: 0.6},
});

export default RecordingView;
