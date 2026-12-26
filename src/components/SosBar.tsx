import React, {useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LocationService from '../services/LocationService';
import {fetchFreshLocation} from '../utils/freshLocation';
import {
  locationNote,
  parseContact,
  phoneForUrl,
  smsUrl,
  sosMessage,
  spokenLocation,
  toSosLocation,
  type EmergencyContact,
  type ValidLocation,
} from '../utils/sos';
import {colors} from '../theme';

const EMERGENCY_CONTACT_KEY = 'hiker_emergency_contact';

const openUrl = (url: string, failTitle: string) => {
  Linking.openURL(url).catch(() => {
    Alert.alert(failTitle, '연결하지 못했습니다. 직접 전화해 주세요.');
  });
};

// 홈·지도·기록 중 화면의 같은 자리에 두는 SOS 버튼.
// 누르면 119 버튼이 바로 뜨고, 위치는 창이 열린 뒤에 찾는다 (위치를 기다리느라 신고가 늦어지지 않게).
const SosBar = () => {
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [contact, setContact] = useState<EmergencyContact | null>(null);
  const [location, setLocation] = useState<ValidLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const requestRef = useRef(0);

  const locate = async () => {
    const request = ++requestRef.current;
    setLocating(true);
    const fresh = toSosLocation(await fetchFreshLocation(), Date.now());
    if (request !== requestRef.current) {
      return;
    }
    setLocating(false);
    if (fresh) {
      setLocation(fresh);
    }
  };

  const open = () => {
    setLocation(toSosLocation(LocationService.getLastKnownLocation(), Date.now()));
    setVisible(true);
    AsyncStorage.getItem(EMERGENCY_CONTACT_KEY)
      .then(raw => setContact(parseContact(raw)))
      .catch(() => {});
    locate();
  };

  const close = () => {
    requestRef.current += 1;
    setLocating(false);
    setVisible(false);
  };

  const sendSms = (phone: string) =>
    openUrl(smsUrl(phone, sosMessage(location, Date.now()), Platform.OS), '문자 전송 실패');

  const spoken = location ? spokenLocation(location) : null;

  return (
    <View style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="SOS 긴급 구조 요청"
        onPress={open}
        style={({pressed}) => [styles.sosButton, pressed && styles.sosPressed]}>
        <Icon name="phone-alert" size={28} color={colors.white} />
        <Text style={styles.sosText} maxFontSizeMultiplier={1.4}>SOS 긴급 구조</Text>
      </Pressable>

      <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
        <View style={[styles.backdrop, {paddingTop: insets.top + 16}]}>
          <View style={styles.sheet}>
            <ScrollView contentContainerStyle={[styles.sheetContent, {paddingBottom: insets.bottom + 16}]}>
              <Text style={styles.title} accessibilityRole="header">긴급 구조</Text>

              <View style={styles.location} accessibilityLiveRegion="polite">
                {location && spoken ? (
                  <>
                    <Text style={styles.locationHint}>119에 이 위치를 불러 주세요</Text>
                    <Text style={styles.coordinate} selectable>{spoken.latitude}</Text>
                    <Text style={styles.coordinate} selectable>{spoken.longitude}</Text>
                    <Text style={styles.locationHint}>
                      {locationNote(location, Date.now())}
                      {locating ? ', 새 위치 찾는 중' : ''}
                    </Text>
                  </>
                ) : locating ? (
                  <View style={styles.locatingRow}>
                    <ActivityIndicator color={colors.ink} />
                    <Text style={styles.locatingText} lineBreakStrategyIOS="hangul-word">위치를 찾고 있어요. 기다리지 말고 먼저 전화하세요.</Text>
                  </View>
                ) : (
                  <>
                    <Text style={styles.locatingText} lineBreakStrategyIOS="hangul-word">
                      위치를 찾지 못했어요. 전화로 주변의 이정표나 산악위치표지판 번호를 알려 주세요.
                    </Text>
                    <Pressable accessibilityRole="button" onPress={locate} style={styles.retry}>
                      <Text style={styles.retryText}>위치 다시 찾기</Text>
                    </Pressable>
                  </>
                )}
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => openUrl('tel:119', '119 전화 실패')}
                style={({pressed}) => [styles.call119, pressed && styles.sosPressed]}>
                <Icon name="phone" size={34} color={colors.white} />
                <Text style={styles.call119Text} maxFontSizeMultiplier={1.3}>119에 전화</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => sendSms('119')}
                style={({pressed}) => [styles.sms119, pressed && styles.pressed]}>
                <Icon name="message-text" size={27} color={colors.sosDark} />
                <Text style={styles.sms119Text} maxFontSizeMultiplier={1.3}>119에 위치 문자</Text>
              </Pressable>

              {contact ? (
                <>
                  <Text style={styles.contactTitle}>비상연락처 {contact.name || contact.phone}</Text>
                  <View style={styles.contactRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="비상연락처에 전화"
                      onPress={() => openUrl('tel:' + phoneForUrl(contact.phone), '전화 연결 실패')}
                      style={({pressed}) => [styles.contactButton, pressed && styles.pressed]}>
                      <Icon name="phone" size={24} color={colors.ink} />
                      <Text style={styles.contactText} maxFontSizeMultiplier={1.3}>전화</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="비상연락처에 위치 문자"
                      onPress={() => sendSms(phoneForUrl(contact.phone))}
                      style={({pressed}) => [styles.contactButton, pressed && styles.pressed]}>
                      <Icon name="message-text" size={24} color={colors.ink} />
                      <Text style={styles.contactText} maxFontSizeMultiplier={1.3}>위치 문자</Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <Text style={styles.noContact}>프로필에서 비상연락처를 등록하면 여기에서 바로 연락할 수 있어요.</Text>
              )}

              <Pressable accessibilityRole="button" onPress={close} style={styles.close}>
                <Text style={styles.closeText}>닫기</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, backgroundColor: colors.white},
  sosButton: {
    minHeight: 60,
    borderRadius: 14,
    backgroundColor: colors.sos,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  sosPressed: {backgroundColor: '#8E0F1D'},
  pressed: {opacity: 0.6},
  sosText: {color: colors.white, fontSize: 21, fontWeight: '800'},
  backdrop: {flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,46,30,0.75)'},
  sheet: {
    maxHeight: '100%',
    backgroundColor: colors.white,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: 'hidden',
  },
  sheetContent: {paddingHorizontal: 20, paddingTop: 24},
  title: {fontSize: 27, fontWeight: '800', color: colors.ink},
  location: {
    marginTop: 14,
    marginBottom: 18,
    padding: 16,
    minHeight: 112,
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.locationBg,
  },
  locationHint: {fontSize: 17, lineHeight: 24, fontWeight: '600', color: colors.ink},
  coordinate: {fontSize: 34, lineHeight: 44, fontWeight: '800', color: colors.ink},
  locatingRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  locatingText: {flexShrink: 1, fontSize: 18, lineHeight: 26, fontWeight: '700', color: colors.ink},
  retry: {alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center'},
  retryText: {fontSize: 18, fontWeight: '800', color: colors.ink, textDecorationLine: 'underline'},
  call119: {
    minHeight: 96,
    borderRadius: 14,
    backgroundColor: colors.sos,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  call119Text: {fontSize: 32, fontWeight: '800', color: colors.white},
  sms119: {
    minHeight: 68,
    marginTop: 12,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: colors.sos,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 11,
  },
  sms119Text: {fontSize: 22, fontWeight: '800', color: colors.sosDark},
  contactTitle: {marginTop: 20, fontSize: 18, fontWeight: '700', color: colors.ink},
  contactRow: {flexDirection: 'row', gap: 10, marginTop: 10},
  contactButton: {
    flex: 1,
    minHeight: 62,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  contactText: {fontSize: 19, fontWeight: '800', color: colors.ink},
  noContact: {marginTop: 18, fontSize: 16, lineHeight: 23, color: colors.muted},
  close: {minHeight: 56, marginTop: 10, alignItems: 'center', justifyContent: 'center'},
  closeText: {fontSize: 20, fontWeight: '700', color: colors.ink},
});

export default SosBar;
