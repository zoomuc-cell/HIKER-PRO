import {describe, expect, it} from '@jest/globals';
import {FEATURE_GUIDE, PRO_FEATURES} from '../src/utils/featureGuide';

// 앱 기능 안내가 결제 안내 창의 Pro 목록과 같은지 확인한다.
// 어긋나면 심사자나 사용자가 결제해야 열리는 기능을 안내 화면에서 찾지 못한다.
describe('feature guide', () => {
  const items = FEATURE_GUIDE.flatMap(section => section.items);

  it('marks exactly the paywall Pro features as Pro', () => {
    const guidePro = items.filter(item => item.pro).map(item => item.title).sort();
    const paywallPro = PRO_FEATURES.map(feature => feature.guideTitle).sort();
    expect(guidePro).toEqual(paywallPro);
  });

  it('gives every item an English line and a path', () => {
    items.forEach(item => {
      expect(item.en.length).toBeGreaterThan(0);
      expect(item.where.length).toBeGreaterThan(0);
    });
  });
});
