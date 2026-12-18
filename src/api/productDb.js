import { fileUrl, request } from '@/api/client'

// 데이터베이스 (2026-12-18) — 제품마다 업로드 자료 유무 · 판매처별 등록 상태 (BE /product-db)
//   판정은 BE 요건표(core/listing_requirement_config.py) 하나로만 한다. 여기는 이름만 바꾼다
const channel = (c) => ({
  state: c.state,
  reasons: c.reasons || [], // 막는 사유
  notes: c.notes || [], // 막지는 않는 알림
  listed: c.listed || 0, // 올린 상품 수
  counts: c.counts || {},
})

const channels = (obj) =>
  Object.fromEntries(Object.entries(obj || {}).map(([k, v]) => [k, channel(v)]))

const brand = (b) =>
  b && {
    id: b.id,
    name: b.name,
    nameZh: b.name_zh,
    nameEn: b.name_en,
    text: b.text, // 상세페이지 '브랜드 · 제조사' 글
    tmNo: b.tm_no ?? b.tm_reg_no ?? b.tm_app_no,
    tmAppNo: b.tm_app_no,
    tmRegNo: b.tm_reg_no,
    tmOffice: b.tm_office,
    tmStatus: b.tm_status,
    tmUrl: b.tm_url,
    coupangStatus: b.coupang_status,
  }

const item = (p) => ({
  id: p.id,
  code: p.code,
  titleKo: p.title_ko,
  titleCn: p.title_cn,
  photoUrl: fileUrl(p.photo_url),
  country: p.country,
  platform: p.platform,
  link: p.link && {
    url: p.link.url,
    platform: p.link.platform,
    shop: p.link.shop,
    surveyId: p.link.survey_id,
  }, // 1순위 매입 링크
  linkCount: p.link_count,
  options: p.options,
  priced: p.priced,
  price: p.price, // { currency, min, max }
  costed: p.costed, // 실매입가가 있는 옵션 수
  costDiffPct: p.cost_diff_pct,
  barcodes: p.barcodes,
  measured: p.measured,
  brand: brand(p.brand),
  detail: p.detail,
  noticeMissing: p.notice_missing || [],
  missing: p.missing || [],
  channels: channels(p.channels),
})

export const getProductDb = async () => {
  const data = await request('/product-db', { errorMsg: '데이터베이스 불러오기 실패' })
  return {
    items: data.items.map(item),
    counts: data.counts,
    channels: data.channels,
    materials: data.materials,
    states: data.states,
  }
}

export const getProductDbDetail = async (id) => {
  const { item: p } = await request(`/product-db/${id}`, {
    errorMsg: '제품 자료 불러오기 실패',
  })
  return {
    ...item(p),
    links: (p.links || []).map((l) => ({
      surveyId: l.survey_id,
      code: l.code,
      priority: l.priority,
      url: l.url,
      platform: l.platform,
      shop: l.shop,
      date: l.date,
      prices: l.prices || {}, // { 옵션 id: { currency, price } }
    })),
    optionRows: (p.option_rows || []).map((o) => ({
      id: o.id,
      option1: o.option1,
      option2: o.option2,
      price: o.price,
      barcode: o.barcode,
      measures: o.measures,
      lastCost: o.last_cost,
      lastCostCurrency: o.last_cost_currency,
      lastCostAt: o.last_cost_at,
    })),
    listings: Object.fromEntries(
      Object.entries(p.listings || {}).map(([k, rows]) => [
        k,
        rows.map((l) => ({
          id: l.id,
          no: l.no,
          status: l.status,
          url: l.url,
          title: l.title,
          listedAt: l.listed_at,
          source: l.source,
          memo: l.memo,
        })),
      ]),
    ),
    blocks: (p.blocks || []).map((b) => ({
      platform: b.platform,
      optionKey: b.option_key,
      reason: b.reason,
      detail: b.detail,
      seenAt: b.seen_at,
    })),
    exports: p.exports || [],
  }
}

// 다시 맞추기 — 등록 장부 → DB · 상표 연결 · 최근 실매입가 (우리 DB 만 고친다)
export const syncProductDb = () =>
  request('/product-db/sync', { method: 'POST', errorMsg: '다시 맞추기 실패' })
