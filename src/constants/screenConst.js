import { matchPath } from 'react-router-dom'

// 화면 이름 · 빵가루 — 경로 → { name, group, parent } (DESIGN.md §4.5)
// name 은 섹션 부르는 법 '화면 이름 › 섹션 이름' 의 앞부분이다. 새 화면을 만들면 여기에 먼저 추가한다.
// 더 구체적인 경로(/new)를 :id 보다 먼저 둔다.
export const SCREENS = [
  { path: '/', name: '홈' },
  { path: '/more', name: '더보기' },
  { path: '/research/products', name: '제품조사', group: '소싱' },
  {
    path: '/research/products/new',
    name: '제품 추가',
    group: '소싱',
    parent: '/research/products',
  },
  {
    path: '/research/products/:id',
    name: '제품 상세',
    group: '소싱',
    parent: '/research/products',
  },
  { path: '/research/prices', name: '가격조사', group: '소싱' },
  {
    path: '/research/prices/new',
    name: '가격조사 추가',
    group: '소싱',
    parent: '/research/prices',
  },
  {
    path: '/research/prices/:id',
    name: '가격조사 상세',
    group: '소싱',
    parent: '/research/prices',
  },
  { path: '/sales', name: '매출 현황', group: '대시보드' },
  { path: '/shop-analytics', name: '자사몰 분석', group: '대시보드' },
  { path: '/issues', name: '이슈 리포트', group: '대시보드' },
  { path: '/blacklist', name: '블랙리스트', group: '대시보드' },
  { path: '/database', name: '데이터베이스', group: '대시보드' },
  { path: '/database/materials', name: '데이터베이스', group: '대시보드' },
  { path: '/pricing', name: '가격 책정', group: '판매' },
  { path: '/pricing/competition', name: '최저가 경쟁', group: '판매' },
  { path: '/pricing/:productId', name: '가격 책정 (제품)', group: '판매', parent: '/pricing' },
  { path: '/design', name: '디자인', group: '판매' },
  { path: '/design/:productId', name: '디자인 (제품)', group: '판매', parent: '/design' },
  { path: '/ops', name: '오늘 할 일', group: '판매' },
  { path: '/orders', name: '주문 접수', group: '판매' },
  { path: '/orders/:orderId', name: '주문 상세', group: '판매', parent: '/orders' },
  { path: '/purchases', name: '타오바오 구매기록', group: '중국 물류' },
  { path: '/jiyun', name: '집운 기록', group: '중국 물류' },
  { path: '/import-declarations', name: '수입신고', group: '중국 물류' },
  { path: '/jiyun/bundle', name: '집운 묶어서 보내기', group: '중국 물류', parent: '/jiyun' },
  { path: '/domestic', name: '국내 배송 기록', group: '판매' },
  { path: '/domestic/:id', name: '국내 배송 기록 상세', group: '판매', parent: '/domestic' },
  {
    path: '/orders/:orderId/jiyun/new',
    name: '집운 기록 추가',
    group: '중국 물류',
    parent: '/orders',
  },
  { path: '/orders/jiyun/:id/edit', name: '집운 기록 수정', group: '중국 물류', parent: '/orders' },
  {
    path: '/orders/:orderId/purchases/new',
    name: '타오바오 구매기록 추가',
    group: '중국 물류',
    parent: '/orders',
  },
  {
    path: '/orders/purchases/:id/edit',
    name: '타오바오 구매기록 수정',
    group: '중국 물류',
    parent: '/orders',
  },
  { path: '/products', name: '상품', group: '판매' },
  { path: '/products/:productId', name: '상품 상세', group: '판매', parent: '/products' },
  { path: '/shipping', name: '배송비', group: '설정' },
  { path: '/shipping/addresses', name: '출고지·반품지', group: '설정', parent: '/shipping' },
  {
    path: '/shipping/addresses/edit',
    name: '주소 수정',
    group: '설정',
    parent: '/shipping/addresses',
  },
  { path: '/exchange-rate', name: '환율', group: '설정' },
  { path: '/markets', name: '판매처', group: '설정' },
  // 회사 정보 — HQ 로 옮김 (2026-10-30). /accounts/… 는 HQ 안내 화면 하나
  { path: '/accounts', name: '회사 정보', group: '설정' },
  { path: '/admin/users', name: '사용자 관리', group: '설정' },
  { path: '/admin/users/new', name: '사용자 추가', group: '설정', parent: '/admin/users' },
]

const UNKNOWN = { path: '', name: '' }

export const findScreen = (pathname) =>
  SCREENS.find((s) => matchPath({ path: s.path, end: true }, pathname)) || UNKNOWN

export const screenByPath = (path) => SCREENS.find((s) => s.path === path) || UNKNOWN
