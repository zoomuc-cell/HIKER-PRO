// 글 상세: 본문·댓글. 글쓴이와 운영진은 삭제, 운영진은 고정. 다른 사람 글·댓글은 신고·차단.
import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  CrewPost,
  ReportReason,
  addComment,
  blockUser,
  deleteContent,
  getPost,
  getSession,
  listComments,
  report,
  setPinned,
} from '../../services/CrewService';
import {formatAgo, formatDuration, formatKm} from '../../utils/crewFormat';
import {CrewActionSheet, SheetAction} from './CrewActionSheet';
import {useCrewBack} from './useCrewBack';
import {GREEN, INK, MUTED, crewStyles as s} from './crewStyles';

const REASONS: {value: ReportReason; label: string}[] = [
  {value: 'abuse', label: '욕설·괴롭힘'},
  {value: 'sexual', label: '음란·불쾌한 내용'},
  {value: 'spam', label: '광고·스팸'},
  {value: 'other', label: '기타'},
];

const CrewPostScreen = ({navigation, route}: any) => {
  const {crewId, postId, isStaff} = route?.params || {};
  const backParams = React.useMemo(() => ({crewId}), [crewId]);
  useCrewBack(navigation, 'CrewHome', backParams);
  const [post, setPost] = useState<CrewPost | null>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [myId, setMyId] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState<{title: string; message?: string; actions: SheetAction[]} | null>(null);

  const load = useCallback(async () => {
    if (!postId) {
      return;
    }
    setError('');
    try {
      const session = await getSession();
      setMyId(session?.user.id || '');
      const [p, cs] = await Promise.all([getPost(postId), listComments(postId)]);
      setPost(p);
      setComments(cs);
      if (!p) {
        setError('삭제되었거나 볼 수 없는 글입니다.');
      }
    } catch (e: any) {
      setError(e?.message || '글을 불러오지 못했습니다.');
    }
  }, [postId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const send = async () => {
    if (!text.trim()) {
      return;
    }
    setBusy(true);
    try {
      await addComment(postId, text);
      setText('');
      await load();
    } catch (e: any) {
      Alert.alert('댓글', e?.message || '댓글을 올리지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  // 신고 → 사유 선택. 신고하면 그 사람을 차단할지도 묻는다 (차단하면 서로의 글이 안 보인다).
  const openReport = (targetType: 'post' | 'comment', targetId: string, authorId: string) =>
    setSheet({
      title: '신고 사유',
      message: '운영자가 24시간 안에 확인합니다.',
      actions: REASONS.map(r => ({
        label: r.label,
        onPress: async () => {
          try {
            await report({crewId, targetType, targetId, reason: r.value});
            askBlock(authorId);
          } catch (e: any) {
            Alert.alert('신고', e?.message || '신고하지 못했습니다.');
          }
        },
      })),
    });

  const askBlock = (authorId: string) =>
    Alert.alert('신고했습니다', '이 사람을 차단할까요? 차단하면 그 사람의 글과 댓글이 보이지 않습니다.', [
      {text: '아니요', style: 'cancel'},
      {
        text: '차단',
        style: 'destructive',
        onPress: async () => {
          try {
            await blockUser(authorId);
            navigation.navigate('CrewHome', {crewId});
          } catch (e: any) {
            Alert.alert('차단', e?.message || '차단하지 못했습니다.');
          }
        },
      },
    ]);

  const remove = (type: 'post' | 'comment', id: string) =>
    Alert.alert('삭제', type === 'post' ? '이 글을 삭제할까요?' : '이 댓글을 삭제할까요?', [
      {text: '취소', style: 'cancel'},
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteContent(type, id);
            if (type === 'post') {
              navigation.navigate('CrewHome', {crewId});
            } else {
              await load();
            }
          } catch (e: any) {
            Alert.alert('삭제', e?.message || '삭제하지 못했습니다.');
          }
        },
      },
    ]);

  const postMenu = () => {
    if (!post) {
      return;
    }
    const mine = post.author_id === myId;
    const actions: SheetAction[] = [];
    if (isStaff) {
      actions.push({label: post.pinned ? '고정 해제' : '맨 위에 고정', onPress: () => setPinned(post.id, !post.pinned).then(load)});
    }
    if (mine || isStaff) {
      actions.push({label: '삭제', destructive: true, onPress: () => remove('post', post.id)});
    }
    if (!mine) {
      actions.push({label: '신고', onPress: () => openReport('post', post.id, post.author_id)});
    }
    setSheet({title: '글 메뉴', actions});
  };

  if (!post) {
    return (
      <View style={s.center}>
        {error ? <Text style={s.error}>{error}</Text> : <ActivityIndicator color={GREEN} size="large" />}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.card}>
          <View style={s.row}>
            {post.kind === 'notice' && (
              <View style={[s.badge, {marginLeft: 0, marginRight: 6}]}>
                <Text style={s.badgeText}>공지</Text>
              </View>
            )}
            <Text style={{flex: 1, fontWeight: '800', color: INK, fontSize: 16}}>{post.author?.nickname || '크루원'}</Text>
            <Text style={{color: MUTED, fontSize: 13}}>{formatAgo(post.created_at)}</Text>
            <TouchableOpacity accessibilityLabel="글 메뉴" onPress={postMenu} style={{paddingLeft: 10}}>
              <Icon name="dots-vertical" size={22} color={MUTED} />
            </TouchableOpacity>
          </View>
          <Text style={{marginTop: 10, fontSize: 16, lineHeight: 24, color: INK}}>{post.body}</Text>
          {post.activity && (
            <View style={[s.badge, {marginLeft: 0, marginTop: 12, alignSelf: 'flex-start'}]}>
              <Text style={s.badgeText}>
                함께 기록 · {formatKm(post.activity.distance_m)} · {formatDuration(post.activity.duration_s)}
              </Text>
            </View>
          )}
        </View>

        <Text style={s.section}>댓글 {comments.length}</Text>
        {comments.length === 0 && <Text style={s.empty}>첫 댓글을 남겨 보세요.</Text>}
        {comments.map(c => {
          const mine = c.author_id === myId;
          return (
            <View key={c.id} style={s.card}>
              <View style={s.row}>
                <Text style={{flex: 1, fontWeight: '800', color: INK}}>{c.author?.nickname || '크루원'}</Text>
                <Text style={{color: MUTED, fontSize: 13}}>{formatAgo(c.created_at)}</Text>
                {mine || isStaff ? (
                  <TouchableOpacity accessibilityLabel="댓글 삭제" onPress={() => remove('comment', c.id)} style={{paddingLeft: 10}}>
                    <Icon name="trash-can-outline" size={18} color={MUTED} />
                  </TouchableOpacity>
                ) : null}
                {!mine && (
                  <TouchableOpacity
                    accessibilityLabel="댓글 신고"
                    onPress={() => openReport('comment', c.id, c.author_id)}
                    style={{paddingLeft: 10}}>
                    <Icon name="alert-octagon-outline" size={18} color={MUTED} />
                  </TouchableOpacity>
                )}
              </View>
              <Text style={{marginTop: 6, fontSize: 15, lineHeight: 22, color: INK}}>{c.body}</Text>
            </View>
          );
        })}

        <View style={[s.row, {marginTop: 8}]}>
          <TextInput
            style={[s.input, {flex: 1}]}
            value={text}
            onChangeText={setText}
            placeholder="댓글 달기"
            maxLength={500}
            multiline
          />
          <TouchableOpacity
            style={[s.primary, {marginTop: 0, marginLeft: 8}, (busy || !text.trim()) && s.disabled]}
            disabled={busy || !text.trim()}
            onPress={send}>
            <Text style={[s.primaryText, {marginLeft: 0}]}>등록</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      <CrewActionSheet
        visible={!!sheet}
        title={sheet?.title}
        message={sheet?.message}
        actions={sheet?.actions || []}
        onClose={() => setSheet(null)}
      />
    </KeyboardAvoidingView>
  );
};

export default CrewPostScreen;
