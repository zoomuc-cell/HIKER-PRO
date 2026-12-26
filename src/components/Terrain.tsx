import React, {useState} from 'react';
import {PixelRatio, StyleSheet, View} from 'react-native';
import type {ViewStyle} from 'react-native';
import {terrainHeights} from '../utils/insights';
import {colors} from '../theme';

// 가장 낮은 곳도 이만큼은 채워 땅처럼 보이게 한다
export const TERRAIN_BASE = 0.1;

type Props = {
  altitudes: number[];
  // 이 고도 차이 이상이면 높이를 꽉 채운다. 평지 기록이 산처럼 보이지 않게 한다.
  fullRangeM: number;
  style?: ViewStyle;
};

// 고도 변화를 산 모양으로 그린다. 그래픽 라이브러리를 새로 넣지 않고
// 구간마다 사각형 위에 삼각형(투명 테두리)을 얹어 비탈을 만든다.
const Terrain = ({altitudes, fullRangeM, style}: Props) => {
  const [size, setSize] = useState({width: 0, height: 0});
  // 화면 픽셀에 맞춰 이웃 구간 사이에 흰 틈이 생기지 않게 한다
  const snap = PixelRatio.roundToNearestPixel;
  const pixel = 1 / PixelRatio.get();
  const heights = terrainHeights(altitudes, fullRangeM).map(ratio =>
    snap((TERRAIN_BASE + ratio * (1 - TERRAIN_BASE)) * size.height),
  );
  const step = heights.length > 1 ? size.width / (heights.length - 1) : 0;

  return (
    <View
      style={[styles.box, style]}
      onLayout={event => {
        const {width, height} = event.nativeEvent.layout;
        setSize({width, height});
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {step > 0
        ? heights.slice(1).map((end, index) => {
            const start = heights[index];
            const low = Math.min(start, end);
            const left = snap(index * step);
            const width = snap((index + 1) * step) - left;
            return (
              <React.Fragment key={index}>
                <View style={[styles.ground, {left, width, height: low}]} />
                <View
                  style={[
                    styles.slope,
                    {bottom: low, borderBottomWidth: Math.abs(end - start)},
                    // 높은 쪽으로 한 픽셀 겹친다 (테두리 두께가 내림되어도 틈이 없게)
                    end > start
                      ? {left, borderLeftWidth: width + pixel}
                      : {left: left - pixel, borderRightWidth: width + pixel},
                  ]}
                />
              </React.Fragment>
            );
          })
        : null}
    </View>
  );
};

const styles = StyleSheet.create({
  box: {overflow: 'hidden'},
  ground: {position: 'absolute', bottom: 0, backgroundColor: colors.pine},
  slope: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: colors.pine,
  },
});

export default Terrain;
