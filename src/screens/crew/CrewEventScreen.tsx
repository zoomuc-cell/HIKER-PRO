// 일정 상세: 시간·장소·정원, 참석/미정/불참, 참석자와 대기자. 정원이 차면 서버가 대기로 돌린다.
import React, {useCallback, useState} from 'react';
import {ActivityIndicator, Alert, ScrollView, Text, TouchableOpacity, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {CrewEvent, cancelEvent, getEvent, getSession, listMyCrews, listRsvps, rsvp} from '../../services/CrewService';
import {formatDday, formatEventWhen} from '../../utils/crewFormat';
import {useCrewBack} from './useCrewBack';
import {GREEN, INK, MUTED, crewStyles as s} from './crewStyles';

const ANSWERS = [
  {value: 'going', label: '참석', icon: 'check-circle-outline'},
  {value: 'maybe', label: '미정', icon: 'help-circle-outline'},
  {value: 'not_going', label: '불참', icon: 'close-circle-outline'},
] as const;

const CrewEventScreen = ({navigation, route}: any) => {
  const {crewId, eventId} = route?.params || {};
  const backParams = React.useMemo(() => ({crewId}), [crewId]);
  useCrewBack(navigation, 'CrewHome', backParams);
  const [event, setEvent] = useState<CrewEvent | null>(null);
  const [rsvps, setRsvps] = useState<any[]>([]);
  const [myId, setMyId] = useState('');
  const [isStaff, setIsStaff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!eventId) {
      return;
    }
    setError('');
    try {
      const session = await getSession();
      setMyId(session?.user.id || '');
      const [ev, rs, mine] = await Promise.all([getEvent(eventId), listRsvps(eventId), listMyCrews()]);
      setEvent(ev);
      setRsvps(rs);
      const me = mine.find(c => c.id === crewId);
      setIsStaff(me?.role === 'leader' || me?.role === 'staff');
      if (ev) {
        navigation.setOptions({title: ev.title});
      }
    } catch (e: any) {
      setError(e?.message || '일정을 불러오지 못했습니다.');
    }
  }, [crewId, eventId, navigation]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const answer = async (value: 'going' | 'maybe' | 'not_going') => {
    setBusy(true);
    try {
      const result = await rsvp(eventId, value);
      if (value === 'going' && result === 'waitlist') {
        Alert.alert('대기 명단에 올렸어요', '정원이 찼습니다. 자리가 나면 순서대로 참석으로 바뀝니다.');
      }
      await load();
    } catch (e: any) {
      Alert.alert('참석 여부', e?.message || '저장하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const confirmCancel = () =>
    Alert.alert('일정 취소', '이 일정을 취소할까요? 크루원 목록에서 사라집니다.', [
      {text: '아니요', style: 'cancel'},
      {
        text: '일정 취소',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelEvent(eventId);
            navigation.navigate('CrewHome', {crewId});
          } catch (e: any) {
            Alert.alert('일정 취소', e?.message || '취소하지 못했습니다.');
          }
        },
      },
    ]);

  if (!event) {
    return (
      <View style={s.center}>
        {error ? <Text style={s.error}>{error}</Text> : <ActivityIndicator color={GREEN} size="large" />}
      </View>
    );
  }

  const mine = rsvps.find(r => r.user_id === myId)?.answer;
  const going = rsvps.filter(r => r.answer === 'going');
  const waiting = rsvps.filter(r => r.answer === 'waitlist');
  const maybe = rsvps.filter(r => r.answer === 'maybe');

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.scroll}>
      <View style={s.card}>
        <View style={s.row}>
          <Text style={[s.title, {flex: 1}]}>{event.title}</Text>
          <View style={s.badge}>
            <Text style={s.badgeText}>{formatDday(event.starts_at)}</Text>
          </View>
        </View>
        <Info icon="clock-outline" text={formatEventWhen(event.starts_at)} />
        {!!event.meet_place && <Info icon="map-marker-outline" text={event.meet_place} />}
        <Info
          icon="account-multiple-outline"
          text={event.capacity ? `참석 ${going.length} / 정원 ${event.capacity}명` : `참석 ${going.length}명`}
        />
        {!!event.fee_note && <Info icon="cash" text={event.fee_note} />}
      </View>

      <Text style={s.section}>참석 여부</Text>
      <View style={[s.row, {gap: 8}]}>
        {ANSWERS.map(a => {
          const on = mine === a.value || (a.value === 'going' && mine === 'waitlist');
          return (
            <TouchableOpacity
              key={a.value}
              disabled={busy}
              accessibilityRole="radio"
              accessibilityState={{selected: on}}
              style={[on ? s.primary : s.secondary, {flex: 1, marginTop: 0}, busy && s.disabled]}
              onPress={() => answer(a.value)}>
              <Icon name={a.icon} size={18} color={on ? '#FFF' : GREEN} />
              <Text style={on ? s.primaryText : s.secondaryText}>{a.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {mine === 'waitlist' && (
        <Text style={s.hint}>대기 {waiting.findIndex(r => r.user_id === myId) + 1}번째입니다.</Text>
      )}

      <Text style={s.section}>참석 {going.length}명</Text>
      <Names rows={going} myId={myId} empty="아직 참석자가 없습니다." />
      {waiting.length > 0 && (
        <>
          <Text style={s.section}>대기 {waiting.length}명</Text>
          <Names rows={waiting} myId={myId} />
        </>
      )}
      {maybe.length > 0 && (
        <>
          <Text style={s.section}>미정 {maybe.length}명</Text>
          <Names rows={maybe} myId={myId} />
        </>
      )}

      <TouchableOpacity style={[s.primary, {marginTop: 22}]} onPress={() => navigation.navigate('Track')}>
        <Icon name="walk" size={20} color="#FFF" />
        <Text style={s.primaryText}>활동 기록 열기</Text>
      </TouchableOpacity>
      {isStaff && (
        <TouchableOpacity style={s.secondary} onPress={confirmCancel}>
          <Text style={[s.secondaryText, {marginLeft: 0}]}>일정 취소</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
};

const Info = ({icon, text}: {icon: string; text: string}) => (
  <View style={[s.row, {marginTop: 10}]}>
    <Icon name={icon} size={18} color={MUTED} />
    <Text style={{marginLeft: 8, fontSize: 15, color: INK, flex: 1}}>{text}</Text>
  </View>
);

const Names = ({rows, myId, empty}: {rows: any[]; myId: string; empty?: string}) =>
  rows.length === 0 ? (
    <Text style={s.empty}>{empty}</Text>
  ) : (
    <View style={s.chips}>
      {rows.map(r => (
        <View key={r.user_id} style={s.chip}>
          <Text style={s.chipText}>
            {r.profiles?.nickname || '크루원'}
            {r.user_id === myId ? ' (나)' : ''}
          </Text>
        </View>
      ))}
    </View>
  );

export default CrewEventScreen;
