import { request } from '@/api/client'

// 미국 구매(아마존) 기록 — BE /ops/us-purchases (2026-12-19). 스펙: docs/api-contract.md
//   달러 금액은 숫자(또는 null). 주문 상세 금액 탭 구매 · 운임비, 진행 막대 '아마존 구매' 칸에 쓴다
const toUsPurchase = (u) => ({
  id: u.id,
  orderId: u.order_id ?? null,
  orderCode: u.order_code,
  platform: u.platform || 'amazon',
  platformOrderNo: u.platform_order_no,
  asin: u.asin || '',
  itemUsd: u.item_usd ?? null, // 상품값
  shipUsd: u.ship_usd ?? null, // 아마존 배송비 (한국행)
  taxUsd: u.tax_usd ?? null,
  totalUsd: u.total_usd ?? null, // 카드 결제 합계
  status: u.status, // ordered · shipped · delivered · cancelled
  eta: u.eta || '',
  trackingNo: u.tracking_no || '',
  purchasedAt: u.purchased_at || null,
})

export const getUsPurchases = async ({ orderId } = {}) => {
  const data = await request(`/ops/us-purchases${orderId ? `?order_id=${orderId}` : ''}`, {
    errorMsg: '미국 구매 기록을 불러오지 못했어요',
  })
  return data.items.map(toUsPurchase)
}
