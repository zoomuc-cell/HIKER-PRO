// 클럽 만들기: 이름·종류·지역·소개·가입 방식·오픈채팅 링크
import React, {useState} from 'react';
import {Alert, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, TouchableOpacity} from 'react-native';
import {CREW_KIND_LABEL, CrewKind, JoinPolicy, createCrew} from '../../services/CrewService';
import {isOpenChatUrl} from '../../utils/crewFormat';
import {CrewChips} from './CrewChips';
import {useCrewBack} from './useCrewBack';
import {crewStyles as s} from './crewStyles';

// 출시 때 여는 클럽 종류 (2026-12-15 결정: 등산·걷기·자전거). 서버는 5종을 모두 받으므로 여기만 늘리면 된다.
export const LAUNCH_CREW_KINDS: CrewKind[] = ['hiking', 'walking', 'cycling'];
const KINDS = LAUNCH_CREW_KINDS.map(value => ({value, label: CREW_KIND_LABEL[value]}));
const POLICIES: {value: JoinPolicy; label: string}[] = [
  {value: 'approval', label: '클럽장 승인 후 가입'},
  {value: 'invite', label: '초대 링크로 바로 가입'},
];

const CrewCreateScreen = ({navigation}: any) => {
  useCrewBack(navigation, 'Crew');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CrewKind>('hiking');
  const [region, setRegion] = useState('');
  const [intro, setIntro] = useState('');
  const [policy, setPolicy] = useState<JoinPolicy>('approval');
  const [openChat, setOpenChat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (name.trim().length < 2 || name.trim().length > 30) {
      setError('클럽 이름은 2~30자로 적어 주세요.');
      return;
    }
    if (openChat.trim() && !isOpenChatUrl(openChat)) {
      setError('오픈채팅 링크는 https://open.kakao.com/o/... 형식만 넣을 수 있어요.');
      return;
    }
    setBusy(true);
    try {
      const crew = await createCrew({name, kind, region, intro, joinPolicy: policy, openChatUrl: openChat});
      Alert.alert('클럽을 만들었어요', '클럽 홈에서 초대 링크를 보내 회원을 모아 보세요.');
      reset();
      navigation.navigate('CrewHome', {crewId: crew.id});
    } catch (e: any) {
      setError(e?.message || '클럽을 만들지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setName('');
    setRegion('');
    setIntro('');
    setOpenChat('');
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <Text style={[s.label, {marginTop: 0}]}>클럽 이름</Text>
        <TextInput style={s.input} value={name} onChangeText={setName} placeholder="예: 청계산 새벽산행" maxLength={30} />

        <Text style={s.label}>주 활동</Text>
        <CrewChips options={KINDS} value={kind} onChange={setKind} />

        <Text style={s.label}>활동 지역 (선택)</Text>
        <TextInput style={s.input} value={region} onChangeText={setRegion} placeholder="예: 서울 서초구" maxLength={30} />

        <Text style={s.label}>소개 (선택)</Text>
        <TextInput
          style={[s.input, {minHeight: 90, textAlignVertical: 'top'}]}
          value={intro}
          onChangeText={setIntro}
          placeholder="모임 요일, 속도, 분위기를 적어 주세요."
          multiline
          maxLength={300}
        />

        <Text style={s.label}>가입 방식</Text>
        <CrewChips options={POLICIES} value={policy} onChange={setPolicy} />
        <Text style={s.hint}>클럽은 검색에 나오지 않고, 초대 링크·QR·코드를 받은 사람만 찾아올 수 있어요.</Text>

        <Text style={s.label}>카카오톡 오픈채팅 링크 (선택)</Text>
        <TextInput
          style={s.input}
          value={openChat}
          onChangeText={setOpenChat}
          placeholder="https://open.kakao.com/o/..."
          autoCapitalize="none"
          keyboardType="url"
        />
        <Text style={s.hint}>실시간 대화는 쓰시던 오픈채팅으로 이어집니다.</Text>

        {!!error && <Text style={s.error}>{error}</Text>}
        <TouchableOpacity style={[s.primary, busy && s.disabled]} disabled={busy} onPress={submit}>
          <Text style={s.primaryText}>{busy ? '만드는 중…' : '클럽 만들기'}</Text>
        </TouchableOpacity>
        <Text style={s.hint}>무료 클럽은 15명까지, 클럽 프리미엄(월 9,900원)은 300명까지 함께할 수 있어요.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default CrewCreateScreen;
