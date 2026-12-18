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
