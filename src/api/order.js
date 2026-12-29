import { request } from '@/api/client'

// 주문 접수 API — 스펙: docs/api-contract.md '주문'
// 수취인·통관부호는 BE 가 가린 값만 준다.
const toOrder = (o) => ({
  id: o.id,
  code: o.code || '', // 자사 주문 코드 OR-YYMMDD-XXXX
  market: o.market, // 'naver' | 'coupang'
  lineNo: o.line_no,
  orderNo: o.order_no,
  shipUnitNo: o.ship_unit_no,
  marketStatus: o.market_status,
  confirmed: o.confirmed,
  // 금액 (2026-10-27) — total 판매가(총액) · discount 할인 · discountMarket 마켓 부담 · discountSeller 판매자 부담(우리 몫이 깎임)
  //   · paid 고객 결제 · fee 수수료(feeDetail · feeRate) · settlement 정산 예정 · estimated(수수료율로 추정) · actual(마켓 실제 정산액)
  amount: o.amount
    ? {
        total: o.amount.total,
        discount: o.amount.discount,
        discountMarket: o.amount.discount_market,
        discountSeller: o.amount.discount_seller,
        paid: o.amount.paid,
        fee: o.amount.fee,
        feeDetail: o.amount.fee_detail || [],
        feeRate: o.amount.fee_rate,
        settlement: o.amount.settlement,
        estimated: !!o.amount.estimated,
        actual: !!o.amount.actual,
      }
    : null,
  settlementDate: o.settlement_date || null,
  // 정산 단계 (완료 주문만, 2026-11-11) — stage: delivered(구매확정 대기) · decided(정산 대기) · paid70(쿠팡 30% 유보 대기) · paid90(쿠팡 빠른정산 90% 입금 예상 · 잔액 10% 대기) · paid
  settle: o.settle
    ? {
        stage: o.settle.stage,
        recognizedOn: o.settle.recognized_on,
        dueOn: o.settle.due_on,
        finalOn: o.settle.final_on,
        paidOn: o.settle.paid_on,
        amount: o.settle.amount,
        // 쿠팡 빠른정산 90% (예상, 2026-12-12) — state: scheduled(구매확정 당일 · 입금 예정) · received(90% 입금 예상 · 잔액 대기) · settled(끝)
        fast90: o.settle.fast90
          ? {
              amount: o.settle.fast90.amount,
              expectedOn: o.settle.fast90.expected_on,
              state: o.settle.fast90.state,
              balance: o.settle.fast90.balance,
              balanceDueOn: o.settle.fast90.balance_due_on,
              estimated: !!o.settle.fast90.estimated,
            }
          : null,
      }
    : null,
  // 처리 단계 진행 위치 (목록만) — { step 0~3, label '타오바오 구매'·'판매처 발송'·'집운 입고'·'국제 발송', total 4 } · 없으면 null
  progress: o.progress || null,
  sourceCountry: o.source_country || '', // 구매 국가 · 플랫폼 (목록 · 홈, 2026-12-19) — 비면 모름(타오바오로 봄)
  sourcePlatform: o.source_platform || '',
  autoDecide: o.auto_decide || null, // 자동 구매확정 예정일 (2026-11-16)
  claimType: o.claim_type || null, // 클레임 (CANCEL · RETURN · EXCHANGE · STOP_SHIPPING …) · 없으면 null
  claimStatus: o.claim_status || null,
  claimAt: o.claim_at || null,
  claimReason: o.claim_reason || '', // 사람이 읽는 사유 — 예: 판매자 취소 · 재고연동오류
  memoManual: o.memo_manual || '', // 비고 · 직접 기입 (2026-12-19)
  pcccInput: o.pccc_input ?? 0, // 통관부호 기입 방식 — 0 기입안됨 · 1 Auto · 2 Manual (2026-12-19)
  memoAuto: (o.memo_auto || []).map((m) => ({ key: m.key, text: m.text, at: m.at, by: m.by })), // 비고 · 자동 기입
  stage: o.stage,
  orderedAt: o.ordered_at,
  paidAt: o.paid_at,
  shipDueAt: o.ship_due_at,
  productName: o.product_name,
  optionName: o.option_name || '',
  sellerCode: o.seller_code || '',
  quantity: o.quantity,
  unitPrice: o.unit_price,
  totalPrice: o.total_price,
  receiver: o.receiver, // { name, phone(통관용), contact_phone(쇼핑몰 연락처), zip, address, pccc } — 가린 값
  pcccStatus: o.pccc_status, // 'ok' | 'mismatch' | 'missing' | 'error' | 'pending'
  pcccMessage: o.pccc_message || '',
  pcccCheckedAt: o.pccc_checked_at,
  pcccValidTo: o.pccc_valid_to,
  lastSyncedAt: o.last_synced_at,
})

const toRun = (r) =>
  r && {
    id: r.id,
    market: r.market,
    trigger: r.trigger, // 'manual' | 'poller'
    rangeFrom: r.range_from,
    rangeTo: r.range_to,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    fetched: r.fetched,
    created: r.created,
    changed: r.changed,
    checked: r.checked,
    ok: r.ok,
    error: r.error || '',
  }

const toEvent = (e) => ({
  id: e.id,
  at: e.at,
  actorType: e.actor_type, // 'system' | 'agent' | 'user'
  actorName: e.actor_name || '',
  via: e.via,
  kind: e.kind,
  summary: e.summary,
  data: e.data || {},
  syncRunId: e.sync_run_id,
})

export const getOrders = async ({
  stage = 'received',
  market,
  pccc,
  search, // 자사 코드 · 마켓 주문번호 검색
  page = 1,
  size = 2000, // 단계 전체를 한 번에 — 칩 개수·합계가 앞 200건만 세던 문제 (2026-12-29)
} = {}) => {
  const q = new URLSearchParams({ page, size })
  if (stage) q.set('stage', stage) // 비우면 모든 단계
  if (market) q.set('market', market)
  if (pccc) q.set('pccc', pccc)
  if (search) q.set('q', search)
  const data = await request(`/orders?${q}`, { errorMsg: '주문을 불러오지 못했어요' })
  return {
    items: data.items.map(toOrder),
    total: data.total,
    pcccCounts: data.pccc_counts,
    // 마켓별 마지막 수집 — BE 가 주는 마켓 전부 (naver · coupang · shop · 11st, 2026-12-15)
    lastRuns: Object.fromEntries(
      Object.entries(data.last_runs || {}).map(([k, v]) => [k, toRun(v)]),
    ),
    pollMinutes: data.poll_minutes,
  }
}

export const getOrder = async (id) => {
  const data = await request(`/orders/${id}`, { errorMsg: '주문을 불러오지 못했어요' })
  return toDetail(data)
}

// 상세 전용 수취인 원본 — 타오바오 한국 주소·배송에 쓴다. 통관용 전화와 쇼핑몰 연락처는 따로
const toReceiverFull = (r) =>
  r && {
    name: r.name || '',
    zip: r.zip || '',
    address: r.address || '',
    customsPhone: r.customs_phone || '',
    contactPhone: r.contact_phone || '',
    pccc: r.pccc || '',
  }

const toDetail = (data) => ({
  order: toOrder(data.order),
  events: data.events.map(toEvent),
  raw: data.raw_masked,
  receiverFull: toReceiverFull(data.receiver_full),
  // 타오바오에서 살 것 — 마켓 옵션 = 조사 옵션 × 묶음 수 (판매자 코드 · 마켓 등록 기록으로 찾음). 못 찾으면 null
  sourcing: data.sourcing
    ? {
        productId: data.sourcing.product_id,
        productCode: data.sourcing.product_code,
        productTitle: data.sourcing.product_title || '',
        taobaoUrl: data.sourcing.taobao_url || '',
        sourceCountry: data.sourcing.source_country || 'CN', // 구매 국가 · 플랫폼 (2026-12-13) — 다음 단계 문구 '아마존 구매 기록' 등
        sourcePlatform: data.sourcing.source_platform || 'taobao',
        photoUrl: data.sourcing.photo_url || '', // 주문 상세 '상품 상세' 섹션 (2026-11-16)
        marketUrl: data.sourcing.market_url || '',
        purchaseUrl: data.sourcing.purchase_url || '',
        // 대체 구매처 (차순위 조사, 2026-12-29) — [{ url, shopName, priceCny }]
        backupLinks: (data.sourcing.backup_links || []).map((b) => ({
          url: b.url,
          shopName: b.shop_name,
          priceCny: b.price_cny,
          priority: b.priority,
        })),
        optionId: data.sourcing.option_id ?? null,
        option1: data.sourcing.option1 || '',
        option2: data.sourcing.option2 || '',
        priceCny: data.sourcing.price_cny ?? null,
        bundleQty: data.sourcing.bundle_qty ?? null,
        taobaoQty: data.sourcing.taobao_qty ?? null, // 주문 수량 × 묶음 수
        matchedBy: data.sourcing.matched_by,
      }
    : null,
})

export const collectOrders = async (markets = ['naver', 'coupang', 'shop', '11st']) => {
  const data = await request('/orders/collect', {
    method: 'POST',
    body: { markets },
    errorMsg: '주문을 가져오지 못했어요',
  })
  return data.runs.map(toRun)
}

export const recheckPccc = async (id) => {
  const data = await request(`/orders/${id}/pccc-check`, {
    method: 'POST',
    errorMsg: '통관부호를 검증하지 못했어요',
  })
  return toDetail(data)
}

// 앱 아래 바 — 마켓별 마지막 수집 + 자동 수집 주기 (가벼운 조회)
export const getCollectStatus = async () => {
  const data = await request('/orders/collect-status', {
    errorMsg: '수집 상태를 불러오지 못했어요',
    authRedirect: false,
  })
  return {
    // 마켓별 마지막 수집 — BE 가 주는 마켓 전부 (naver · coupang · shop · 11st, 2026-12-15)
    lastRuns: Object.fromEntries(
      Object.entries(data.last_runs || {}).map(([k, v]) => [k, toRun(v)]),
    ),
    pollMinutes: data.poll_minutes,
  }
}

// 주문을 가져온 뒤 아래 바가 바로 다시 읽게 알리는 이벤트 이름
export const ORDERS_COLLECTED_EVENT = 'agc:orders-collected'

// 발주확인 — 마켓에 '주문 확인했어요'를 보낸다 (쿠팡 상품준비중 · 네이버 발주 확인). 타오바오 구매 등록 전에 한다.
//   이미 확인된 주문이면 마켓에 다시 보내지 않고 already: true
export const confirmOrder = async (id) => {
  const data = await request(`/orders/${id}/confirm`, {
    method: 'POST',
    errorMsg: '발주확인을 보내지 못했어요',
  })
  return { ...toDetail(data), already: !!data.already }
}

// 11번가 발송처리 — 국내 택배 송장을 11번가에 보낸다 (2026-12-15, 평소엔 2시간 점검이 보냄 · 여기는 수동 예비).
//   courier = KR_COURIERS 키 (투데이는 11번가 코드 미확인이라 안 됨). 같은 배송번호 주문은 BE 가 함께 처리
export const sendInvoice11st = (id, courier, trackingNo) =>
  request(`/orders/${id}/invoice-11st`, {
    method: 'POST',
    body: { courier, tracking_no: trackingNo },
    errorMsg: '11번가 발송처리를 보내지 못했어요',
  })

// 자사몰 주문 배송 완료 표시 — 국내 송장 있는 집운 기록이 있어야. 고객 화면이 배송 완료로 바뀐다
export const markDelivered = async (id) => {
  const data = await request(`/orders/${id}/delivered`, {
    method: 'POST',
    errorMsg: '배송 완료로 표시하지 못했어요',
  })
  return toDetail(data)
}

// 주문 접수 화면 알림 — after(이벤트 id) 뒤 새 주문·새 클레임. after 없이 부르면 기준 id 만
const toUpdate = (u) => ({
  eventId: u.event_id,
  orderId: u.order_id,
  code: u.code,
  market: u.market,
  productName: u.product_name,
  summary: u.summary,
  at: u.at,
  auto: !!u.auto, // 자동 수집으로 들어왔는지
})
export const getOrderUpdates = async (after) => {
  const q = after == null ? '' : `?after=${after}`
  const data = await request(`/orders/updates${q}`, {
    errorMsg: '새 주문 소식을 불러오지 못했어요',
  })
  return {
    lastEventId: data.last_event_id,
    newOrders: data.new_orders.map(toUpdate),
    claims: data.claims.map(toUpdate),
  }
}

// 집운 묶음 바꾸기 (2026-11-11) — key 없음 = 따로 보내기, key = 다른 주문 코드의 묶음에 넣기
export const setOrderBundle = (id, key = null) =>
  request(`/orders/${id}/bundle`, {
    method: 'PATCH',
    body: { key },
    errorMsg: '집운 묶음을 바꾸지 못했어요',
  })

// 자사몰 일부 취소 · 환불 (2026-11-27) — 상품 금액 + 배송비 차액. dry=true 면 금액만
export const shopRefund = (id, qty, dry = true) =>
  request(`/orders/${id}/shop-refund`, {
    method: 'POST',
    body: { qty, dry },
    errorMsg: dry ? '환불 금액을 계산하지 못했어요' : '환불하지 못했어요',
  })

// 비고(직접 기입) 저장 — 자동 기입은 따로라 건드리지 않는다 (2026-12-19)
export const saveOrderMemo = async (id, memoManual) => {
  const data = await request(`/orders/${id}/memo`, {
    method: 'PATCH',
    body: { memo_manual: memoManual },
    errorMsg: '비고를 저장하지 못했어요',
  })
  return toDetail(data)
}
