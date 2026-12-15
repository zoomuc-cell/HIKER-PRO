// 클럽 서버(Supabase)가 돌려준 오류를 사용자에게 보여 줄 한국어 문구로 바꾼다.
// 서버 함수의 raise exception 문구(supabase/migrations)와 짝을 맞춘다.
const MESSAGES: [RegExp, string][] = [
  [/login required|JWT|not authenticated/i, '로그인이 필요합니다.'],
  [/invite code is invalid or expired/i, '초대 코드가 맞지 않거나 기간이 지났어요. 클럽장에게 새 코드를 받아 주세요.'],
  [/you cannot join this crew/i, '이 클럽에는 가입할 수 없어요.'],
  [/crew is full/i, '클럽 정원이 찼어요.'],
  [/crew is not open/i, '이 클럽은 초대로만 가입할 수 있어요.'],
  [/at most 5 crews/i, '클럽장은 클럽을 5개까지 만들 수 있어요.'],
  [/only crew staff|only the leader/i, '클럽장이나 운영진만 할 수 있어요.'],
  [/the leader cannot be removed/i, '클럽장은 내보낼 수 없어요. 먼저 클럽장을 넘겨 주세요.'],
  [/staff limit reached/i, '운영진 수가 한도에 찼어요.'],
  [/not an active member|not a member/i, '클럽 회원이 아니에요.'],
  [/event is canceled/i, '취소된 일정이에요.'],
  [/not allowed to delete/i, '지울 수 있는 권한이 없어요.'],
  [/tier can only be changed/i, '클럽 등급은 결제로만 바뀝니다.'],
  [/row-level security|permission denied|violates row-level/i, '이 클럽에서 할 수 없는 일이에요.'],
  [/char_length|check constraint/i, '입력한 내용의 길이나 형식을 확인해 주세요.'],
  [/reports_one_per_reporter/i, '이미 신고했어요. 운영자가 확인 중입니다.'],
  [/duplicate key/i, '이미 있는 항목이에요.'],
  [/Network request failed|Failed to fetch|fetch failed/i, '인터넷 연결을 확인해 주세요.'],
];

export const crewErrorMessage = (error: unknown): string => {
  const text =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object'
      ? [(error as any).message, (error as any).details, (error as any).hint].filter(Boolean).join(' ')
      : '';
  for (const [re, message] of MESSAGES) {
    if (re.test(text)) {
      return message;
    }
  }
  return '잠시 후 다시 시도해 주세요.';
};
