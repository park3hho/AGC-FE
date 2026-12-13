import { fileUrl, request } from '@/api/client'

// 가격 책정 › 자사몰 판매 — BE GET /shop-pricing (계산 · 표시만, 2026-11-27)
export const getShopPricing = async () => {
  const d = await request('/shop-pricing', { errorMsg: '자사몰 판매가 불러오기 실패' })
  return {
    fx: d.fx,
    usdFx: d.usd_fx ?? null, // 1달러당 원 (미국 상품, 2026-12-13)
    rule: d.rule,
    items: d.items.map((x) => ({ ...x, photoUrl: fileUrl(x.photo_url) })),
  }
}
