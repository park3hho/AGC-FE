// 데이터베이스 화면 상수 (2026-12-18) — 판매처 · 상태 · 빠진 자료 목록 자체는 BE 가 준다
//   (요건표 BE core/listing_requirement_config.py 가 진실의 원천). 여기는 화면 표현만.

// 판매처 칸 상태 → 점 색 (styles 의 dot_{tone}) · 표에 쓰는 짧은 글
export const STATE_TONE = {
  selling: 'success', // 판매중
  pending: 'pending', // 승인 대기
  rejected: 'danger', // 마켓 반려
  stopped: 'weak', // 판매중지 · 자사몰 숨김
  ready: 'primary', // 올릴 수 있음 (아직 안 올림)
  blocked: 'warning', // 자료가 빠져 못 올림
  na: 'none', // 대상 아님
}

export const STATE_SHORT = {
  selling: '판매중',
  pending: '대기',
  rejected: '반려',
  stopped: '중지',
  ready: '가능',
  blocked: '막힘',
  na: '-',
}

// 판매처 현황 줄에 보이는 상태 순서 (대상 아님 · 중지는 뺀다)
export const SUMMARY_STATES = ['selling', 'pending', 'rejected', 'ready', 'blocked']

// 매입처 코드 → 이름 (BE core/source_config.py SOURCE_PLATFORMS 와 같은 코드)
export const SOURCE_PLATFORM_LABEL = {
  taobao: '타오바오',
  amazon: '아마존',
  rakuten: '라쿠텐',
  other: '기타',
}

export const SOURCE_COUNTRIES = [
  { key: 'CN', label: '중국' },
  { key: 'US', label: '미국' },
  { key: 'JP', label: '일본' },
]

// 마켓 등록 기록(market_listing.platform) → 이름. G마켓·옥션은 엑셀 한 번에 같이 올라가 한 줄(gmarket)로 적힌다
export const LISTING_PLATFORM_LABEL = {
  coupang: '쿠팡',
  naver: '네이버',
  '11st': '11번가',
  gmarket: 'G마켓·옥션',
  auction: '옥션',
  shop: '자사몰',
}

export const DETAIL_STATUS_LABEL = { approved: '승인', review: '검수 대기', draft: '초안' }

// 통화 기호
export const CURRENCY_SIGN = { CNY: '¥', USD: '$', KRW: '₩' }

// 판매처 탭 — 판매처 칸 상태 순서 (막대 · 상태 목록)
export const STATE_ORDER = ['selling', 'pending', 'rejected', 'stopped', 'ready', 'blocked']

// 마켓 판매중 = 이 판매처 중 하나라도 판매중 (자사몰은 뺀다) — 자료 탭 '판매중만' 기준
export const MARKET_CHANNELS = ['coupang', 'naver', '11st', 'esm']

// 자료 탭 — 왼쪽 묶음 (자료 코드는 BE MATERIALS)
export const MATERIAL_GROUPS = [
  { label: '매입', keys: ['link1', 'price', 'cost', 'link2'] },
  { label: '상표·표기', keys: ['brand', 'tm', 'barcode', 'notice'] },
  { label: '상세·물류', keys: ['detail', 'measure'] },
]

// 자료마다 오른쪽 설명 · 채우는 곳. by: 'brand' 면 브랜드로 묶어 보여 준다
//   go: 'survey' 가격조사 상세 · 'survey2' 가격조사 추가(2순위) · 'design' 디자인 · 없으면 자동으로 채워지는 자료
export const MATERIAL_INFO = {
  link1: { sub: '지금 사는 곳 (가격조사 1순위)', go: 'survey', act: '가격조사' },
  price: { sub: '가격조사 옵션 가격', go: 'survey', act: '가격조사' },
  cost: {
    sub: '구매 기록 저장 때 자동 기록 · 기록가와 5% 넘게 차이 나면 위로',
    go: 'survey',
    act: '가격조사',
  },
  link2: { sub: '1순위 품절 · 가격 인상 때 바꿀 곳', go: 'survey2', act: '2순위 등록' },
  brand: {
    sub: '상세페이지 표기 기준 브랜드 묶음 · 상표 표에 추가하면 같은 브랜드 제품 전부 연결',
    by: 'brand',
  },
  tm: { sub: '상표 표에 있는데 번호 없는 브랜드 (상표 미연결 제품은 상표 연결부터)', by: 'brand' },
  barcode: { sub: '옵션마다 1개 · 가격조사 상세에서 입력', go: 'survey', act: '입력' },
  notice: {
    sub: '상세페이지 정보 표의 브랜드 · 원산지 · 원재료 · 소비기한 · 보관 방법',
    go: 'design',
    act: '디자인',
  },
  detail: { sub: '승인 전이면 모든 마켓 막힘', go: 'design', act: '검수' },
  measure: { sub: '무게 · 크기 실측 · 집운 결제 때 자동 누적' },
}

// 실매입가가 기록가와 이만큼(%) 넘게 다르면 위에 따로
export const COST_DIFF_PCT = 5
