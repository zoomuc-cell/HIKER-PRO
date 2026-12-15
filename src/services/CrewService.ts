// 클럽 서버 통신 (Supabase)
// - 로그인: 카카오 / Apple. 브라우저로 로그인한 뒤 hikerpro://auth-callback?code=... 로 돌아오면 세션으로 바꾼다 (PKCE).
// - 여러 행을 함께 바꾸는 일은 서버 함수(RPC)로만 한다. supabase/migrations 의 함수 이름과 같다.
// - 서버가 거절한 이유는 한국어 문구로 바꿔 보여 준다 (crewErrorMessage).
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {AppState, Linking} from 'react-native';
import {createClient, SupabaseClient, Session} from '@supabase/supabase-js';
import {AUTH_REDIRECT_URL, CREW_SERVER} from '../config/crewServer';
import type {CrewActivityUpload} from '../utils/crewRecord';
import {crewErrorMessage} from '../utils/crewErrors';

export type CrewKind = 'hiking' | 'running' | 'cycling' | 'walking' | 'building' | 'mixed';
export type JoinPolicy = 'invite' | 'approval' | 'open';
export type CrewRole = 'leader' | 'staff' | 'member';
export type RsvpAnswer = 'going' | 'not_going' | 'maybe' | 'waitlist';

export type Crew = {
  id: string;
  name: string;
  kind: CrewKind;
  region: string | null;
  intro: string | null;
  photo_path: string | null;
  join_policy: JoinPolicy;
  is_public: boolean;
  open_chat_url: string | null;
  tier: 'free' | 'premium';
};

export type MyCrew = Crew & {role: CrewRole; status: 'pending' | 'active' | 'banned'};

export type CrewEvent = {
  id: string;
  crew_id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  meet_place: string | null;
  meet_lat: number | null;
  meet_lng: number | null;
  course: any;
  difficulty: 'easy' | 'normal' | 'hard' | null;
  capacity: number | null;
  fee_note: string | null;
  canceled: boolean;
  web_token?: string | null;
};

export type CrewPost = {
  id: string;
  crew_id: string;
  author_id: string;
  kind: 'notice' | 'review';
  body: string;
  photo_paths: string[];
  activity_id: string | null;
  pinned: boolean;
  created_at: string;
  author?: {nickname: string; avatar_path: string | null} | null;
  activity?: Pick<CrewActivityUpload, 'kind' | 'distance_m' | 'duration_s' | 'ascent_m'> | null;
  comment_count?: number;
  reaction_count?: number;
};

export type InvitePreview = {
  crew_id: string;
  name: string;
  kind: CrewKind;
  region: string | null;
  intro: string | null;
  photo_path: string | null;
  join_policy: JoinPolicy;
  member_count: number;
  invited_by: string | null;
};

export const CREW_KIND_LABEL: Record<CrewKind, string> = {
  hiking: '등산',
  running: '러닝',
  cycling: '자전거',
  walking: '걷기',
  building: '계단',
  mixed: '여러 활동',
};

export const isCrewServerConfigured = () => Boolean(CREW_SERVER.url && CREW_SERVER.publishableKey);

let client: SupabaseClient | null = null;

export const crewClient = (): SupabaseClient => {
  if (!isCrewServerConfigured()) {
    throw new Error('클럽 서버가 아직 연결되지 않았습니다.');
  }
  if (!client) {
    client = createClient(CREW_SERVER.url, CREW_SERVER.publishableKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    });
    // 앱이 앞에 있을 때만 토큰을 자동 갱신한다 (Supabase React Native 권장 방식)
    AppState.addEventListener('change', state => {
      if (state === 'active') {
        client?.auth.startAutoRefresh();
      } else {
        client?.auth.stopAutoRefresh();
      }
    });
  }
  return client;
};

// 서버 오류를 한국어 문구의 Error 로 바꾼다
const unwrap = <T>(result: {data: T; error: any}): T => {
  if (result.error) {
    throw new Error(crewErrorMessage(result.error));
  }
  return result.data;
};

// ---------------------------------------------------------------- 로그인

export type LoginProvider = 'kakao' | 'apple';

export const getSession = async (): Promise<Session | null> => {
  if (!isCrewServerConfigured()) {
    return null;
  }
  const {data} = await crewClient().auth.getSession();
  return data.session;
};

export const onAuthChange = (listener: (session: Session | null) => void) => {
  if (!isCrewServerConfigured()) {
    return () => {};
  }
  const {data} = crewClient().auth.onAuthStateChange((_event, session) => listener(session));
  return () => data.subscription.unsubscribe();
};

export const startLogin = async (provider: LoginProvider) => {
  const {data, error} = await crewClient().auth.signInWithOAuth({
    provider,
    options: {redirectTo: AUTH_REDIRECT_URL, skipBrowserRedirect: true},
  });
  if (error) {
    throw new Error(crewErrorMessage(error));
  }
  if (!data?.url) {
    throw new Error('로그인 화면을 열지 못했습니다.');
  }
  await Linking.openURL(data.url);
};

export const isAuthCallbackUrl = (url: unknown): url is string =>
  typeof url === 'string' && url.trim().toLowerCase().startsWith(AUTH_REDIRECT_URL);

// hikerpro://auth-callback?code=... 를 받아 세션으로 바꾼다. 처리했으면 true.
export const completeLoginFromUrl = async (url: string): Promise<boolean> => {
  if (!isAuthCallbackUrl(url)) {
    return false;
  }
  const query = url.split('?')[1] || '';
  const params = new Map(
    query.split('&').map(pair => {
      const [k, v = ''] = pair.split('=');
      return [k, decodeURIComponent(v)] as [string, string];
    }),
  );
  const errorText = params.get('error_description') || params.get('error');
  if (errorText) {
    throw new Error('로그인이 취소되었거나 실패했습니다.');
  }
  const code = params.get('code');
  if (!code) {
    return false;
  }
  const {error} = await crewClient().auth.exchangeCodeForSession(code);
  if (error) {
    throw new Error(crewErrorMessage(error));
  }
  return true;
};

export const logout = async () => {
  if (isCrewServerConfigured()) {
    await crewClient().auth.signOut();
  }
};

const myId = async () => {
  const session = await getSession();
  if (!session) {
    throw new Error('로그인이 필요합니다.');
  }
  return session.user.id;
};

// ---------------------------------------------------------------- 프로필

export const getMyProfile = async () => {
  const id = await myId();
  return unwrap(await crewClient().from('profiles').select('*').eq('id', id).maybeSingle()) as
    | {id: string; nickname: string; avatar_path: string | null; region: string | null}
    | null;
};

export const saveMyProfile = async (nickname: string, region?: string) => {
  const id = await myId();
  unwrap(
    await crewClient()
      .from('profiles')
      .upsert({id, nickname: nickname.trim(), region: region?.trim() || null}),
  );
};

// ---------------------------------------------------------------- 클럽

export const listMyCrews = async (): Promise<MyCrew[]> => {
  const id = await myId();
  const rows = unwrap(
    await crewClient()
      .from('crew_members')
      .select('role, status, crews(*)')
      .eq('user_id', id)
      .neq('status', 'banned')
      .order('joined_at', {ascending: true}),
  ) as any[];
  // 가입 신청 중인 클럽은 내용을 읽을 수 없어 crews 가 비어 온다
  return rows
    .filter(row => row.crews)
    .map(row => ({...(row.crews as Crew), role: row.role, status: row.status}));
};

export const listPendingRequests = async (): Promise<number> => {
  const id = await myId();
  const rows = unwrap(
    await crewClient().from('crew_members').select('crew_id').eq('user_id', id).eq('status', 'pending'),
  ) as any[];
  return rows.length;
};

export const createCrew = async (input: {
  name: string;
  kind: CrewKind;
  region?: string;
  intro?: string;
  joinPolicy: JoinPolicy;
  isPublic?: boolean;
  openChatUrl?: string;
}): Promise<Crew> =>
  unwrap(
    await crewClient().rpc('create_crew', {
      p_name: input.name.trim(),
      p_kind: input.kind,
      p_region: input.region?.trim() || null,
      p_intro: input.intro?.trim() || null,
      p_join_policy: input.joinPolicy,
      p_is_public: Boolean(input.isPublic),
      p_open_chat_url: input.openChatUrl?.trim() || null,
    }),
  ) as Crew;

export const updateCrew = async (crewId: string, patch: Partial<Omit<Crew, 'id' | 'tier'>>) => {
  unwrap(await crewClient().from('crews').update(patch).eq('id', crewId));
};

export const createInvite = async (crewId: string, days = 7, uses = 50): Promise<string> =>
  unwrap(await crewClient().rpc('create_invite', {p_crew: crewId, p_days: days, p_uses: uses})) as string;

export const previewInvite = async (code: string): Promise<InvitePreview | null> =>
  (unwrap(await crewClient().rpc('preview_invite', {p_code: code})) as InvitePreview | null) ?? null;

export const joinWithCode = async (code: string): Promise<'active' | 'pending'> =>
  unwrap(await crewClient().rpc('join_with_code', {p_code: code})) as 'active' | 'pending';

export const listMembers = async (crewId: string) =>
  unwrap(
    await crewClient()
      .from('crew_members')
      .select('user_id, role, status, joined_at, profiles(nickname, avatar_path)')
      .eq('crew_id', crewId)
      .neq('status', 'banned')
      .order('joined_at'),
  ) as any[];

export const approveMember = async (crewId: string, userId: string) => {
  unwrap(await crewClient().rpc('approve_member', {p_crew: crewId, p_user: userId}));
};

export const removeMember = async (crewId: string, userId: string, ban = false) => {
  unwrap(await crewClient().rpc('remove_member', {p_crew: crewId, p_user: userId, p_ban: ban}));
};

export const setMemberRole = async (crewId: string, userId: string, role: CrewRole) => {
  unwrap(await crewClient().rpc('set_member_role', {p_crew: crewId, p_user: userId, p_role: role}));
};

export const leaveCrew = async (crewId: string) => {
  const id = await myId();
  unwrap(await crewClient().from('crew_members').delete().eq('crew_id', crewId).eq('user_id', id));
};

export const crewMonthSummary = async (crewId: string) =>
  unwrap(await crewClient().rpc('crew_month_summary', {p_crew: crewId})) as {
    distance_m: number;
    events: number;
    members: number;
  } | null;

// ---------------------------------------------------------------- 일정·참석

export const listUpcomingEvents = async (crewIds: string[], fromIso = new Date(Date.now() - 6 * 3600e3).toISOString()) => {
  if (crewIds.length === 0) {
    return [] as CrewEvent[];
  }
  return unwrap(
    await crewClient()
      .from('crew_events')
      .select('*')
      .in('crew_id', crewIds)
      .eq('canceled', false)
      .gte('starts_at', fromIso)
      .order('starts_at')
      .limit(30),
  ) as CrewEvent[];
};

export const createEvent = async (crewId: string, input: Omit<CrewEvent, 'id' | 'crew_id' | 'canceled'>) => {
  const id = await myId();
  return unwrap(
    await crewClient().from('crew_events').insert({...input, crew_id: crewId, created_by: id}).select().single(),
  ) as CrewEvent;
};

export const cancelEvent = async (eventId: string) => {
  unwrap(await crewClient().from('crew_events').update({canceled: true}).eq('id', eventId));
};

export const listRsvps = async (eventId: string) =>
  unwrap(
    await crewClient()
      .from('event_rsvps')
      .select('user_id, answer, fee_paid, updated_at, profiles(nickname, avatar_path)')
      .eq('event_id', eventId)
      .order('updated_at'),
  ) as any[];

export const listGuestRsvps = async (eventId: string) =>
  unwrap(
    await crewClient()
      .from('event_guest_rsvps')
      .select('guest_key, name, answer, updated_at')
      .eq('event_id', eventId)
      .order('updated_at'),
  ) as {guest_key: string; name: string; answer: RsvpAnswer; updated_at: string}[];

export const removeGuestRsvp = async (eventId: string, guestKey: string) => {
  unwrap(await crewClient().from('event_guest_rsvps').delete().eq('event_id', eventId).eq('guest_key', guestKey));
};

export const createEventWebLink = async (eventId: string): Promise<string> =>
  unwrap(await crewClient().rpc('create_event_web_link', {p_event: eventId})) as string;

export const disableEventWebLink = async (eventId: string) => {
  unwrap(await crewClient().rpc('disable_event_web_link', {p_event: eventId}));
};

export const rsvp = async (eventId: string, answer: 'going' | 'not_going' | 'maybe'): Promise<RsvpAnswer> =>
  unwrap(await crewClient().rpc('rsvp', {p_event: eventId, p_answer: answer})) as RsvpAnswer;

export const setFeePaid = async (eventId: string, userId: string, paid: boolean) => {
  unwrap(await crewClient().from('event_rsvps').update({fee_paid: paid}).eq('event_id', eventId).eq('user_id', userId));
};

// ---------------------------------------------------------------- 함께 기록

export const uploadActivity = async (crewId: string, eventId: string | null, upload: CrewActivityUpload) => {
  const id = await myId();
  return unwrap(
    await crewClient()
      .from('crew_activities')
      .insert({...upload, crew_id: crewId, event_id: eventId, user_id: id})
      .select('id')
      .single(),
  ) as {id: string};
};

export const listEventActivities = async (eventId: string) =>
  unwrap(
    await crewClient()
      .from('crew_activities')
      .select('id, user_id, kind, distance_m, duration_s, ascent_m, started_at, profiles(nickname)')
      .eq('event_id', eventId),
  ) as any[];

// ---------------------------------------------------------------- 게시판

const POST_SELECT =
  'id, crew_id, author_id, kind, body, photo_paths, activity_id, pinned, created_at, ' +
  'author:profiles!posts_author_id_fkey(nickname, avatar_path), ' +
  'activity:crew_activities(kind, distance_m, duration_s, ascent_m), ' +
  'comments(count), reactions(count)';

export const listPosts = async (crewId: string, filter: 'all' | 'notice' | 'review' | 'photo' = 'all', before?: string) => {
  let query = crewClient().from('posts').select(POST_SELECT).eq('crew_id', crewId);
  if (filter === 'notice' || filter === 'review') {
    query = query.eq('kind', filter);
  }
  if (filter === 'photo') {
    query = query.neq('photo_paths', '{}');
  }
  if (before) {
    query = query.lt('created_at', before);
  }
  const rows = unwrap(
    await query.order('pinned', {ascending: false}).order('created_at', {ascending: false}).limit(20),
  ) as any[];
  return rows.map(row => ({
    ...row,
    comment_count: row.comments?.[0]?.count ?? 0,
    reaction_count: row.reactions?.[0]?.count ?? 0,
  })) as CrewPost[];
};

export const getPost = async (postId: string): Promise<CrewPost | null> => {
  const row = unwrap(await crewClient().from('posts').select(POST_SELECT).eq('id', postId).maybeSingle()) as any;
  return row
    ? ({...row, comment_count: row.comments?.[0]?.count ?? 0, reaction_count: row.reactions?.[0]?.count ?? 0} as CrewPost)
    : null;
};

export const getEvent = async (eventId: string): Promise<CrewEvent | null> =>
  (unwrap(await crewClient().from('crew_events').select('*').eq('id', eventId).maybeSingle()) as CrewEvent | null) ??
  null;

export const createPost = async (
  crewId: string,
  input: {kind: 'notice' | 'review'; body: string; photoPaths?: string[]; activityId?: string | null},
) => {
  const id = await myId();
  return unwrap(
    await crewClient()
      .from('posts')
      .insert({
        crew_id: crewId,
        author_id: id,
        kind: input.kind,
        body: input.body.trim(),
        photo_paths: input.photoPaths ?? [],
        activity_id: input.activityId ?? null,
      })
      .select('id')
      .single(),
  ) as {id: string};
};

export const setPinned = async (postId: string, pinned: boolean) => {
  unwrap(await crewClient().from('posts').update({pinned}).eq('id', postId));
};

export const deleteContent = async (type: 'post' | 'comment', id: string) => {
  unwrap(await crewClient().rpc('delete_content', {p_type: type, p_id: id}));
};

export const listComments = async (postId: string) =>
  unwrap(
    await crewClient()
      .from('comments')
      .select('id, author_id, body, created_at, author:profiles!comments_author_id_fkey(nickname, avatar_path)')
      .eq('post_id', postId)
      .order('created_at'),
  ) as any[];

export const addComment = async (postId: string, body: string) => {
  const id = await myId();
  unwrap(await crewClient().from('comments').insert({post_id: postId, author_id: id, body: body.trim()}));
};

export const toggleReaction = async (postId: string, on: boolean) => {
  const id = await myId();
  if (on) {
    unwrap(await crewClient().from('reactions').upsert({post_id: postId, user_id: id}));
  } else {
    unwrap(await crewClient().from('reactions').delete().eq('post_id', postId).eq('user_id', id));
  }
};

// 사진: crew-photos 버킷의 {crew_id}/{내 id}/{시각}.jpg 에 올린다. 읽기는 짧은 서명 URL 로.
export const uploadPhoto = async (crewId: string, localUri: string) => {
  const id = await myId();
  const path = `${crewId}/${id}/${Date.now()}.jpg`;
  const body = await (await fetch(localUri)).arrayBuffer();
  unwrap(await crewClient().storage.from('crew-photos').upload(path, body, {contentType: 'image/jpeg'}));
  return path;
};

export const photoUrls = async (paths: string[]) => {
  if (paths.length === 0) {
    return [] as string[];
  }
  const rows = unwrap(await crewClient().storage.from('crew-photos').createSignedUrls(paths, 3600)) as any[];
  return rows.map(row => row.signedUrl as string);
};

// ---------------------------------------------------------------- 신고·차단

export type ReportReason = 'abuse' | 'sexual' | 'spam' | 'other';

export const report = async (input: {
  crewId: string | null;
  targetType: 'post' | 'comment' | 'user' | 'crew';
  targetId: string;
  reason: ReportReason;
  detail?: string;
}) => {
  const id = await myId();
  unwrap(
    await crewClient().from('reports').insert({
      reporter_id: id,
      crew_id: input.crewId,
      target_type: input.targetType,
      target_id: input.targetId,
      reason: input.reason,
      detail: input.detail?.trim() || null,
    }),
  );
};

export const blockUser = async (userId: string) => {
  const id = await myId();
  unwrap(await crewClient().from('blocks').upsert({blocker_id: id, blocked_id: userId}));
};

export const unblockUser = async (userId: string) => {
  const id = await myId();
  unwrap(await crewClient().from('blocks').delete().eq('blocker_id', id).eq('blocked_id', userId));
};
