// 크루 홈: 이번 달 요약 + [일정 | 게시판 | 멤버]. 운영진은 일정 만들기·공지·가입 승인을 한다.
import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  Share,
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
  CrewPost,
  MyCrew,
  approveMember,
  createEvent,
  createInvite,
  createPost,
  crewMonthSummary,
  getSession,
  leaveCrew,
  listMembers,
  listMyCrews,
  listPosts,
  listUpcomingEvents,
  removeMember,
  toggleReaction,
} from '../../services/CrewService';
import {buildCrewInviteMessage} from '../../utils/crewLinks';
import {formatAgo, formatDday, formatEventWhen, formatKm, parseEventStart} from '../../utils/crewFormat';
import {CrewChips} from './CrewChips';
import {useCrewBack} from './useCrewBack';
import {GREEN, INK, MUTED, crewStyles as s} from './crewStyles';

type Tab = 'events' | 'board' | 'members';
type Filter = 'all' | 'notice' | 'review' | 'photo';

const TABS: {value: Tab; label: string}[] = [
  {value: 'events', label: '일정'},
  {value: 'board', label: '게시판'},
  {value: 'members', label: '멤버'},
];
const FILTERS: {value: Filter; label: string}[] = [
  {value: 'all', label: '전체'},
  {value: 'notice', label: '공지'},
  {value: 'review', label: '후기'},
  {value: 'photo', label: '사진'},
];

const CrewHomeScreen = ({navigation, route}: any) => {
  const crewId: string = route?.params?.crewId;
  useCrewBack(navigation, 'Crew');
  const [crew, setCrew] = useState<MyCrew | null>(null);
  const [myId, setMyId] = useState('');
  const [summary, setSummary] = useState<{distance_m: number; events: number; members: number} | null>(null);
  const [tab, setTab] = useState<Tab>('events');
  const [filter, setFilter] = useState<Filter>('all');
  const [events, setEvents] = useState<CrewEvent[]>([]);
  const [posts, setPosts] = useState<CrewPost[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [composer, setComposer] = useState<'none' | 'event' | 'post'>('none');

  const isStaff = crew?.role === 'leader' || crew?.role === 'staff';

  const load = useCallback(async () => {
    if (!crewId) {
      return;
    }
    setError('');
    try {
      const session = await getSession();
      setMyId(session?.user.id || '');
      const mine = (await listMyCrews()).find(c => c.id === crewId && c.status === 'active') || null;
      setCrew(mine);
      if (!mine) {
        return;
      }
      const [sum, evs, ps, ms] = await Promise.all([
        crewMonthSummary(crewId),
        listUpcomingEvents([crewId]),
        listPosts(crewId, filter),
        listMembers(crewId),
      ]);
      setSummary(sum);
      setEvents(evs);
      setPosts(ps);
      setMembers(ms);
    } catch (e: any) {
      setError(e?.message || '크루 정보를 불러오지 못했습니다.');
    }
  }, [crewId, filter]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    navigation.setOptions({title: crew?.name || '크루'});
  }, [crew?.name, navigation]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const invite = async () => {
    if (!crew) {
      return;
    }
    try {
      const code = await createInvite(crew.id);
      await Share.share({message: buildCrewInviteMessage(crew.name, code)});
    } catch (e: any) {
      Alert.alert('초대', e?.message || '초대 링크를 만들지 못했습니다.');
    }
  };

  const confirmLeave = () => {
    Alert.alert('크루 나가기', `'${crew?.name}' 크루에서 나갈까요?`, [
      {text: '취소', style: 'cancel'},
      {
        text: '나가기',
        style: 'destructive',
        onPress: async () => {
          try {
            await leaveCrew(crewId);
            navigation.navigate('Crew');
          } catch (e: any) {
            Alert.alert('크루 나가기', e?.message || '나가지 못했습니다.');
          }
        },
      },
    ]);
  };

  if (!crew) {
    return (
      <View style={s.center}>
        {error ? <Text style={s.error}>{error}</Text> : <ActivityIndicator color={GREEN} size="large" />}
      </View>
    );
  }

  const pendingMembers = members.filter(m => m.status === 'pending');
  const activeMembers = members.filter(m => m.status === 'active');

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.scroll}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <View style={s.card}>
        <Text style={s.cardMeta}>
          {CREW_KIND_LABEL[crew.kind]}
          {crew.region ? ` · ${crew.region}` : ''} · {activeMembers.length}명
        </Text>
        {!!crew.intro && <Text style={{marginTop: 8, fontSize: 15, lineHeight: 22, color: INK}}>{crew.intro}</Text>}
        <View style={[s.row, {marginTop: 12, justifyContent: 'space-around'}]}>
          <Stat label="이번 달 거리" value={formatKm(summary?.distance_m)} />
          <Stat label="모임" value={`${summary?.events ?? 0}회`} />
          <Stat label="함께한 사람" value={`${summary?.members ?? 0}명`} />
        </View>
        <View style={[s.row, {gap: 8}]}>
          <TouchableOpacity style={[s.secondary, {flex: 1}]} onPress={invite}>
            <Icon name="share-variant" size={18} color={GREEN} />
            <Text style={s.secondaryText}>초대하기</Text>
          </TouchableOpacity>
          {!!crew.open_chat_url && (
            <TouchableOpacity style={[s.secondary, {flex: 1}]} onPress={() => Linking.openURL(crew.open_chat_url!)}>
              <Icon name="chat-outline" size={18} color={GREEN} />
              <Text style={s.secondaryText}>오픈채팅</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={{marginTop: 8}}>
        <CrewChips options={TABS} value={tab} onChange={setTab} />
      </View>
      {!!error && <Text style={s.error}>{error}</Text>}

      {tab === 'events' && (
        <View style={{marginTop: 12}}>
          {isStaff &&
            (composer === 'event' ? (
              <EventComposer
                onCancel={() => setComposer('none')}
                onSave={async input => {
                  await createEvent(crewId, input);
                  setComposer('none');
                  await load();
                }}
              />
            ) : (
              <TouchableOpacity style={[s.primary, {marginTop: 0, marginBottom: 10}]} onPress={() => setComposer('event')}>
                <Icon name="calendar-plus" size={20} color="#FFF" />
                <Text style={s.primaryText}>일정 만들기</Text>
              </TouchableOpacity>
            ))}
          {events.length === 0 ? (
            <Text style={s.empty}>예정된 일정이 없습니다.</Text>
          ) : (
            events.map(event => (
              <TouchableOpacity
                key={event.id}
                style={s.card}
                onPress={() => navigation.navigate('CrewEvent', {crewId, eventId: event.id})}>
                <View style={s.row}>
                  <Text style={[s.cardTitle, {flex: 1}]} numberOfLines={1}>
                    {event.title}
                  </Text>
                  <View style={s.badge}>
                    <Text style={s.badgeText}>{formatDday(event.starts_at)}</Text>
                  </View>
                </View>
                <Text style={s.cardMeta}>
                  {formatEventWhen(event.starts_at)}
                  {event.meet_place ? ` · ${event.meet_place}` : ''}
                  {event.capacity ? ` · 정원 ${event.capacity}명` : ''}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </View>
      )}

      {tab === 'board' && (
        <View style={{marginTop: 12}}>
          <CrewChips options={FILTERS} value={filter} onChange={setFilter} />
          {composer === 'post' ? (
            <PostComposer
              canNotice={isStaff}
              onCancel={() => setComposer('none')}
              onSave={async (kind, body) => {
                await createPost(crewId, {kind, body});
                setComposer('none');
                await load();
              }}
            />
          ) : (
            <TouchableOpacity style={[s.primary, {marginBottom: 10}]} onPress={() => setComposer('post')}>
              <Icon name="pencil" size={20} color="#FFF" />
              <Text style={s.primaryText}>글쓰기</Text>
            </TouchableOpacity>
          )}
          {posts.length === 0 ? (
            <Text style={s.empty}>아직 글이 없습니다. 첫 후기를 남겨 보세요.</Text>
          ) : (
            posts.map(post => (
              <TouchableOpacity
                key={post.id}
                style={s.card}
                onPress={() => navigation.navigate('CrewPost', {crewId, postId: post.id, isStaff})}>
                <View style={s.row}>
                  {post.pinned && <Icon name="pin" size={16} color={GREEN} />}
                  {post.kind === 'notice' && (
                    <View style={[s.badge, {marginLeft: post.pinned ? 4 : 0, marginRight: 6}]}>
                      <Text style={s.badgeText}>공지</Text>
                    </View>
                  )}
                  <Text style={{flex: 1, fontWeight: '800', color: INK}} numberOfLines={1}>
                    {post.author?.nickname || '크루원'}
                  </Text>
                  <Text style={{color: MUTED, fontSize: 13}}>{formatAgo(post.created_at)}</Text>
                </View>
                <Text style={{marginTop: 8, fontSize: 15, lineHeight: 22, color: INK}} numberOfLines={4}>
                  {post.body}
                </Text>
                {post.activity && (
                  <Text style={[s.cardMeta, {color: GREEN, fontWeight: '700'}]}>
                    함께 기록 · {formatKm(post.activity.distance_m)}
                  </Text>
                )}
                <View style={[s.row, {marginTop: 10, gap: 16}]}>
                  <TouchableOpacity style={s.row} onPress={() => toggleReaction(post.id, true).then(load)}>
                    <Icon name="thumb-up-outline" size={18} color={MUTED} />
                    <Text style={{marginLeft: 4, color: MUTED}}>{post.reaction_count ?? 0}</Text>
                  </TouchableOpacity>
                  <View style={s.row}>
                    <Icon name="comment-outline" size={18} color={MUTED} />
                    <Text style={{marginLeft: 4, color: MUTED}}>{post.comment_count ?? 0}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
      )}

      {tab === 'members' && (
        <View style={{marginTop: 12}}>
          {isStaff && pendingMembers.length > 0 && (
            <>
              <Text style={s.section}>가입 신청 {pendingMembers.length}명</Text>
              {pendingMembers.map(m => (
                <View key={m.user_id} style={[s.card, s.row]}>
                  <Text style={[s.cardTitle, {flex: 1}]}>{m.profiles?.nickname || '신청자'}</Text>
                  <TouchableOpacity
                    style={[s.secondary, {marginTop: 0, paddingVertical: 8}]}
                    onPress={() => removeMember(crewId, m.user_id).then(load)}>
                    <Text style={[s.secondaryText, {marginLeft: 0}]}>거절</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.primary, {marginTop: 0, marginLeft: 8, paddingVertical: 8}]}
                    onPress={() => approveMember(crewId, m.user_id).then(load)}>
                    <Text style={[s.primaryText, {marginLeft: 0}]}>승인</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </>
          )}
          <Text style={s.section}>멤버 {activeMembers.length}명</Text>
          {activeMembers.map(m => (
            <View key={m.user_id} style={[s.card, s.row]}>
              <Icon name="account-circle" size={32} color="#90A4AE" />
              <Text style={[s.cardTitle, {flex: 1, marginLeft: 10}]}>
                {m.profiles?.nickname || '크루원'}
                {m.user_id === myId ? ' (나)' : ''}
              </Text>
              {m.role !== 'member' && (
                <View style={s.badge}>
                  <Text style={s.badgeText}>{m.role === 'leader' ? '리더' : '운영진'}</Text>
                </View>
              )}
            </View>
          ))}
          {crew.role !== 'leader' && (
            <TouchableOpacity style={[s.secondary, {marginTop: 18}]} onPress={confirmLeave}>
              <Text style={[s.secondaryText, {marginLeft: 0}]}>크루 나가기</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </ScrollView>
  );
};

const Stat = ({label, value}: {label: string; value: string}) => (
  <View style={{alignItems: 'center'}}>
    <Text style={{fontSize: 18, fontWeight: '800', color: GREEN}}>{value}</Text>
    <Text style={{fontSize: 13, color: MUTED, marginTop: 2}}>{label}</Text>
  </View>
);

type EventInput = Omit<CrewEvent, 'id' | 'crew_id' | 'canceled'>;

const EventComposer = ({onCancel, onSave}: {onCancel: () => void; onSave: (input: EventInput) => Promise<void>}) => {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('07:00');
  const [place, setPlace] = useState('');
  const [capacity, setCapacity] = useState('');
  const [fee, setFee] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    const startsAt = parseEventStart(date, time);
    if (!title.trim()) {
      setError('일정 이름을 적어 주세요.');
      return;
    }
    if (!startsAt) {
      setError('날짜는 2026-12-20, 시간은 07:30 처럼 적어 주세요.');
      return;
    }
    const cap = capacity.trim() ? Number(capacity) : null;
    if (cap !== null && (!Number.isInteger(cap) || cap < 1 || cap > 300)) {
      setError('정원은 1~300 사이 숫자로 적어 주세요.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSave({
        title: title.trim(),
        starts_at: startsAt,
        ends_at: null,
        meet_place: place.trim() || null,
        meet_lat: null,
        meet_lng: null,
        course: null,
        difficulty: null,
        capacity: cap,
        fee_note: fee.trim() || null,
      });
    } catch (e: any) {
      setError(e?.message || '일정을 만들지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>새 일정</Text>
      <Text style={s.label}>이름</Text>
      <TextInput style={s.input} value={title} onChangeText={setTitle} placeholder="예: 토요 새벽 청계산" maxLength={60} />
      <View style={[s.row, {gap: 8}]}>
        <View style={{flex: 3}}>
          <Text style={s.label}>날짜</Text>
          <TextInput style={s.input} value={date} onChangeText={setDate} placeholder="2026-12-20" />
        </View>
        <View style={{flex: 2}}>
          <Text style={s.label}>시간</Text>
          <TextInput style={s.input} value={time} onChangeText={setTime} placeholder="07:30" />
        </View>
      </View>
      <Text style={s.label}>모이는 곳 (선택)</Text>
      <TextInput style={s.input} value={place} onChangeText={setPlace} placeholder="예: 청계산입구역 2번 출구" />
      <View style={[s.row, {gap: 8}]}>
        <View style={{flex: 1}}>
          <Text style={s.label}>정원 (선택)</Text>
          <TextInput style={s.input} value={capacity} onChangeText={setCapacity} keyboardType="number-pad" placeholder="20" />
        </View>
        <View style={{flex: 2}}>
          <Text style={s.label}>회비 안내 (선택)</Text>
          <TextInput style={s.input} value={fee} onChangeText={setFee} placeholder="예: 5,000원 현장 납부" />
        </View>
      </View>
      {!!error && <Text style={s.error}>{error}</Text>}
      <View style={[s.row, {gap: 8}]}>
        <TouchableOpacity style={[s.secondary, {flex: 1}]} onPress={onCancel}>
          <Text style={[s.secondaryText, {marginLeft: 0}]}>취소</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.primary, {flex: 2}, busy && s.disabled]} disabled={busy} onPress={save}>
          <Text style={[s.primaryText, {marginLeft: 0}]}>일정 올리기</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const PostComposer = ({
  canNotice,
  onCancel,
  onSave,
}: {
  canNotice: boolean;
  onCancel: () => void;
  onSave: (kind: 'notice' | 'review', body: string) => Promise<void>;
}) => {
  const [kind, setKind] = useState<'notice' | 'review'>('review');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (!body.trim()) {
      setError('내용을 적어 주세요.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSave(kind, body);
    } catch (e: any) {
      setError(e?.message || '글을 올리지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[s.card, {marginTop: 10}]}>
      {canNotice && (
        <CrewChips
          options={[
            {value: 'review', label: '후기'},
            {value: 'notice', label: '공지'},
          ]}
          value={kind}
          onChange={setKind}
        />
      )}
      <TextInput
        style={[s.input, {minHeight: 110, textAlignVertical: 'top', marginTop: canNotice ? 10 : 0}]}
        value={body}
        onChangeText={setBody}
        placeholder="크루원에게만 보이는 글입니다."
        multiline
        maxLength={2000}
      />
      {!!error && <Text style={s.error}>{error}</Text>}
      <View style={[s.row, {gap: 8}]}>
        <TouchableOpacity style={[s.secondary, {flex: 1}]} onPress={onCancel}>
          <Text style={[s.secondaryText, {marginLeft: 0}]}>취소</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.primary, {flex: 2}, busy && s.disabled]} disabled={busy} onPress={save}>
          <Text style={[s.primaryText, {marginLeft: 0}]}>올리기</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default CrewHomeScreen;
