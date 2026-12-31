import { request } from '@/api/client'

// 타오바오 구매 · 중국 내 배송 (판매처 → 집운 창고) — 타오바오 주문번호 하나로 식별, 고객 주문 1건에 붙는다
// 바꿀 때마다 BE 가 그 고객 주문의 추적 기록에 남긴다 (이전값 → 새값). 스펙: docs/api-contract.md '타오바오 구매'
const toPurchase = (p) => ({
  id: p.id,
  taobaoOrderNo: p.taobao_order_no || '',
  shopName: p.shop_name || '',
  itemUrl: p.item_url || '',
  items: (p.items || []).map((i) => ({ name: i.name, qty: i.qty, priceCny: i.price_cny || '' })),
  paidCny: p.paid_cny || '',
  purchasedAt: p.purchased_at,
  purchasedBy: p.purchased_by, // { id, name } | null
  cnStatus: p.cn_status, // 'ordered' | 'shipped' | 'arrived' | 'problem' | 'cancelled'
  shippedAt: p.shipped_at,
  cnCourier: p.cn_courier || '',
  cnTrackingNo: p.cn_tracking_no || '',
  arrivedAt: p.arrived_at,
  statusSource: p.status_source, // 'manual' | 'poll'
  statusCheckedAt: p.status_checked_at,
  memo: p.memo || '',
  // 실제 결제 — 결제창 금액(통화 그대로)과 실제 청구 원화
  payMethod: p.pay_method || '', // 'card' | 'kakaopay' | 'alipay' | 'other'
  payCurrency: p.pay_currency || '', // 'USD' | 'KRW' | 'CNY'
  payAmount: p.pay_amount || '',
  chargedKrw: p.charged_krw ?? '',
  chargedStatus: p.charged_status || 'none', // 'none' 미확인 | 'approved' 승인 | 'settled' 청구 확정
  chargedAt: p.charged_at,
  chargedSource: p.charged_source || '',
  refundStatus: p.refund_status || 'none', // 'none' | 'requested' | 'success' | 'rejected' — 금액 탭이 환불된 구매를 비용에서 뺀다
  refundCny: p.refund_cny || '', // 돌려받은 위안 (비면 전액)
  order: {
    id: p.order.id,
    code: p.order.code || '',
    market: p.order.market,
    orderNo: p.order.order_no,
    productName: p.order.product_name,
    optionName: p.order.option_name || '',
    quantity: p.order.quantity,
  },
})

export const getPurchases = async ({ orderId, limit } = {}) => {
  const p = new URLSearchParams()
  if (orderId) p.set('order_id', orderId)
  if (limit) p.set('limit', limit)
  const q = p.size ? `?${p}` : ''
  const data = await request(`/taobao-purchases${q}`, {
    errorMsg: '타오바오 구매를 불러오지 못했어요',
  })
  return data.items.map(toPurchase)
}

export const getPurchase = async (id) => {
  const data = await request(`/taobao-purchases/${id}`, {
    errorMsg: '타오바오 구매를 불러오지 못했어요',
  })
  return toPurchase(data.purchase)
}

const orNull = (v) => (v === '' || v == null ? null : v)

// 화면 값 → BE 본문. 시각은 ISO(+09:00) 로 받는다
const toBody = (f) => ({
  taobao_order_no: f.taobaoOrderNo,
  shop_name: orNull(f.shopName),
  item_url: orNull(f.itemUrl),
  items: f.items.map((i) => ({ name: i.name, qty: Number(i.qty), price_cny: orNull(i.priceCny) })),
  paid_cny: orNull(f.paidCny),
  purchased_at: orNull(f.purchasedAt),
  cn_status: f.cnStatus,
  shipped_at: orNull(f.shippedAt),
  cn_courier: orNull(f.cnCourier),
  cn_tracking_no: orNull(f.cnTrackingNo),
  arrived_at: orNull(f.arrivedAt),
  memo: orNull(f.memo),
  pay_method: orNull(f.payMethod),
  pay_currency: orNull(f.payCurrency),
  pay_amount: orNull(f.payAmount),
  charged_krw: f.chargedKrw === '' || f.chargedKrw == null ? null : Number(f.chargedKrw),
  charged_status: f.chargedStatus || 'none',
  charged_at: orNull(f.chargedAt),
  charged_source: orNull(f.chargedSource),
})

export const createPurchase = async (orderId, form) => {
  const data = await request('/taobao-purchases', {
    method: 'POST',
    body: { order_id: Number(orderId), ...toBody(form) },
    errorMsg: '타오바오 구매를 저장하지 못했어요',
  })
  return toPurchase(data.purchase)
}

export const updatePurchase = async (id, form) => {
  const data = await request(`/taobao-purchases/${id}`, {
    method: 'PATCH',
    body: toBody(form),
    errorMsg: '타오바오 구매를 수정하지 못했어요',
  })
  return toPurchase(data.purchase)
}

export const deletePurchase = (id) =>
  request(`/taobao-purchases/${id}`, {
    method: 'DELETE',
    errorMsg: '타오바오 구매를 삭제하지 못했어요',
  })
