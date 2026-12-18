import { FEATURE } from '@/constants/permissions'

// 메뉴 묶음 — 업무 순서 (DESIGN.md §4.5)
export const MENU_GROUPS = [
  { key: 'sourcing', label: '소싱' },
  { key: 'sales', label: '판매' },
  { key: 'cn', label: '중국 물류' }, // 중국 전용 흐름 — 타오바오 구매 · 집운 · 알리페이 · 수입신고 (2026-12-13 국가 중립화, 통일 대신 분리)
  { key: 'dashboard', label: '대시보드' }, // 매출 현황 · 자사몰 분석 (2026-11-15 사용자: 판매에서 빼서 설정 위로)
  { key: 'settings', label: '설정' },
]

// 왼쪽 메뉴 · 아래 탭 · 더보기를 모두 이 목록 하나로 그린다
//   tab: 모바일 아래 탭에 바로 보임 (나머지는 '더보기'). tab 숫자 = 탭 순서 — 홈 · 주문 · 디자인 · 제품 · 더보기 (2026-10-30, 플레이북 '모바일' §3.3)
//   soon: 아직 없는 기능 — 메뉴에 '준비 중'으로만 보이고 누를 수 없음
//   dev: 개발자 모드(내 계정 모달에서 켬)일 때만 보임 — 메뉴 글씨는 보라색 (--color-dev)
export const MENU = [
  {
    key: 'product',
    group: 'sourcing',
    label: '제품조사',
    tabLabel: '제품',
    icon: 'package',
    tone: 'primary',
    path: '/research/products',
    feature: FEATURE.RESEARCH,
    tab: 3,
  },
  {
    key: 'price',
    group: 'sourcing',
    label: '가격조사',
    icon: 'yuan',
    tone: 'success',
    path: '/research/prices',
    feature: FEATURE.RESEARCH,
  },
  // 매출 현황 — 기간별 매출·정산·이익·마진율·건수 (2026-11-10)
  {
    key: 'pricing',
    group: 'sales',
    label: '가격 책정',
    icon: 'tag',
    tone: 'warning',
    path: '/pricing',
    feature: FEATURE.RESEARCH,
  },
  // 최저가 경쟁 — 쿠팡·네이버 최저가 판매자와 우리 가격 (2026-11-07). 매일 새벽 3시 에이전트 점검이 채운다
  {
    key: 'competition',
    group: 'sales',
    label: '최저가 경쟁',
    dev: true, // 개발자 모드에서만 (2026-11-19 사용자)
    icon: 'tag',
    tone: 'primary',
    path: '/pricing/competition',
    feature: FEATURE.RESEARCH,
  },
  {
    key: 'design',
    group: 'sales',
    label: '디자인',
    icon: 'pen',
    tone: 'primary',
    path: '/design',
    feature: FEATURE.RESEARCH,
    tab: 2,
  },
  // 상품 — 디자인(상세페이지)이 승인된 제품만 보인다 (DESIGN.md §4.7). 마켓 등록 기능은 다음 단계
  {
    key: 'listing',
    group: 'sales',
    label: '상품',
    icon: 'layout',
    tone: 'success',
    path: '/products',
    feature: FEATURE.RESEARCH,
  },
  // 오늘 할 일 — 서버가 DB 로 계산한 할 일 + AI 점검·서버 자동 처리가 남긴 알림 (2026-11-19, 30분 점검 규칙화)
  {
    key: 'ops',
    group: 'sales',
    label: '오늘 할 일',
    dev: true, // 개발자 모드에서만 (2026-11-19 사용자)
    icon: 'sections',
    tone: 'warning',
    path: '/ops',
    feature: FEATURE.ORDER,
  },
  {
    key: 'orders',
    group: 'sales',
    label: '주문',
    icon: 'bag',
    tone: 'warning',
    path: '/orders',
    feature: FEATURE.ORDER,
    tab: 1,
  },
  // 집운 재고 — 고객 취소 뒤 환불 못 받은 소포를 창고에 두고 같은 상품 다음 주문에 씀 (2026-11-18)
  {
    key: 'jiyunStock',
    group: 'cn',
    label: '집운 재고',
    dev: true, // 개발자 모드에서만 (2026-11-19 사용자)
    icon: 'package',
    tone: 'primary',
    path: '/jiyun/stock',
    feature: FEATURE.ORDER,
  },
  {
    key: 'purchases',
    group: 'cn',
    label: '타오바오 구매기록', // 타오바오에서 산 것 · 판매처 → 집운 창고 배송
    dev: true,
    icon: 'yuan',
    tone: 'success',
    path: '/purchases',
    feature: FEATURE.ORDER,
  },
  {
    key: 'jiyun',
    group: 'cn',
    label: '집운 기록', // 집운 배송 요청 · 배송비 결제 · 출고 · 국내 송장
    dev: true,
    icon: 'truck',
    tone: 'primary',
    path: '/jiyun',
    feature: FEATURE.ORDER,
  },
  {
    key: 'importDecl',
    group: 'cn',
    label: '수입신고', // 수입식품 구매대행 수입신고서 — 주문(받는 사람 · B/L)마다 통관 전에 (2026-11-11)
    dev: true, // 개발자 모드에서만 (2026-11-18 사용자)
    icon: 'book',
    tone: 'primary',
    path: '/import-declarations',
    feature: FEATURE.ORDER,
  },
  {
    key: 'domestic',
    group: 'sales',
    label: '국내 배송 기록', // 국내 택배 송장 · 마켓 발송처리 · 배송 조회 (2026-11-03)
    dev: true,
    icon: 'truck',
    tone: 'success',
    path: '/domestic',
    feature: FEATURE.ORDER,
  },
  {
    key: 'salesBoard',
    group: 'dashboard',
    label: '매출 현황',
    icon: 'chart',
    tone: 'success',
    path: '/sales',
    feature: FEATURE.ORDER,
  },
  {
    key: 'shopAnalytics',
    group: 'dashboard',
    label: '자사몰 분석', // eidofood.com 방문자 · 유입 경로 · 구매 단계 (2026-11-15)
    icon: 'chart',
    tone: 'primary',
    path: '/shop-analytics',
    feature: FEATURE.ORDER,
  },
  {
    key: 'issues',
    group: 'dashboard',
    label: '이슈 리포트', // 가격 · 물류 · 통관 문제 기록 (2026-11-27 사용자)
    icon: 'info',
    tone: 'danger',
    path: '/issues',
    feature: FEATURE.ORDER,
  },
  {
    key: 'database',
    group: 'dashboard',
    label: '데이터베이스', // 업로드 자료 유무 · 판매처별 등록 상태와 막힌 사유 (2026-12-18 사용자)
    icon: 'sections',
    tone: 'primary',
    path: '/database',
    feature: FEATURE.RESEARCH,
  },
  {
    key: 'blacklist',
    group: 'dashboard',
    label: '블랙리스트', // 고객 귀책 취소·반품 반복 고객 (2026-12-01 사용자)
    icon: 'info',
    tone: 'danger',
    path: '/blacklist',
    dev: true, // 개발자 모드에서만 (2026-12-01 사용자)
    feature: FEATURE.ORDER,
  },
  {
    key: 'shipping',
    group: 'settings',
    label: '배송', // 탭: 배송비 · 출고지·반품지
    icon: 'truck',
    tone: 'primary',
    path: '/shipping',
    feature: FEATURE.RESEARCH,
  },
  {
    key: 'fx',
    group: 'settings',
    label: '환율',
    icon: 'exchange',
    tone: 'success',
    path: '/exchange-rate',
    feature: FEATURE.RESEARCH,
  },
  // 알리페이 잔액 — 충전 환율 선입선출로 잔액 결제 원화 계산 (2026-11-20)
  {
    key: 'alipayBalance',
    group: 'cn',
    label: '알리페이 잔액',
    icon: 'exchange',
    tone: 'primary',
    path: '/alipay-balance',
    feature: FEATURE.ORDER,
  },
  {
    key: 'markets',
    group: 'settings',
    label: '판매처', // 네이버·쿠팡 구매자 화면 · 관리 센터 링크
    icon: 'store',
    tone: 'primary',
    path: '/markets',
    feature: FEATURE.RESEARCH,
  },
  {
    key: 'account',
    group: 'settings',
    label: '회사 정보', // HQ(eido-hq) 안내 — 기본 정보 · 로그인 계정 · API 키는 HQ 에서 관리 (2026-10-30)
    icon: 'building',
    tone: 'warning',
    path: '/accounts',
    feature: FEATURE.ACCOUNT_VIEW,
  },
  // 플레이북 — 반복할 작업 방식 문서 (src/playbooks/*.md). 개발자 모드에서만 보인다
  {
    key: 'playbooks',
    group: 'settings',
    label: '플레이북',
    dev: true,
    icon: 'book',
    tone: 'neutral',
    path: '/playbooks',
    feature: FEATURE.RESEARCH,
  },
  // 투자 설명 — 발표 자료 (로그인 필요, 파일은 BE /private/docs/invest.html · 2026-12-05)
  {
    key: 'invest',
    group: 'settings',
    label: '투자 설명',
    icon: 'chart',
    tone: 'neutral',
    path: '/invest',
    feature: FEATURE.ACCOUNT_VIEW,
  },
  {
    key: 'users',
    group: 'settings',
    label: '사용자 관리',
    icon: 'users',
    tone: 'neutral',
    path: '/admin/users',
    feature: FEATURE.USER_MANAGE,
  },
]
