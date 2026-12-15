import { fileUrl, request } from '@/api/client'
import { toFx } from '@/api/exchangeRate'

// 옵션 + 배송비 (가격 책정 · 배송비 화면 공통). 스펙: docs/api-contract.md ShippingOption
// 용량을 못 읽은 옵션은 volumeMl · weightG · billableKg · shippingCny 가 null
export const toShippingOption = (o) => ({
  id: o.id,
  option1: o.option1,
  option2: o.option2 || '',
  priceCny: o.price_cny, // 문자열 "39.90"
  priceUsd: o.price_usd ?? null, // 미국 상품 달러 상품가 — 표시용 (2026-12-13)
  photoUrl: fileUrl(o.photo_url),
  volumeMl: o.volume_ml ?? null, // 정수 (ml)
  weightG: o.weight_g ?? null, // 정수 (g) — 용량 + 박스
  billableKg: o.billable_kg ?? null, // 문자열 "6.5" — 요금 계산 무게
  shippingCny: o.shipping_cny ?? null, // 문자열 "55.00" (위안)
  overLimit: !!o.over_limit, // 30kg 초과 — 집운 소형으로 못 보냄
  boxAssumed: !!o.box_assumed, // 용량을 못 읽어 최소 상자(세 변 합 50cm)로 계산한 값 (2026-10-30)
  dimWeightG: o.dim_weight_g ?? null, // 부피 무게 (g) — 차만. 계산 무게는 실제·부피 중 큰 값
})

const toRule = (r) => ({
  service: r.service,
  category: r.category,
  firstKg: r.first_kg,
  firstCny: r.first_cny,
  stepKg: r.step_kg,
  stepCny: r.step_cny,
  maxKg: r.max_kg,
  boxWeightG: r.box_weight_g,
  // 타오바오 공식 집운 안내 (표시용 — 계산은 식품 요율)
  eta: r.eta || '',
  rates: (r.rates || []).map((x) => ({
    name: x.name,
    cn: x.cn,
    range: x.range,
    price: x.price,
    applied: !!x.applied, // AGC 계산에 쓰는 요율
  })),
  billableRule: r.billable_rule || '',
  rounding: r.rounding || [],
  sizeLimits: r.size_limits || [],
  taxNote: r.tax_note || '',
  notes: r.notes || [],
  volumetric: r.volumetric
    ? {
        divisor: r.volumetric.divisor,
        appliesTo: r.volumetric.applies_to, // 'tea'
        boxCm: r.volumetric.box_cm, // [30, 20, 15]
        boxWeightG: r.volumetric.box_weight_g, // 상자 1개 부피 무게 (g)
        sourceUrl: r.volumetric.source_url,
        sourceNote: r.volumetric.source_note,
      }
    : null,
  sourceUrl: r.source_url || '',
  sourceChecked: r.source_checked || '',
})

// 배송비 화면 — 요금 규칙 + 무게 구간별 요금표(위안) + 현재 환율. 원화는 화면에서 환율을 곱한다
export const getShippingRule = async () => {
  const data = await request('/shipping-fees/rule', {
    errorMsg: '배송비 요금표를 불러오지 못했어요',
  })
  return {
    fx: toFx(data.fx),
    rule: toRule(data.rule),
    brackets: data.brackets.map((b) => ({
      billableKg: b.billable_kg, // 문자열 "6.5"
      maxVolumeMl: b.max_volume_ml, // 정수 — 이 구간에 들어가는 최대 용량 (박스 뺀 값)
      shippingCny: b.shipping_cny, // 문자열 "55.00"
    })),
  }
}

// 아마존 글로벌(미국 → 한국) 운임 규칙 — 설정 › 배송 (BE 26a3363, 2026-12-16). 권한 RESEARCH
//   운임 = 주문당 기본료 + 수량 × (1개 주문 배송비 − 기본료). 값을 고쳐도 가격은 다음 재책정 때 반영
const toAmazonRule = (r) => ({
  key: r.key,
  name: r.name || '',
  baseUsd: r.base_usd, // 문자열 "6.30"
  dutyFreeUsd: r.duty_free_usd ?? null, // 문자열 "200.00"
  // 배송비를 모를 때 개당 운임 추정 = 기본 + 파운드당 × 무게(lb) (BE 8a54d77)
  estItemBaseUsd: r.est_item_base_usd ?? null, // "2.46"
  estPerLbUsd: r.est_per_lb_usd ?? null, // "1.10"
  measuredOn: r.measured_on || '', // "2026-12-15"
  evidence: r.evidence || '',
  formula: r.formula || '',
  updatedAt: r.updated_at,
})

export const getAmazonRule = async () =>
  toAmazonRule(
    await request('/shipping-fees/amazon-rule', {
      errorMsg: '아마존 운임 규칙을 불러오지 못했어요',
    }),
  )

// 보낸 칸만 바뀜 — { baseUsd, dutyFreeUsd, measuredOn, evidence }
export const updateAmazonRule = async (f) => {
  const body = {}
  if (f.baseUsd !== undefined) body.base_usd = String(f.baseUsd)
  if (f.dutyFreeUsd !== undefined) body.duty_free_usd = String(f.dutyFreeUsd)
  if (f.estItemBaseUsd !== undefined) body.est_item_base_usd = String(f.estItemBaseUsd)
  if (f.estPerLbUsd !== undefined) body.est_per_lb_usd = String(f.estPerLbUsd)
  if (f.measuredOn !== undefined) body.measured_on = f.measuredOn || null
  if (f.evidence !== undefined) body.evidence = f.evidence
  return toAmazonRule(
    await request('/shipping-fees/amazon-rule', {
      method: 'PUT',
      body,
      errorMsg: '아마존 운임 규칙을 저장하지 못했어요',
    }),
  )
}
