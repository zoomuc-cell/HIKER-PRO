// 클럽 화면은 숨겨진 탭 route 라서 기본 '뒤로'가 홈으로 간다.
// 화면마다 돌아갈 곳을 정해 헤더의 ← 버튼과 Android 뒤로 버튼을 같은 곳으로 보낸다.
import React, {useCallback, useLayoutEffect} from 'react';
import {BackHandler, TouchableOpacity} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

export const useCrewBack = (navigation: any, target: string, params?: Record<string, unknown>) => {
  const goBack = useCallback(() => navigation.navigate(target, params), [navigation, target, params]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerLeft: () => (
        <TouchableOpacity accessibilityLabel="뒤로" onPress={goBack} style={{paddingHorizontal: 14}}>
          <Icon name="arrow-left" size={24} color="#FFF" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, goBack]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        goBack();
        return true;
      });
      return () => sub.remove();
    }, [goBack]),
  );
};
