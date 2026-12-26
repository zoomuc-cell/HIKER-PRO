import {MD3LightTheme} from 'react-native-paper';

// 앱 공통 색. 햇빛 아래에서도 읽히도록 흰 바탕에 글자는 모두 명도 대비 4.5:1 이상인 색만 쓴다.
export const colors = {
  ink: '#0F2E1E',
  pine: '#1F5A38',
  muted: '#4A5A50',
  line: '#CBD5CD',
  mist: '#8DB59B',
  sos: '#C2182B',
  sosDark: '#A31222',
  marker: '#FFC400',
  locationBg: '#FFF1B8',
  white: '#FFFFFF',
};

// react-native-paper 기본 색(보라)이 버튼·카드에 섞이지 않도록 앱 색으로 고정한다.
export const paperTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: colors.pine,
    onPrimary: colors.white,
    primaryContainer: '#E8F0E9',
    onPrimaryContainer: colors.ink,
    secondary: colors.pine,
    secondaryContainer: '#E8F0E9',
    onSecondaryContainer: colors.ink,
    surface: colors.white,
    surfaceVariant: '#E8F0E9',
    background: colors.white,
    onSurface: colors.ink,
    onSurfaceVariant: colors.muted,
    outline: colors.muted,
    elevation: {
      ...MD3LightTheme.colors.elevation,
      level1: colors.white,
      level2: colors.white,
      level3: colors.white,
    },
  },
};
