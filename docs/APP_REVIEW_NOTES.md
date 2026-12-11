# App Store 심사 메모와 Resolution Center 답변 (1.4.0, Guideline 5.6 대응)

App Store Connect에 붙여 넣는 글은 아래 두 개다. 영어 그대로 붙여 넣는다.
기능을 추가하거나 위치를 옮기면 `src/utils/featureGuide.ts`(앱 안 '앱 기능 안내')와 이 문서를 함께 고친다.

## 1. App Review Information > Notes (4,000자 이내)

```
HIKER PRO is a GPS activity tracker for hikers. The interface is in Korean. No login or account is needed.

There are no hidden features. The app has no server, no remote configuration, no feature flags and no downloaded code; the JavaScript bundle is inside the binary. Nothing changes by date, region, language, device or account. There are no secret gestures, codes or debug screens.

A full list of features, in Korean and English, is in the app: Profile tab (프로필) > first row "앱 기능 안내 (Feature guide)".

Bottom tabs: 홈 Home / 지도 Map / 활동 기록 Activity / 프로필 Profile.

FREE FEATURES
- Home > 현위치: shows your position on the Map tab.
- Home > 사진: take a hiking photo. Home > 내 사진첩: photo album (view, share, categories).
- Home > 등산경로: opens the activity recorder.
- Home > SNS 공유: share a photo, a recorded route or a hiking plan.
- Home > 등산계획: create a hiking plan and share it as a link (hikerpro://plan/import...). Opening such a link shows the plan and asks before saving it.
- Home > SOS 긴급 구조: emergency call or SMS with your current location. Emergency contacts are set in Profile > 비상 연락처.
- Activity tab: choose 등산 (hiking), 빌딩 오르기 (stairs), 걷기 (walking), 러닝 (running) or 자전거 (cycling), tap "... 시작" to start and "활동 종료" to stop. Background location is used only while a recording is running. If the recording is shorter than 1 minute or 50 m, the app asks "기록이 아주 짧아요"; tap "저장" to keep it.
- Activity tab > 활동 인사이트: weekly trend, streak, weekly goal, personal-record alerts. It fills in after the first saved activity.
- Activity tab > a saved record > "경로·구간·고도": route map, 1 km splits, elevation graph.
- Profile > 프로필 수정, 비상 연락처, 사진첩, 등산 히스토리, 개인정보 보호, 도움말.

PRO FEATURES (in-app purchase)
- Profile > 상세 통계 (detailed monthly/yearly stats)
- Profile > 기록 백업·복원 (backup and restore as a file)
- Activity tab > a saved record > 경로·구간·고도 > GPX (GPX export)
Tapping any of them without Pro opens the purchase sheet. It can also be opened at Profile > 멤버십 > "Pro 알아보기".

In-app purchases (please use a Sandbox account):
- hikerpro_pro_monthly: auto-renewable subscription, 1 month
- hikerpro_pro_yearly: auto-renewable subscription, 1 year
- hikerpro_tourist_pass_5d: non-renewing subscription, 5 days (관광객 이용권)
"구매 복원" restores purchases. Pro cannot be unlocked any other way.

A screen recording of every feature: <링크를 넣으세요>
```

## 2. Resolution Center 답변

`[ ]` 문단은 예전에 관리자 화면이 들어 있던 빌드를 TestFlight나 심사에 올린 적이 있을 때만 남긴다.

```
Hello,

Thank you for the review. We want to be fully transparent about how HIKER PRO works.

HIKER PRO has no hidden features. It has no server, no remote configuration, no feature flags and no downloaded code; the JavaScript bundle ships inside the binary. Nothing in the app changes by date, region, language, device or account, and there are no secret gestures, codes or debug screens. Every feature is reachable from the four bottom tabs.

In the new build we made this easier to check:
- Profile tab > first row "앱 기능 안내 (Feature guide)" now lists every feature in Korean and English, where to find it, and whether it is free or Pro.
- We removed unused prototype source files (a restaurant/coupon sample) that were never reachable in the app.

[An earlier internal build contained a developer test screen, opened by long-pressing the profile photo on registered devices, that could turn on Pro without a purchase. We removed it completely on November 5, 2026. It is not in version 1.4.0, and Pro can now only be unlocked through App Store in-app purchases.]

The App Review notes describe how to reach each feature, and we attached a screen recording that walks through all of them. Pro features (detailed stats, backup/restore, GPX export) are unlocked with the in-app purchases at Profile > 멤버십 > "Pro 알아보기"; please use a Sandbox account.

If any screen still looks hidden to you, please tell us which one and we will change it right away.

Best regards,
AURA Technologies
```
