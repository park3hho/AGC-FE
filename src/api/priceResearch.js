import { fileUrl, request, requestAll } from '@/api/client'

// BE 응답(snake_case) → 화면에서 쓰는 모양(camelCase). 스펙: docs/api-contract.md
export const toResearchSummary = (s) => ({
  id: s.id,
  code: s.code,
  productCode: s.product.code,
  researchedAt: s.survey_date,
  taobaoUrl: s.taobao_url,
  priority: s.priority ?? 1, // 매입 링크 우선순위 — 1 = 지금 사는 곳, 2·3 = 차순위 (2026-12-18)
  shopName: s.shop_name || '',
  optionCount: s.option_count,
  minPriceCny: s.min_price_cny, // 문자열 "39.90" (소수 오차 방지)
  maxPriceCny: s.max_price_cny,
  minPriceUsd: s.min_price_usd ?? null, // 미국 상품 — 달러 상품가 최저 · 최고 (문자열)
  maxPriceUsd: s.max_price_usd ?? null,
  coupangMinPrice: s.coupang_min_price,
  coupangUrl: s.coupang_url || '',
  naverMinPrice: s.naver_min_price,
  naverUrl: s.naver_url || '',
})

// 가격 조사 전부 (BE 는 100개씩 → 페이지를 다 받아 합친다)
export const getPriceResearches = async () => {
  const items = await requestAll('/price-surveys', { errorMsg: '조사 목록을 불러오지 못했어요' })
  return items.map(toResearchSummary)
}

// 가격 조사 상세 (옵션 포함)
export const getPriceResearch = async (id) => {
  const data = await request(`/price-surveys/${id}`, { errorMsg: '조사를 불러오지 못했어요' })
  const s = data.price_survey
  return {
    ...toResearchSummary(s),
    productId: s.product.id,
    productTitle: s.product.title_ko || s.product.code,
    photoUrl: fileUrl(s.photo_url),
    options: s.options.map((o) => ({
      id: o.id,
      option1: o.option1,
      option2: o.option2 || '',
      priceCny: o.price_cny, // 문자열 "39.90"
      priceUsd: o.price_usd ?? null, // 미국 상품 — 달러 상품가 · 한국행 배송비(1개 기준) 문자열
      shipUsd: o.ship_usd ?? null,
      photoUrl: fileUrl(o.photo_url),
      barcode: o.barcode || '', // 바코드 (GTIN) — 쿠팡 공식 브랜드 등록에 필요
    })),
  }
}

// 옵션 1개의 바코드만 고친다 (옵션 id 유지 → 저장된 판매가·마켓 등록 연결 그대로). 빈 값이면 비운다.
export const updateOptionBarcode = async (surveyId, optionId, barcode) => {
  await request(`/price-surveys/${surveyId}/options/${optionId}`, {
    method: 'PATCH',
    body: { barcode: barcode && barcode.trim() ? barcode.trim() : null },
    errorMsg: '바코드를 저장하지 못했어요',
  })
}

// 다음 조사 코드번호 미리보기 (조사일 기준) — 실제 코드는 등록 응답의 code
export const getNextResearchCode = async (date) => {
  const data = await request(`/price-surveys/next-code?survey_date=${encodeURIComponent(date)}`)
  return data.code
}

const orNull = (v) => (v === '' || v === undefined ? null : v)

export const createPriceResearch = async (r) => {
  const data = await request('/price-surveys', {
    method: 'POST',
    body: {
      product_code: r.productCode,
      survey_date: r.researchedAt,
      photo_url: orNull(r.photoPath), // 연결된 제품 사진
      taobao_url: r.taobaoUrl,
      priority: Number(r.priority) || 1,
      shop_name: orNull(r.shopName),
      coupang_min_price: orNull(r.coupangMinPrice),
      coupang_url: orNull(r.coupangUrl),
      naver_min_price: orNull(r.naverMinPrice),
      naver_url: orNull(r.naverUrl),
      options: r.options.map((o) => ({
        option1: o.option1,
        option2: orNull(o.option2),
        // 미국 상품은 달러 가격(+ 한국행 배송비), 그 밖은 위안 가격
        ...(o.priceUsd ? { price_usd: String(o.priceUsd) } : { price_cny: String(o.priceCny) }),
        ...(o.priceUsd && o.shipUsd !== '' && o.shipUsd != null
          ? { ship_usd: String(o.shipUsd) }
          : {}),
        barcode: orNull(o.barcode),
      })),
    },
    errorMsg: '조사를 저장하지 못했어요',
  })
  return toResearchSummary({ ...data.price_survey, min_price_cny: null, max_price_cny: null })
}
