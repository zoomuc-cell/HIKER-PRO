// 하단 '클럽' 탭: 내 클럽 목록과 다가오는 일정. 처음이면 로그인 → 닉네임 → 클럽 만들기/초대 코드로 가입.
import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  CREW_KIND_LABEL,
  CrewEvent,
  MyCrew,
  getMyProfile,
  getSession,
  isCrewServerConfigured,
  listMyCrews,
  listPendingRequests,
  listUpcomingEvents,
  onAuthChange,
  saveMyProfile,
  startLogin,
} from '../../services/CrewService';
import {formatDday, formatEventWhen} from '../../utils/crewFormat';
import {GREEN, crewStyles as s} from './crewStyles';

type Stage = 'loading' | 'no-server' | 'login' | 'profile' | 'ready';

const ROLE_LABEL = {leader: '클럽장', staff: '운영진', member: ''} as const;

const CrewScreen = ({navigation}: any) => {
  const [stage, setStage] = useState<Stage>('loading');
  const [crews, setCrews] = useState<MyCrew[]>([]);
  const [events, setEvents] = useState<CrewEvent[]>([]);
  const [pending, setPending] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!isCrewServerConfigured()) {
      setStage('no-server');
      return;
    }
    setError('');
    try {
      if (!(await getSession())) {
        setStage('login');
        return;
      }
      const profile = await getMyProfile();
      if (!profile) {
        setStage('profile');
        return;
      }
      const mine = await listMyCrews();
      const active = mine.filter(crew => crew.status === 'active');
      setCrews(active);
      setPending(await listPendingRequests());
      setEvents(await listUpcomingEvents(active.map(crew => crew.id)));
      setStage('ready');
    } catch (e: any) {
      setError(e?.message || '클럽 정보를 불러오지 못했습니다.');
      setStage(current => (current === 'loading' ? 'ready' : current));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 브라우저 로그인에서 돌아오면 다시 읽는다
  useEffect(() => onAuthChange(() => load()), [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const login = async (provider: 'kakao' | 'apple') => {
    try {
      await startLogin(provider);
    } catch (e: any) {
      Alert.alert('로그인', e?.message || '로그인을 시작하지 못했습니다.');
    }
  };

  const saveNickname = async () => {
    const name = nickname.trim();
    if (name.length < 1 || name.length > 20) {
      setError('닉네임은 1~20자로 적어 주세요.');
      return;
    }
    setBusy(true);
    try {
      await saveMyProfile(name);
      await load();
    } catch (e: any) {
      setError(e?.message || '저장하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  if (stage === 'loading') {
    return (
      <View style={s.center}>
        <ActivityIndicator color={GREEN} size="large" />
      </View>
    );
  }

  if (stage === 'no-server') {
    return (
      <View style={s.center}>
        <Icon name="account-group-outline" size={64} color={GREEN} />
        <Text style={[s.title, {marginTop: 12}]}>클럽 서버 준비 중</Text>
        <Text style={s.subtitle}>클럽 기능은 곧 열립니다.{'\n'}기존 기록·지도·사진첩은 그대로 쓸 수 있어요.</Text>
      </View>
    );
  }

  if (stage === 'login') {
    return (
      <View style={s.center}>
        <Icon name="account-group" size={64} color={GREEN} />
        <Text style={[s.title, {marginTop: 12}]}>함께 걷고 달리는 클럽</Text>
        <Text style={s.subtitle}>
          클럽 기능은 로그인이 필요합니다.{'\n'}혼자 쓰는 기록 기능은 로그인 없이 그대로 쓸 수 있어요.
        </Text>
        <View style={{alignSelf: 'stretch', marginTop: 20}}>
          <TouchableOpacity
            style={[s.primary, {backgroundColor: '#FEE500'}]}
            onPress={() => login('kakao')}
            accessibilityRole="button">
            <Icon name="chat" size={20} color="#191919" />
            <Text style={[s.primaryText, {color: '#191919'}]}>카카오로 시작하기</Text>
          </TouchableOpacity>
          {Platform.OS === 'ios' && (
            <TouchableOpacity
              style={[s.primary, {backgroundColor: '#000'}]}
              onPress={() => login('apple')}
              accessibilityRole="button">
              <Icon name="apple" size={20} color="#FFF" />
              <Text style={s.primaryText}>Apple로 시작하기</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  if (stage === 'profile') {
    return (
      <View style={s.center}>
        <Text style={s.title}>클럽에서 쓸 닉네임</Text>
        <Text style={s.subtitle}>회원에게 보이는 이름입니다. 나중에 바꿀 수 있어요.</Text>
        <TextInput
          style={[s.input, {alignSelf: 'stretch', marginTop: 18}]}
          value={nickname}
          onChangeText={setNickname}
          placeholder="예: 청계산다람쥐"
          maxLength={20}
          returnKeyType="done"
          onSubmitEditing={saveNickname}
        />
        {!!error && <Text style={s.error}>{error}</Text>}
        <TouchableOpacity
          style={[s.primary, {alignSelf: 'stretch'}, busy && s.disabled]}
          disabled={busy}
          onPress={saveNickname}>
          <Text style={s.primaryText}>시작하기</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const crewName = (id: string) => crews.find(crew => crew.id === id)?.name || '';

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.scroll}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      {!!error && <Text style={s.error}>{error}</Text>}

      <Text style={[s.section, {marginTop: 4}]}>다가오는 일정</Text>
      {events.length === 0 ? (
        <Text style={s.empty}>예정된 클럽 일정이 없습니다.</Text>
      ) : (
        events.slice(0, 5).map(event => (
          <TouchableOpacity
            key={event.id}
            style={s.card}
            onPress={() => navigation.navigate('CrewEvent', {crewId: event.crew_id, eventId: event.id})}>
            <View style={s.row}>
              <Text style={[s.cardTitle, {flex: 1}]} numberOfLines={1}>
                {event.title}
              </Text>
              <View style={s.badge}>
                <Text style={s.badgeText}>{formatDday(event.starts_at)}</Text>
              </View>
            </View>
            <Text style={s.cardMeta}>
              {crewName(event.crew_id)} · {formatEventWhen(event.starts_at)}
              {event.meet_place ? ` · ${event.meet_place}` : ''}
            </Text>
          </TouchableOpacity>
        ))
      )}

      <Text style={s.section}>내 클럽</Text>
      {crews.length === 0 ? (
        <Text style={s.empty}>아직 가입한 클럽이 없습니다.{'\n'}클럽을 만들거나 초대 코드로 가입해 보세요.</Text>
      ) : (
        crews.map(crew => (
          <TouchableOpacity
            key={crew.id}
            style={[s.card, s.row]}
            onPress={() => navigation.navigate('CrewHome', {crewId: crew.id})}>
            <Icon name="account-group" size={36} color={GREEN} />
            <View style={{flex: 1, marginLeft: 12}}>
              <View style={s.row}>
                <Text style={s.cardTitle} numberOfLines={1}>
                  {crew.name}
                </Text>
                {!!ROLE_LABEL[crew.role] && (
                  <View style={s.badge}>
                    <Text style={s.badgeText}>{ROLE_LABEL[crew.role]}</Text>
                  </View>
                )}
              </View>
              <Text style={s.cardMeta}>
                {CREW_KIND_LABEL[crew.kind]}
                {crew.region ? ` · ${crew.region}` : ''}
              </Text>
            </View>
            <Icon name="chevron-right" size={24} color="#90A4AE" />
          </TouchableOpacity>
        ))
      )}
      {pending > 0 && <Text style={s.hint}>가입 승인을 기다리는 클럽이 {pending}곳 있습니다.</Text>}

      <TouchableOpacity style={s.primary} onPress={() => navigation.navigate('CrewCreate')}>
        <Icon name="plus" size={20} color="#FFF" />
        <Text style={s.primaryText}>클럽 만들기</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.secondary} onPress={() => navigation.navigate('CrewJoin', {})}>
        <Icon name="ticket-confirmation-outline" size={20} color={GREEN} />
        <Text style={s.secondaryText}>초대 코드로 가입</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

export default CrewScreen;
