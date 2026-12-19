import { KR_COURIERS } from '@/constants/orderConst'
import { platformName } from '@/utils/currency'

// 주문의 '지금 상태' — 주문 목록 · 주문 상세 · 홈이 모두 이 규칙 하나를 쓴다
// (플레이북 'AGC 모바일 화면 설계' §4.3, 2026-10-30 · 2026-11-02 '내가 할 일' / '기다리는 중' 나눔)
//
// kind: todo = 사람이 지금 해야 하는 것 (홈 › 할 일) · wait = 남(판매처·창고·택배·점검 루틴)을 기다림 (홈 › 진행 중)
//       none = 할 일 없음 (배송 중)
// 위에서 처음 맞는 것:
//   클레임 → 통관부호 불일치·없음 → 발주확인 전 → 타오바오 구매 없음 (여기까지 할 일)
//   → 판매처 발송 전 (기다림) → 입고 전 (기다림) → 집운 기록 없음 (할 일: 집운 결제)
//   → 집운 결제됨·출고 전 (기다림) → 출고됨·국내 송장 없음 (기다림 — 30분 점검이 송장 찾으면 자동 발송처리)
//   → (자사몰) 배송 완료 표시 (할 일) → 배송 중 (할 일 없음, 택배사·송장)
// 집운 결제는 사용자가 앱이나 PC 에서 직접 한다. 점검 루틴은 결제된 집운을 기록하고 국내 송장이 나오면 마켓 발송처리만 한다.
//
// 목록에는 구매·집운 기록이 없어서 BE 가 주는 progress 로 판단한다
//   progress = { step 0 구매 · 1 판매처 발송 · 2 입고(또는 집운 기록) · 3 출고(국제 발송), jiyun, tracking,
//                kr_courier, kr_tracking_no } · 기록이 없으면 null
// 상세에서는 purchases · jiyuns 를 넘기면 그걸로 더 정확하게 본다.

export const NEXT = {
  // 내가 할 일
  claim: { label: '클레임 처리', tone: 'danger', group: 'issue', kind: 'todo' },
  pccc: { label: '고객에게 통관부호 확인', tone: 'danger', group: 'issue', kind: 'todo' },
  confirm: { label: '발주확인 보내기', tone: 'primary', group: 'confirm', kind: 'todo' },
  // 구매 기록 — 구매처(타오바오 · 아마존)는 nextAction 이 ' · 아마존' 처럼 붙인다 (2026-12-19 사용자 '그냥 구매 기록, 어디서 샀는지만 보이게')
  purchase: { label: '구매 기록', tone: 'primary', group: 'purchase', kind: 'todo' },
  jiyun: {
    label: '집운 결제하기 — 같은 고객 소포는 한 번에 묶기',
    tone: 'primary',
    group: 'ship',
    kind: 'todo',
  },
  delivered: { label: '배송 완료 표시', tone: 'primary', group: 'delivered', kind: 'todo' },
  // 수입식품 구매대행 수입신고 (2026-11-11) — 집운 출고 · B/L 있음 · 통관 전인데 신고서 없음
  decl: {
    label: '수입신고 내기 — 통관 전에 유니패스',
    tone: 'danger',
    group: 'decl',
    kind: 'todo',
  },
  // 기다리는 중
  // 집운 묶음 (2026-11-11) — 같은 고객 주문 상자가 다 들어와야 집운 결제. 하나만 와도 결제하지 않게
  bundle_wait: {
    label: '묶음 — 나머지 상자 기다리는 중 (다 오면 한 번에 집운 결제)',
    tone: 'neutral',
    group: 'wait_bundle',
    kind: 'wait',
  },
  shipped: { label: '판매처 발송 기다리는 중', tone: 'neutral', group: 'wait_cn', kind: 'wait' },
  arrived: {
    label: '중국 배송 중 — 창고 입고 기다리는 중',
    tone: 'neutral',
    group: 'wait_cn',
    kind: 'wait',
  },
  dispatch: {
    label: '집운 결제 끝 — 창고 출고 기다리는 중',
    tone: 'neutral',
    group: 'wait_ship',
    kind: 'wait',
  },
  tracking: {
    label: '한국으로 배송 중 — 국내 송장 나오면 자동 발송처리',
    tone: 'neutral',
    group: 'wait_ship',
    kind: 'wait',
  },
  // 미국(아마존) 직배송 (2026-12-19) — 판매처 발송 · 창고 입고 · 집운 결제 단계가 없다
  us_ship: { label: '아마존 발송 기다리는 중', tone: 'neutral', group: 'wait_ship', kind: 'wait' },
  us_transit: {
    label: '아마존 배송 중 — 통관 전 수입신고 · 송장 나오면 마켓 발송처리',
    tone: 'neutral',
    group: 'wait_ship',
    kind: 'wait',
  },
  // 할 일 없음
  // group 'domestic' — 홈 › 진행 중에 '국내 배송 중' 묶음으로 보이게 (2026-11-04 사용자 요청)
  shipping: { label: '배송 중 — 할 일 없음', tone: 'neutral', group: 'domestic', kind: 'none' },
  // 고객 도착 뒤 (2026-11-06 사용자 요청) — 마켓이 배송완료로 바꾼 뒤 구매확정(→ 정산)까지 기다림
  decide_wait: {
    label: '배송완료 · 구매확정 대기 중',
    tone: 'success',
    group: 'wait_decide',
    kind: 'wait',
  },
  // 정산 단계 (2026-11-11) — 구매확정 → (쿠팡) 정산 70% → 정산완료. BE order.settle.stage
  decided: { label: '구매확정 · 정산 대기', tone: 'success', group: 'wait_settle', kind: 'wait' },
  settle_70: {
    label: '정산 70% 받음 · 30% 대기',
    tone: 'success',
    group: 'wait_final',
    kind: 'wait',
  },
  // 쿠팡 빠른정산 (2026-12-12) — 시작일 이후 구매확정분은 구매확정 다음 날부터 90% 입금 예상(단정 아님) · 나머지 10%는 마지막 지급일
  settle_90: {
    label: '정산 90% 입금 예상 · 잔액 10% 대기',
    tone: 'success',
    group: 'wait_fast',
    kind: 'wait',
  },
  settled: { label: '정산완료', tone: 'success', group: null, kind: 'none' },
}

// 홈 › 할 일 묶음 — 사람이 실제로 할 것만 (주문 처리 먼저)
export const NEXT_GROUPS = [
  { key: 'issue', label: '클레임 · 통관부호 확인', sub: '고객 연락이 필요한 주문' },
  { key: 'confirm', label: '새 주문 발주확인', sub: '배송지·통관부호 보고 마켓에 확인 보내기' },
  {
    key: 'purchase',
    label: '구매 기록하기',
    sub: '발주확인 끝, 구매기록 없음 (타오바오 · 아마존)',
  },
  { key: 'ship', label: '집운 결제', sub: '창고에 들어온 소포를 고객별로 결제 (앱이나 PC)' },
  {
    key: 'decl',
    label: '수입신고',
    sub: '통관 전에 유니패스 신고 (30분 점검이 냄 · 못 내면 시정명령)',
  },
  { key: 'delivered', label: '자사몰 배송 완료 표시', sub: '고객이 받은 주문을 배송 완료로' },
]

// 홈 › 진행 중 묶음 — 기다리는 것 (사람이 할 일 없음)
export const WAIT_GROUPS = [
  { key: 'wait_cn', label: '중국 안에서 오는 중', sub: '판매처 발송 · 창고 입고 기다리는 중' },
  {
    key: 'wait_bundle',
    label: '집운 묶음 · 나머지 상자 대기',
    sub: '같은 고객 주문 상자가 다 들어오면 그때 한 번에 집운 결제',
  },
  {
    key: 'wait_ship',
    label: '한국으로 오는 중',
    sub: '창고 출고 · 국내 송장 기다리는 중 (송장 나오면 자동 발송처리)',
  },
  { key: 'domestic', label: '국내 배송 중', sub: '국내 택배 송장 넘김 · 고객 도착 기다리는 중' },
  {
    key: 'wait_decide',
    label: '배송완료 · 구매확정 대기',
    sub: '고객이 받음 · 구매확정(자동 포함) 되면 정산',
  },
  {
    key: 'wait_settle',
    label: '구매확정 · 정산 대기',
    sub: '정산 예정일에 들어옴 (쿠팡 빠른정산은 구매확정 다음 날부터 90% 입금 예상)',
  },
  {
    key: 'wait_fast',
    label: '쿠팡 정산 90% 입금 예상 · 잔액 10% 대기',
    sub: '90%는 구매확정 다음 날 입금 예상(쿠팡 API 로 확인 불가) · 나머지 10%는 마지막 지급일에 들어옴',
  },
  {
    key: 'wait_final',
    label: '쿠팡 30% 유보 대기',
    sub: '70%는 받음 · 나머지 30% 지급예정일에 들어옴',
  },
]

// 완료 주문의 정산 단계 (배송완료 · 구매확정 · 70% · 90% · 완료, 서로 겹치지 않음) — 주문 › 완료 탭 걸러보기 · 홈 받을 돈 (2026-11-11)
export const SETTLE_STAGES = [
  { key: 'delivered', label: '배송완료', sub: '구매확정 대기' },
  { key: 'decided', label: '구매확정', sub: '정산 대기' },
  { key: 'paid70', label: '정산 70%', sub: '쿠팡 주정산 · 30% 대기' },
  { key: 'paid90', label: '정산 90%', sub: '쿠팡 빠른정산 · 90% 입금 예상 · 잔액 10% 대기' },
  { key: 'paid', label: '정산완료', sub: '끝' },
]
const md = (iso) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')

// '90% 입금 예상 12/11 · 잔액 10% 정산 예정 2/1' (단정하지 않고 예상으로)
export function fastText(o) {
  const f = o?.settle?.fast90
  if (!f || f.state === 'settled') return ''
  return `90% 입금 예상 ${md(f.expectedOn)}${f.balanceDueOn ? ` · 잔액 10% 정산 예정 ${md(f.balanceDueOn)}` : ''}`
}
// 받을(남은) 정산 — 70% 받은 쿠팡은 30%만
export function settleRemain(o) {
  const amt = o?.settle?.amount ?? o?.amount?.settlement ?? 0
  if (o?.settle?.stage === 'paid') return 0
  if (o?.settle?.stage === 'paid70') return Math.round(amt * 0.3)
  if (o?.settle?.stage === 'paid90')
    return o.settle.fast90?.balance ?? amt - Math.floor((amt * 90) / 100)
  return amt
}
export function settleText(o) {
  const s = o?.settle
  if (!s) return ''
  const fast = fastText(o) // 쿠팡 빠른정산 90% 입금 예상 · 잔액 (부가 문구)
  if (s.stage === 'decided') {
    // 빠른정산이 붙은 쿠팡은 정산 예정일 대신 '90% 입금 예상 · 잔액 10% 정산 예정'
    if (fast) return fast
    return s.dueOn ? `${md(s.dueOn)} 정산 예정` : ''
  }
  if (s.stage === 'paid90') return fast
  if (s.stage === 'paid70') return s.finalOn ? `30% ${md(s.finalOn)} 예정` : ''
  if (s.stage === 'paid') return s.paidOn ? `${md(s.paidOn)} 받음` : ''
  return ''
}

// 마켓이 구매확정으로 본 주문 — 네이버 PURCHASE_DECIDED · 쿠팡은 상태가 배송완료에서 멈추므로
//   매출내역(구매확정 뒤 생김)의 실제 정산액이 붙었는지로 본다
export const isPurchaseDecided = (order) =>
  order?.marketStatus === 'PURCHASE_DECIDED' || !!order?.amount?.actual || !!order?.settlementDate

// 국내 택배 — '우체국택배 1234…' (없으면 '')
export function trackingText(order, { jiyuns } = {}) {
  let courier, no
  const j = jiyuns?.find((x) => x.status !== 'cancelled' && x.krTrackingNo)
  if (j) {
    courier = j.krCourierName || KR_COURIERS[j.krCourier] || j.krCourier
    no = j.krTrackingNo
  } else {
    // 집운 송장이 없으면 서버 progress (미국 구매의 국내 송장 포함, 2026-12-19)
    courier = KR_COURIERS[order?.progress?.kr_courier] || order?.progress?.kr_courier
    no = order?.progress?.kr_tracking_no
  }
  return no ? `${courier || '택배'} ${no}` : ''
}

// 진행 상태 — { confirmed, purchase, shipped, arrived, jiyun, dispatched, tracking, us? }
//   us = 미국 구매(아마존) 상태 ordered · shipped · delivered (usPurchases 또는 목록 progress.us, 2026-12-19)
export function orderState(order, { purchases, jiyuns, usPurchases } = {}) {
  const st = { confirmed: !!order.confirmed }
  const usLive = (usPurchases || []).filter((u) => u.status !== 'cancelled')
  const us = usLive.length
    ? ['delivered', 'shipped', 'ordered'].find((s) => usLive.some((u) => u.status === s)) ||
      'ordered'
    : order.progress?.us
  if (us && !(jiyuns || []).some((j) => j.status !== 'cancelled')) {
    st.us = us
    st.purchase = true
    st.shipped = us !== 'ordered'
    st.tracking = !!order.progress?.tracking
    return st
  }
  if (purchases) {
    const live = purchases.filter((p) => p.cnStatus !== 'cancelled')
    st.purchase = live.length > 0
    st.shipped = st.purchase && live.every((p) => ['shipped', 'arrived'].includes(p.cnStatus))
    st.arrived = st.purchase && live.every((p) => p.cnStatus === 'arrived')
  } else {
    const p = order.progress
    st.purchase = !!p
    st.shipped = !!p && p.step >= 1
    st.arrived = !!p && (p.step >= 2 || !!p.jiyun)
  }
  if (jiyuns) {
    const live = jiyuns.filter((j) => j.status !== 'cancelled')
    st.jiyun = live.length > 0
    // 창고에 들어온 소포 중 어느 집운에도 안 묶인 것 (상자를 나눠 보낸 주문의 두 번째 상자) (2026-11-11)
    if (purchases && st.jiyun) {
      const paid = new Set(
        live.flatMap((j) => j.packages || []).map((x) => String(x).trim().toUpperCase()),
      )
      st.jiyunPending = purchases.some(
        (p) =>
          p.cnStatus === 'arrived' &&
          p.cnTrackingNo &&
          !paid.has(p.cnTrackingNo.trim().toUpperCase()),
      )
    }
    st.dispatched = live.some((j) => j.status === 'dispatched')
    st.tracking = live.some((j) => !!j.krTrackingNo)
  } else {
    const p = order.progress
    st.jiyun = !!p?.jiyun
    st.jiyunPending = !!p?.jiyun_pending
    st.dispatched = !!p && p.step >= 3
    st.tracking = !!p?.tracking
  }
  // 집운 기록이 있으면 창고까지는 왔다고 본다 (입고 표시를 빠뜨려도 다음 할 일이 뒤로 가지 않게)
  if (st.jiyun) st.arrived = st.shipped = st.purchase = true
  return st
}

// 지금 상태 — { key, label, tone, group, kind, info? } · 끝났거나 취소면 null
//   info = 배송 중일 때 택배사 · 송장 번호
export function nextAction(order, extra) {
  if (!order || order.stage === 'cancelled') return null
  const pick = (key) => ({ key, ...NEXT[key] })
  if (order.claimType) return pick('claim')
  if (order.stage === 'done') {
    const st = order.settle?.stage
    if (st === 'paid') return { ...pick('settled'), info: settleText(order) }
    if (st === 'paid70') return { ...pick('settle_70'), info: settleText(order) }
    if (st === 'paid90') return { ...pick('settle_90'), info: settleText(order) }
    if (st === 'decided' || (!st && isPurchaseDecided(order)))
      return { ...pick('decided'), info: settleText(order) }
    return pick('decide_wait')
  }
  if (['mismatch', 'missing'].includes(order.pcccStatus)) return pick('pccc')
  if (!order.confirmed) return pick('confirm')
  const st = orderState(order, extra)
  // 구매 기록 · 구매처 (2026-12-19) — 상세는 sourcing, 목록 · 홈은 주문의 sourcePlatform. 모르면 타오바오
  if (st.us) {
    // 발송돼 운송장(B/L)이 있고 통관 전인데 수입신고가 없으면 할 일 (서버 progress.decl_missing, 2026-12-19)
    if (order.progress?.decl_missing) return pick('decl')
    if (st.tracking) return { ...pick('shipping'), info: trackingText(order, extra) }
    return pick(st.us === 'ordered' ? 'us_ship' : 'us_transit')
  }
  if (!st.purchase) {
    const pf = extra?.sourcePlatform || order.sourcePlatform || 'taobao'
    return { ...pick('purchase'), label: `구매 기록 · ${platformName(pf)}` }
  }
  if (!st.shipped) return pick('shipped')
  if (!st.arrived) return pick('arrived')
  // 묶음이면 묶음 상자가 전부 입고돼야 집운 결제 (2026-11-11)
  const b = order.progress?.bundle
  if (!st.jiyun && b && !b.sent && !b.ready)
    return { ...pick('bundle_wait'), info: `입고 ${b.arrived}/${b.total} · ${b.codes.join(', ')}` }
  if (!st.jiyun || st.jiyunPending)
    return b && !st.jiyun
      ? { ...pick('jiyun'), info: `묶음 ${b.size}건 · ${b.codes.join(', ')}` }
      : pick('jiyun')
  if (order.progress?.decl_missing) return pick('decl')
  if (!st.dispatched && !st.tracking) return pick('dispatch')
  if (!st.tracking) return pick('tracking')
  const info = trackingText(order, extra)
  // 자사몰 배송 완료는 택배 조회가 배달완료면 서버가 자동 표시 (2026-11-29 사용자 '쿠팡 네이버처럼') → 할 일 아님, 배송 중으로
  return { ...pick('shipping'), info }
}

// 상세 위 진행 6칸 — 접수 · 발주확인 · 구매 · 창고 · 국제 · 배송. 반환: 끝난 칸 수(0~6)
export const STEPS6 = ['접수', '발주확인', '구매', '창고', '국제', '배송']
// 미국(아마존) 직배송 — 창고 · 집운 국제 발송 대신 아마존 발송 · 통관 (2026-12-19)
export const STEPS6_US = ['접수', '발주확인', '구매', '발송', '통관', '배송']
export function stepsDone(order, extra) {
  if (!order) return 0
  if (order.stage === 'done') return 6
  const st = orderState(order, extra)
  if (st.us) return !st.confirmed ? 1 : st.tracking ? 6 : st.shipped ? 4 : 3
  let n = 1
  if (st.confirmed) n = 2
  if (n === 2 && st.purchase) n = 3
  if (n === 3 && st.arrived) n = 4
  if (n === 4 && st.dispatched) n = 5
  if (n === 5 && st.tracking) n = 6
  return n
}

// 자동 구매확정 예정일 (2026-11-16) — BE order.auto_decide { state, delivered_on, due_on, d_day, source, decided_on, extendable }
//   목록 · 금액 섹션에서 '자동 확정 11/24 (D-8)' / '예정일 지남' / '확정됨 11/16'. 네이버는 구매자가 연장하면 1회 10일씩 늦어질 수 있음
export function autoDecideText(ad) {
  if (!ad) return null
  if (ad.state === 'decided')
    return { text: ad.decided_on ? `구매확정 ${md(ad.decided_on)}` : '구매확정됨', tone: 'success' }
  if (ad.state === 'unknown') return { text: '자동 확정일 모름 (배송완료일 없음)', tone: 'weak' }
  const d = ad.d_day === 0 ? 'D-day' : ad.d_day > 0 ? `D-${ad.d_day}` : `D+${-ad.d_day}`
  const title = `배송완료 ${md(ad.delivered_on)} (${ad.source}) + ${ad.extendable ? '8일 · 구매자가 연장하면 1회 10일씩 늦어질 수 있어요' : '7일'}`
  if (ad.state === 'overdue')
    return { text: `자동 확정 예정일 지남 (${md(ad.due_on)}, ${d})`, tone: 'warning', title }
  return { text: `자동 확정 ${md(ad.due_on)} (${d})`, tone: 'info', title }
}
