import { fileUrl, request } from '@/api/client'
import { toFx } from '@/api/exchangeRate'
import { toShippingOption } from '@/api/shipping'

// 판매 옵션 줄 키 — 묶음 1 은 조사 옵션 id(숫자) 그대로, 2 이상은 "66x2" (BE bundle_key 와 같은 꼴)
export const rowIdOf = (optionId, bundleQty = 1) =>
  bundleQty > 1 ? `${optionId}x${bundleQty}` : optionId

// 묶음 판매 옵션 (조사 옵션 × N) — 옵션과 같은 모양 + 묶음 정보. 원가·운임은 묶음 전체 기준
const toBundle = (b) => ({
  ...toShippingOption({ ...b, id: b.key }),
  optionId: b.option_id,
  bundleQty: b.bundle_qty,
  suggested: !!b.suggested, // 10kg 규칙이 제안한 묶음
  marketOption1: b.market_option1,
  marketOption2: b.market_option2 || '', // 마켓에 올릴 용량·입수 "330ml×48캔"
  packNote: b.pack_note || '', // "24캔×2"
  totalCount: b.total_count ?? null,
  overDutyFree: !!b.over_duty_free, // 상품가가 면세 한도($150 근사)를 넘을 수 있음
  adopted: !!b.adopted, // 판매 옵션으로 채택함 (판매가는 비어 있을 수 있음)
  sku: b.sku || '', // 마켓 판매자 코드 PR-…-66x2
})

const toOptionPrice = (o) => ({
  optionId: o.option_id,
  bundleQty: o.bundle_qty || 1, // 묶음 수 — 1 = 조사 옵션 그대로
  rowId: rowIdOf(o.option_id, o.bundle_qty || 1), // 화면 줄 키 (옵션 id · "66x2")
  salePrice: o.sale_price ?? null, // 정수 (원) · 없으면 null
  listingGroup: o.listing_group ?? null, // (네이버) 직접 정한 상품 번호 · null = 자동
  isBase: !!o.is_base, // (네이버) 그 상품의 대표로 직접 지정
})

// BE 응답(snake_case) → 화면에서 쓰는 모양(camelCase). 스펙: docs/api-contract.md
// 소수 값(fx_rate, *_rate, fx_markup_pct, price_cny)은 문자열 그대로 둔다 (소수 오차 방지)
const toPricing = (p) => ({
  platform: p.platform,
  saved: p.saved,
  surveyId: p.survey_id ?? null,
  fxRate: p.fx_rate, // 문자열 "200.0000" — 저장 시점 환율 (기록용, 계산은 현재 환율 fx 로)
  fxDate: p.fx_date ?? null,
  fxMarkupPct: p.fx_markup_pct, // 문자열 — 화면에 안 보이고 그대로 다시 보낸다
  shippingFee: p.shipping_fee, // 쓰지 않음 — 배송비는 옵션별 shippingCny
  platformFeeRate: p.platform_fee_rate ?? null, // 문자열 "10.80" · 아직 없으면 null
  paymentFeeRate: p.payment_fee_rate, // 문자열
  // 조사 옵션 그대로 파는 판매가 (묶음 1) — 기준 조사 옵션 순서와 같다
  optionPrices: (p.option_prices || []).map(toOptionPrice),
  // 묶음(조사 옵션 × N) 판매가 — 가격 책정 화면만 쓴다
  bundlePrices: (p.bundle_prices || []).map(toOptionPrice),
  // 예전 방식(상품 1개일 때의 대표 옵션) — 읽기만 하고, 저장은 옵션별 isBase 로 한다
  baseOptionId: p.base_option_id ?? null,
  updatedAt: p.updated_at ?? null,
})

// 가격 책정 화면 데이터 — 제품 + 기준 조사(최신) + 현재 환율 + 옵션(배송비 포함) + 판매처별 설정
export const getPricing = async (productId) => {
  const data = await request(`/products/${productId}/pricing`, {
    errorMsg: '가격 책정 정보를 불러오지 못했어요',
  })
  const p = data.product
  return {
    product: {
      id: p.id,
      code: p.code,
      titleCn: p.title_cn || '',
      titleKo: p.title_ko || '',
      photoUrl: fileUrl(p.photo_url),
      sourceCountry: p.source_country || 'CN', // 미국(US) 상품은 쿠팡·네이버 미지원
    },
    survey: data.survey
      ? { id: data.survey.id, code: data.survey.code, surveyDate: data.survey.survey_date }
      : null,
    fx: toFx(data.fx), // 현재 환율 — 원가·배송비 계산에 쓴다
    options: data.options.map((o) => ({ ...toShippingOption(o), ...toCostFields(o) })),
    bundles: (data.bundles || []).map((b) => ({ ...toBundle(b), ...toCostFields(b) })),
    channels: (data.channels || []).map(toChannel), // 판매처 설정 (2026-12-15)
    requiredPlatforms: data.required_platforms, // 이 제품의 완료 필수 판매처 키
    pricings: Object.fromEntries(
      Object.entries(data.pricings || {}).map(([key, value]) => [key, toPricing(value)]),
    ),
  }
}

// 판매처 가격 저장 (통째로 바꿈) — body 는 camelCase, 소수는 문자열로 보낸다
// fxRate = 저장 시점 현재 환율 (기록용). 배송비는 보내지 않는다 (BE 가 옵션 용량으로 계산)
export const savePricing = async (productId, platform, body) => {
  const data = await request(`/products/${productId}/pricing/${platform}`, {
    method: 'PUT',
    body: {
      survey_id: body.surveyId,
      fx_rate: String(body.fxRate),
      fx_markup_pct: String(body.fxMarkupPct ?? '0'),
      platform_fee_rate: String(body.platformFeeRate),
      payment_fee_rate: String(body.paymentFeeRate ?? '0'),
      option_prices: body.optionPrices.map((o) => ({
        option_id: o.optionId,
        bundle_qty: o.bundleQty || 1,
        sale_price: Number(o.salePrice),
        listing_group: o.listingGroup ?? null, // 네이버 상품 나누기 — 직접 정한 것만
        is_base: !!o.isBase,
      })),
      base_option_id: null, // 예전 방식 — 더 안 씀 (옵션별 is_base)
    },
    errorMsg: '가격을 저장하지 못했어요',
  })
  return toPricing(data.pricing)
}

// 묶음을 판매 옵션으로 채택 (판매가는 비워 둔다 — 가격 책정 저장으로 따로 넣는다)
export const adoptBundle = (productId, optionId, bundleQty) =>
  request(`/products/${productId}/pricing/bundles`, {
    method: 'POST',
    body: { option_id: optionId, bundle_qty: bundleQty },
    errorMsg: '묶음을 추가하지 못했어요',
  })

// 채택 풀기 — 저장된 판매가는 가격 책정에서 지우고 저장해야 없어진다
export const dropBundle = (productId, optionId, bundleQty) =>
  request(`/products/${productId}/pricing/bundles/${optionId}/${bundleQty}`, {
    method: 'DELETE',
    errorMsg: '묶음을 빼지 못했어요',
  })

// 원가(원) · 판매처별 판매가 제안 (BE 판매처 설정 산식, 2026-12-15) — { coupang: 31800, '11st': 32300, … }
const toCostFields = (o) => ({
  costKrw: o.cost_krw ?? null,
  suggestedPrices: o.suggested_prices || {},
  // 미국(아마존) 옵션 — 세트 N · 세트 운임 · 아마존 1개 표기 · 목록통관 면세 한도 초과 (BE 26a3363, 2026-12-16)
  currency: o.currency || 'CNY',
  setQty: o.set_qty ?? null,
  setFreightUsd: o.set_freight_usd ?? null,
  amazonOption2: o.amazon_option2 || '',
  itemShipUsd: o.item_ship_usd ?? null, // 개당 운임 $ (BE 8a54d77)
  itemShipSrc: o.item_ship_src || '', // 'amazon' | 'estimate' | 'manual'
  usOverDutyFree: o.currency === 'USD' && !!o.over_duty_free,
})

// 판매처 설정 — 수수료가 비면(calcOn false) 계산 꺼짐 (G마켓 · 옥션 확정 전)
const toChannel = (c) => ({
  key: c.key,
  label: c.label,
  platformFeeRate: c.platform_fee_rate,
  paymentFeeRate: c.payment_fee_rate,
  minMarkup: c.min_markup,
  minProfit: c.min_profit,
  roundUnit: c.round_unit,
  cardFxBuffer: c.card_fx_buffer,
  required: c.required || {}, // { CN: true, US: false } — 구매 국가별 완료 필수
  enabled: c.enabled,
  isMarket: c.is_market,
  calcOn: c.calc_on,
  sort: c.sort,
  memo: c.memo || '',
  updatedAt: c.updated_at,
})

// 판매처 설정 전체 (꺼진 것 포함)
export const getSalesChannels = async () => {
  const data = await request('/sales-channels', { errorMsg: '판매처 설정을 불러오지 못했어요' })
  return data.items.map(toChannel)
}

// 판매처 설정 수정 — 보낸 칸만 바뀜. platformFeeRate null = 계산 꺼짐
export const saveSalesChannel = async (key, body) => {
  const map = {
    label: 'label',
    platformFeeRate: 'platform_fee_rate',
    paymentFeeRate: 'payment_fee_rate',
    minMarkup: 'min_markup',
    minProfit: 'min_profit',
    roundUnit: 'round_unit',
    cardFxBuffer: 'card_fx_buffer',
    required: 'required',
    enabled: 'enabled',
    sort: 'sort',
    memo: 'memo',
  }
  const payload = Object.fromEntries(
    Object.entries(body)
      .filter(([k]) => k in map)
      .map(([k, v]) => [map[k], v]),
  )
  const data = await request(`/sales-channels/${key}`, {
    method: 'PUT',
    body: payload,
    errorMsg: '판매처 설정을 저장하지 못했어요',
  })
  return toChannel(data.item)
}
