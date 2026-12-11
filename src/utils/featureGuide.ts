// 결제 안내 창(ProUpgradeModal)에 보이는 Pro 기능. guideTitle 은 아래 기능 안내의 같은 항목 제목.
export const PRO_FEATURES = [
  {icon: 'chart-bar', title: '상세 통계', guideTitle: '상세 통계', desc: '월별·연도별 거리·고도·시간, 개인 최고 기록'},
  {icon: 'map-marker-path', title: 'GPX 경로 내보내기', guideTitle: 'GPX 내보내기', desc: '다른 등산 앱·지도에서 경로 열기'},
  {icon: 'cloud-upload-outline', title: '기록 백업·복원', guideTitle: '기록 백업·복원', desc: '기기를 바꿔도 활동 기록 유지'},
];

// 앱의 모든 기능과 들어가는 길을 한 화면에 보여 준다.
// 처음 쓰는 사용자와 App Store 심사자가 숨은 기능 없이 모든 기능을 찾을 수 있게 하려는 목적이다.
// 기능을 추가하거나 위치를 옮기면 이 목록도 함께 고친다 (__tests__/featureGuide.test.ts 가 결제 안내 창의 Pro 목록과 맞는지 확인).

export type GuideItem = {
  title: string;
  en: string;
  where: string;
  pro?: boolean;
};

export type GuideSection = {
  icon: string;
  tab: string;
  items: GuideItem[];
};

export const FEATURE_GUIDE: GuideSection[] = [
  {
    icon: 'home',
    tab: '홈 탭 (Home)',
    items: [
      {title: '현위치', en: 'Current location on the map', where: '홈 > 현위치'},
      {title: '사진 찍기', en: 'Take a hiking photo', where: '홈 > 사진'},
      {title: '등산경로', en: 'Open the activity recorder', where: '홈 > 등산경로'},
      {title: 'SNS 공유', en: 'Share photos, a route or a plan', where: '홈 > SNS 공유'},
      {title: '등산계획', en: 'Make a hiking plan and share it as a link', where: '홈 > 등산계획'},
      {title: '내 사진첩', en: 'Photo album (view, share, categories)', where: '홈 > 내 사진첩'},
      {title: 'SOS 긴급 구조', en: 'Emergency call/SMS with your location', where: '홈 > SOS 긴급 구조'},
    ],
  },
  {
    icon: 'map-marker',
    tab: '지도 탭 (Map)',
    items: [{title: '지도와 내 위치', en: 'Map with your position', where: '지도'}],
  },
  {
    icon: 'walk',
    tab: '활동 기록 탭 (Activity)',
    items: [
      {title: '활동 기록 시작·종료', en: 'Record hiking, walking, running, cycling, stairs', where: '활동 기록 > 종목 선택 > 시작'},
      {title: '활동 인사이트', en: 'Weekly trend, streak, weekly goal, PR alerts', where: '활동 기록 > 활동 인사이트'},
      {title: '경로·구간·고도', en: 'Route map, 1 km splits, elevation graph', where: '활동 기록 > 저장한 기록 > 경로·구간·고도'},
      {title: 'GPX 내보내기', en: 'Export a route as GPX', where: '활동 기록 > 저장한 기록 > 경로·구간·고도 > GPX', pro: true},
    ],
  },
  {
    icon: 'account',
    tab: '프로필 탭 (Profile)',
    items: [
      {title: '상세 통계', en: 'Monthly/yearly stats and personal bests', where: '프로필 > 상세 통계', pro: true},
      {title: '기록 백업·복원', en: 'Back up and restore records as a file', where: '프로필 > 기록 백업·복원', pro: true},
      {title: '멤버십 (Pro 구독·관광객 이용권)', en: 'Subscriptions, 5-day pass, restore purchases', where: '프로필 > 멤버십 > Pro 알아보기'},
      {title: '비상 연락처', en: 'Emergency contacts for SOS', where: '프로필 > 비상 연락처'},
      {title: '프로필 수정', en: 'Edit name and email', where: '프로필 > 프로필 수정'},
    ],
  },
];
