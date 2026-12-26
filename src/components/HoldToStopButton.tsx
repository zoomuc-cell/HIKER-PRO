import React, {useRef, useState} from 'react';
import {Alert, Animated, Easing, Pressable, StyleSheet, Text} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {colors} from '../theme';

const HOLD_MS = 1000;

type Props = {onStop: () => void};

// 스치기만 해도 산행 기록이 끝나는 일을 막는다. 1초 동안 누르면 끝나고,
// 짧게 누르면(화면 낭독기 포함) 끝낼지 한 번 묻는다.
const HoldToStopButton = ({onStop}: Props) => {
  const progress = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);

  const pressIn = () => {
    Animated.timing(progress, {
      toValue: 1,
      duration: HOLD_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start();
  };

  const pressOut = () => {
    progress.stopAnimation();
    Animated.timing(progress, {toValue: 0, duration: 150, useNativeDriver: true}).start();
  };

  const confirm = () =>
    Alert.alert('기록을 끝낼까요?', '끝내면 지금까지의 기록을 저장합니다.', [
      {text: '계속 기록', style: 'cancel'},
      {text: '끝내기', style: 'destructive', onPress: onStop},
    ]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="기록 끝내기"
      delayLongPress={HOLD_MS}
      onPressIn={pressIn}
      onPressOut={pressOut}
      onLongPress={onStop}
      onPress={confirm}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={styles.button}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.fill,
          {
            width,
            transform: [
              {translateX: progress.interpolate({inputRange: [0, 1], outputRange: [-width, 0]})},
            ],
          },
        ]}
      />
      <Icon name="stop" size={28} color={colors.white} />
      <Text style={styles.text} maxFontSizeMultiplier={1.2}>길게 눌러 끝내기</Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    flex: 1,
    minHeight: 72,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fill: {position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#2E7D50'},
  text: {fontSize: 20, fontWeight: '800', color: colors.white},
});

export default HoldToStopButton;
