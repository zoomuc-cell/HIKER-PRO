import React, {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Terrain from './Terrain';
import {loadRoutePoints} from '../services/ActivityStore';
import {elevationProfile, formatDuration, formatKm, profileAltitudes} from '../utils/insights';
import {colors} from '../theme';

// 상승이 이만큼이면 그림을 꽉 채운다. 기록끼리 산의 크기를 비교할 수 있다.
const FULL_RANGE_M = 600;

type Item = {
  id: string;
  startedAt: number;
  distanceM: number;
  durationSec: number;
  elevationM: number;
  estimatedFloors?: number;
  hasRoute?: boolean;
  routePoints?: any[];
  profile?: number[];
  photos?: any[];
};

type Props = {
  item: Item;
  label: string;
  icon: string;
  // 예전 기록에는 profile 이 없어 경로를 읽어야 한다. 기록이 많을 때는 앞쪽 몇 개만 읽는다.
  loadShape: boolean;
  onPress: () => void;
};

// 한 번 읽은 예전 기록의 산 모양 (기록 내용은 바뀌지 않는다)
const shapeCache = new Map<string, number[]>();

const dateText = (timestamp: number) => {
  const date = new Date(timestamp);
  const year = date.getFullYear() === new Date().getFullYear() ? '' : `${date.getFullYear()}년 `;
  return `${year}${date.getMonth() + 1}월 ${date.getDate()}일 ${'일월화수목금토'[date.getDay()]}요일`;
};

const HistoryRow = ({item, label, icon, loadShape, onPress}: Props) => {
  const [shape, setShape] = useState<number[]>(item.profile || shapeCache.get(item.id) || []);

  useEffect(() => {
    if (item.profile || !loadShape || shapeCache.has(item.id) || (!item.hasRoute && !item.routePoints)) {
      return;
    }
    let active = true;
    loadRoutePoints(item).then(points => {
      const altitudes = profileAltitudes(elevationProfile(points, 24));
      shapeCache.set(item.id, altitudes);
      if (active) {
        setShape(altitudes);
      }
    });
    return () => {
      active = false;
    };
  }, [item, loadShape]);

  const photoCount = item.photos?.length || 0;
  const facts = [
    formatKm(item.distanceM),
    formatDuration(item.durationSec),
    item.estimatedFloors ? `약 ${item.estimatedFloors}층` : `${item.elevationM}m 상승`,
  ];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${dateText(item.startedAt)}, ${facts.join(', ')}`}
      accessibilityHint="경로와 구간 기록, 고도를 봅니다"
      onPress={onPress}
      style={({pressed}) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.shape}>
        {shape.length > 1 ? (
          <Terrain altitudes={shape} fullRangeM={FULL_RANGE_M} style={styles.terrain} />
        ) : (
          <Icon name={icon} size={34} color={colors.pine} />
        )}
      </View>
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{label}</Text>
          {photoCount > 0 ? <Text style={styles.date}>사진 {photoCount}장</Text> : null}
        </View>
        <Text style={styles.date}>{dateText(item.startedAt)}</Text>
        <View style={styles.facts}>
          {facts.map(fact => (
            <Text key={fact} style={styles.fact}>{fact}</Text>
          ))}
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  pressed: {opacity: 0.6},
  shape: {width: 72, height: 52, justifyContent: 'flex-end', alignItems: 'stretch'},
  terrain: {height: 52},
  text: {flex: 1},
  titleRow: {flexDirection: 'row', alignItems: 'baseline', gap: 10},
  title: {fontSize: 19, fontWeight: '800', color: colors.ink},
  date: {marginTop: 1, fontSize: 15, color: colors.muted},
  facts: {flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, marginTop: 4},
  fact: {fontSize: 16, fontWeight: '700', color: colors.ink},
});

export default HistoryRow;
