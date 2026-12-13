// 구매 국가별 통화 표시 (2026-12-13) — 중국 ¥(위안) · 미국 $(달러) · 일본 ¥(엔, '엔' 글자로 구분)
//   가격 계산은 utils/pricing.js (Developer 3 영역). 여기는 표시만.
const trim = (v) => {
  const n = Number(v)
  if (!Number.isFinite(n)) return String(v)
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

export const COUNTRY_CURRENCY = { CN: 'CNY', US: 'USD', JP: 'JPY' }

export const CURRENCY = {
  CNY: { label: '위안', unit: '1위안', fxKey: 'cnyKrw', per: 1, fmt: (v) => `¥${trim(v)}` },
  USD: { label: '달러', unit: '1달러', fxKey: 'usdKrw', per: 1, fmt: (v) => `$${trim(v)}` },
  JPY: { label: '엔', unit: '100엔', fxKey: 'jpy100Krw', per: 100, fmt: (v) => `${trim(v)}엔` },
}

export const currencyOf = (country) => COUNTRY_CURRENCY[country] || 'CNY'

const empty = (v) => v == null || v === '' || Number(v) === 0

// 상품의 구매 국가에 맞는 가격 — { cny, usd, jpy } 중 그 나라 통화 값. 없으면 '-'
export const formatSourcePrice = (country, { cny, usd, jpy } = {}) => {
  const cur = currencyOf(country)
  const v = cur === 'USD' ? usd : cur === 'JPY' ? jpy : cny
  return empty(v) ? '-' : CURRENCY[cur].fmt(v)
}

// 구매 플랫폼 화면 이름 — BE core/source_config.SOURCE_PLATFORMS 와 같은 코드
export const PLATFORM_NAME = { taobao: '타오바오', amazon: '아마존', rakuten: '라쿠텐', other: '구매처' }
export const platformName = (k) => PLATFORM_NAME[k] || '구매처'
