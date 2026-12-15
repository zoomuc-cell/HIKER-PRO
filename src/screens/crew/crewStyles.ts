// 클럽 화면 공통 스타일. 앱의 다른 화면과 같은 초록(#2E7D32)·회색 계열을 쓴다.
import {StyleSheet} from 'react-native';

export const GREEN = '#2E7D32';
export const GREEN_LIGHT = '#E8F5E9';
export const INK = '#263238';
export const MUTED = '#607D8B';
export const LINE = '#CFD8DC';
export const BG = '#F5F7F6';
export const DANGER = '#C62828';

export const crewStyles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: BG},
  scroll: {padding: 16, paddingBottom: 40},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: BG},
  title: {fontSize: 22, fontWeight: '800', color: INK},
  subtitle: {marginTop: 6, fontSize: 15, lineHeight: 22, color: MUTED, textAlign: 'center'},
  section: {marginTop: 22, marginBottom: 8, fontSize: 16, fontWeight: '800', color: INK},
  card: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E0E6E3',
  },
  row: {flexDirection: 'row', alignItems: 'center'},
  cardTitle: {fontSize: 17, fontWeight: '800', color: INK},
  cardMeta: {marginTop: 3, fontSize: 14, color: MUTED},
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: GREEN_LIGHT,
    marginLeft: 6,
  },
  badgeText: {fontSize: 12, fontWeight: '800', color: GREEN},
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GREEN,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 10,
  },
  primaryText: {color: '#FFF', fontSize: 16, fontWeight: '800', marginLeft: 6},
  secondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GREEN_LIGHT,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 10,
  },
  secondaryText: {color: GREEN, fontSize: 16, fontWeight: '800', marginLeft: 6},
  disabled: {opacity: 0.45},
  label: {marginTop: 16, marginBottom: 6, fontSize: 15, fontWeight: '700', color: INK},
  input: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 16,
    color: INK,
  },
  hint: {marginTop: 5, fontSize: 13, color: MUTED, lineHeight: 18},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: LINE,
  },
  chipOn: {backgroundColor: GREEN, borderColor: GREEN},
  chipText: {fontSize: 15, color: '#37474F'},
  chipTextOn: {color: '#FFF', fontWeight: '800'},
  empty: {textAlign: 'center', color: MUTED, fontSize: 15, lineHeight: 22, paddingVertical: 18},
  error: {marginTop: 10, color: DANGER, fontSize: 14, textAlign: 'center'},
});
