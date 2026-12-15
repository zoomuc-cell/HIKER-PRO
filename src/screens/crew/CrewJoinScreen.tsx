// 초대 코드로 가입: 링크(hikerpro://crew/join?code=)로 들어오거나 코드를 직접 입력한다.
// 클럽 소개를 먼저 보여 주고, 사용자가 '가입하기'를 눌러야 가입한다.
import React, {useCallback, useEffect, useState} from 'react';
import {ActivityIndicator, Alert, ScrollView, Text, TextInput, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  CREW_KIND_LABEL,
  InvitePreview,
  getMyProfile,
  getSession,
  isCrewServerConfigured,
  joinWithCode,
  previewInvite,
} from '../../services/CrewService';
import {normalizeInviteCode} from '../../utils/crewLinks';
import {useCrewBack} from './useCrewBack';
import {GREEN, crewStyles as s} from './crewStyles';

const CrewJoinScreen = ({navigation, route}: any) => {
  const linkCode: string | undefined = route?.params?.code;
  const requestId = route?.params?.requestId;
  useCrewBack(navigation, 'Crew');
  const [code, setCode] = useState(linkCode || '');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [needLogin, setNeedLogin] = useState(false);

  const lookUp = useCallback(async (raw: string) => {
    setError('');
    setPreview(null);
    const normalized = normalizeInviteCode(raw);
    if (!normalized) {
      setError('초대 코드는 영문·숫자 6자리입니다.');
      return;
    }
    if (!isCrewServerConfigured()) {
      setError('클럽 서버가 아직 준비 중입니다.');
      return;
    }
    if (!(await getSession()) || !(await getMyProfile())) {
      setNeedLogin(true);
      return;
    }
    setNeedLogin(false);
    setLoading(true);
    try {
      const found = await previewInvite(normalized);
      if (!found) {
        setError('만료되었거나 없는 초대 코드입니다.');
      }
      setPreview(found);
    } catch (e: any) {
      setError(e?.message || '초대 정보를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  // 링크로 들어오면 코드를 채우고 바로 조회한다 (같은 링크를 다시 눌러도 requestId 로 다시 조회)
  useEffect(() => {
    if (linkCode) {
      setCode(linkCode);
      lookUp(linkCode);
    }
  }, [linkCode, requestId, lookUp]);

  const join = async () => {
    const normalized = normalizeInviteCode(code);
    if (!normalized || !preview) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      const status = await joinWithCode(normalized);
      if (status === 'active') {
        navigation.navigate('CrewHome', {crewId: preview.crew_id});
      } else {
        Alert.alert('가입 신청을 보냈어요', '클럽장이 승인하면 클럽 탭에 나타납니다.');
        setPreview(null);
        setCode('');
        navigation.navigate('Crew');
      }
    } catch (e: any) {
      setError(e?.message || '가입하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <Text style={[s.label, {marginTop: 0}]}>초대 코드</Text>
      <View style={s.row}>
        <TextInput
          style={[s.input, {flex: 1, letterSpacing: 4, fontWeight: '800'}]}
          value={code}
          onChangeText={setCode}
          placeholder="ABC234"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={8}
          returnKeyType="search"
          onSubmitEditing={() => lookUp(code)}
        />
        <TouchableOpacity style={[s.secondary, {marginTop: 0, marginLeft: 8}]} onPress={() => lookUp(code)}>
          <Text style={[s.secondaryText, {marginLeft: 0}]}>확인</Text>
        </TouchableOpacity>
      </View>

      {loading && <ActivityIndicator style={{marginTop: 20}} color={GREEN} />}
      {!!error && <Text style={s.error}>{error}</Text>}

      {needLogin && (
        <View style={[s.card, {marginTop: 18}]}>
          <Text style={s.cardTitle}>로그인이 필요해요</Text>
          <Text style={s.cardMeta}>클럽 탭에서 로그인하고 닉네임을 정한 뒤 다시 확인을 눌러 주세요.</Text>
          <TouchableOpacity style={s.primary} onPress={() => navigation.navigate('Crew')}>
            <Text style={s.primaryText}>클럽 탭으로</Text>
          </TouchableOpacity>
        </View>
      )}

      {preview && (
        <View style={[s.card, {marginTop: 18}]}>
          <View style={s.row}>
            <Icon name="account-group" size={40} color={GREEN} />
            <View style={{flex: 1, marginLeft: 12}}>
              <Text style={s.cardTitle}>{preview.name}</Text>
              <Text style={s.cardMeta}>
                {CREW_KIND_LABEL[preview.kind]}
                {preview.region ? ` · ${preview.region}` : ''} · {preview.member_count}명
              </Text>
            </View>
          </View>
          {!!preview.intro && <Text style={{marginTop: 12, fontSize: 15, lineHeight: 22}}>{preview.intro}</Text>}
          {!!preview.invited_by && <Text style={s.hint}>{preview.invited_by} 님이 초대했어요.</Text>}
          <TouchableOpacity style={[s.primary, busy && s.disabled]} disabled={busy} onPress={join}>
            <Text style={s.primaryText}>
              {preview.join_policy === 'approval' ? '가입 신청하기' : '가입하기'}
            </Text>
          </TouchableOpacity>
          {preview.join_policy === 'approval' && (
            <Text style={s.hint}>클럽장이 승인하면 클럽 탭에 나타납니다.</Text>
          )}
        </View>
      )}
    </ScrollView>
  );
};

export default CrewJoinScreen;
