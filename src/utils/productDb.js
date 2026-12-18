import { COST_DIFF_PCT, MARKET_CHANNELS } from '@/constants/productDbConst'

// 데이터베이스 화면 계산 — BE 가 준 제품 목록(getProductDb items)에서 묶고 세기만 한다 (판정은 BE)

// 마켓(쿠팡 · 네이버 · 11번가 · G마켓·옥션) 중 하나라도 판매중
export const onMarket = (it) => MARKET_CHANNELS.some((k) => it.channels[k]?.state === 'selling')

// 사유 글 묶음 키 — 옵션 단위 사유의 '×2' 꼬리는 뗀다
export const reasonKey = (r) => r.replace(/\s×\d+$/, '')

// 판매처 하나의 상태별 수 · 막힌 사유별 수 (사유 많은 순)
export function channelStats(items, ch) {
  const states = {}
  const reasons = new Map()
  for (const it of items) {
    const c = it.channels[ch]
    states[c.state] = (states[c.state] || 0) + 1
    if (c.state !== 'blocked') continue
    for (const r of new Set(c.reasons.map(reasonKey))) reasons.set(r, (reasons.get(r) || 0) + 1)
  }
  return { states, reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]) }
}

// 판매처 탭 목록 필터 — f: 's:상태' 또는 'r:사유'
export const channelFilter = (ch, f) => {
  const [kind, value] = [f.slice(0, 1), f.slice(2)]
  if (kind === 'r') return (it) => it.channels[ch].reasons.some((r) => reasonKey(r) === value)
  return (it) => it.channels[ch].state === value
}

// 상세페이지 '브랜드 · 제조사' 글의 첫 토막 (예: '캉스푸 (康师傅·Master Kong) · …' → '캉스푸')
const brandHead = (text) => (text || '').split(/\s*[·/(),]\s*/)[0].trim()

// 브랜드 묶음 이름 — 상표 연결: 상세페이지 표기 · 상표번호: 상표 표 이름
export const brandKey = (it, mat) =>
  (mat === 'tm' ? it.brand?.name : brandHead(it.brand?.text)) || '표기 없음'

// 자료가 빠진 제품 — 상표번호는 상표 표에 연결된 제품만 (미연결은 '상표 연결' 쪽)
export const lacks = (it, mat) => it.missing.includes(mat) && (mat !== 'tm' || !!it.brand?.id)

// 브랜드 묶음 [{key, items}] — 제품 많은 순
export function brandGroups(items, mat) {
  const map = new Map()
  for (const it of items) {
    const k = brandKey(it, mat)
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(it)
  }
  return [...map.entries()]
    .map(([key, list]) => ({ key, items: list }))
    .sort((a, b) => b.items.length - a.items.length || a.key.localeCompare(b.key))
}

// 실매입가가 기록가와 많이 다른 제품
export const costOff = (it) => it.costed > 0 && (it.costDiffPct || 0) > COST_DIFF_PCT
