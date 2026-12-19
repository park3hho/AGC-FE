// 주문 — 마켓 · 통관부호 검증 상태 · 추적 기록 이름

export const MARKETS = {
  naver: { label: '네이버', short: 'N' },
  coupang: { label: '쿠팡', short: 'C' },
  shop: { label: '자사몰', short: 'S' }, // eidofood.com (2026-10-29) — 발주확인 = 고객 즉시 취소 막힘, 배송 완료는 사람이 표시
  // 2026-12-15 — 주문 수집 · 발주확인 · 발송처리 자동 (BE ELEVENST_ORDER_WRITE 기본 켬, a4bcce9).
  //   note = 아직 확정 전인 점 (첫 실주문에서 응답 칸이 어긋나면 BE 가 발주확인을 멈추고 알림). 확정되면 note 를 지운다
  '11st': { label: '11번가', short: '11', note: '첫 실주문에서 응답 칸 검증 뒤 확정' },
}

// 주문 수집 표시 순서 (아래 바 · 주문 접수 안내, 2026-12-15 사용자: 11번가도 5분마다 수집 표시)
export const COLLECT_MARKETS = ['coupang', 'naver', 'shop', '11st']
export const COLLECT_LABELS = COLLECT_MARKETS.map((k) => MARKETS[k].label).join('·')
// 점검이 발주확인 · 발송처리를 자동으로 하는 마켓 (자사몰은 마켓 발송처리 없음).
//   autoSync: false 를 넣으면 그 마켓은 자동 안내에서 빠지고 marketNote 가 '수집만'으로 바뀐다
export const AUTO_SHIP_MARKETS = ['coupang', 'naver', '11st'].filter(
  (k) => MARKETS[k].autoSync !== false,
)
export const AUTO_SHIP_LABELS = AUTO_SHIP_MARKETS.map((k) => MARKETS[k].label).join('·')
// 마켓별 자동 처리 안내 (명사형) — 확정 전 · 꺼진 마켓만 문구, 나머지는 ''
export const marketNote = (market) => {
  const m = MARKETS[market]
  if (!m) return ''
  if (m.autoSync === false)
    return `${m.label}는 수집만 · 발주확인·발송처리는 판매자 센터에서 직접 처리`
  if (m.note) return `${m.label} 발주확인·발송처리 자동 (${m.note})`
  return ''
}

// 11번가 택배사 코드가 있는 국내 택배 (BE core/shipping_config COURIERS codes['11번가'] 와 같게, 2026-12-15)
//   투데이(TODAY) = 00121 (셀러오피스 송장 일괄등록 택배사 코드표 확인, BE fbb918e)
export const ST_COURIERS = ['CJGLS', 'HANJIN', 'LOTTE', 'EPOST', 'KGB', 'TODAY']

export const PCCC_STATUS = {
  ok: { label: '통관부호 일치', short: '일치', tone: 'success' },
  mismatch: { label: '통관부호 불일치', short: '불일치', tone: 'danger' },
  missing: { label: '검증 못 함', short: '검증 못 함', tone: 'warning' },
  error: { label: '검증 오류', short: '오류', tone: 'warning' },
  pending: { label: '검증 전', short: '검증 전', tone: 'neutral' },
}

export const PCCC_FILTERS = ['all', 'mismatch', 'missing', 'error', 'ok']

// 마켓 원래 상태 → 한국어
export const MARKET_STATUS = {
  PAYMENT_WAITING: '입금 대기',
  PAYED: '결제완료',
  DELIVERING: '배송중',
  DELIVERED: '배송완료',
  PURCHASE_DECIDED: '구매확정',
  CANCELED: '취소',
  RETURNED: '반품',
  EXCHANGED: '교환',
  CANCELED_BY_NOPAYMENT: '미입금 취소',
  ACCEPT: '결제완료',
  INSTRUCT: '상품준비중',
  DEPARTURE: '배송지시',
  FINAL_DELIVERY: '배송완료',
  NONE_TRACKING: '추적 없음',
  // 자사몰 — BE services/order/shop_orders.SHOP_STATUS
  PAID: '결제완료',
  CONFIRMED: '주문 확인',
  CANCELLED: '취소',
}

export const ACTOR = {
  system: { label: '시스템', tone: 'neutral' },
  agent: { label: '에이전트', tone: 'primary' },
  user: { label: '사람', tone: 'warning' },
}

export const VIA = {
  poller: '자동 수집',
  mock: '목업 데이터',
  manual: '수동',
  api_key: 'API 키',
  session: '로그인',
  system: '시스템',
}

export const EVENT_KIND = {
  collected: '수집',
  changed: '변경',
  pccc_check: '통관부호 검증',
  code_issued: '자사 코드 발급',
  bundled: '집운 묶음',
  purchase_created: '구매기록 등록',
  purchase_changed: '구매기록 수정',
  purchase_deleted: '구매기록 삭제',
  jiyun_created: '집운 기록 등록',
  jiyun_changed: '집운 기록 수정',
  jiyun_deleted: '집운 기록 삭제',
  domestic_created: '국내 배송 기록 등록',
  domestic_changed: '국내 배송 기록 수정',
  domestic_deleted: '국내 배송 기록 삭제',
  market_confirmed: '발주확인',
  market_confirm_failed: '발주확인 실패',
  delivered: '배송 완료 표시',
  claim: '클레임',
  stage: '단계 변경',
  dispatch_delayed: '발송지연',
  warehouse_requested: '집운 배송 요청',
  warehouse_dispatched: '집운 출고',
  market_dispatched: '마켓 발송처리',
  customs_status: '통관',
  domestic_status: '국내 배송',
  delivered: '배송완료',
  purchase_decided: '구매확정',
  settled: '정산',
  document_add: '증빙 추가',
  document_delete: '증빙 삭제',
}

// 추적 기록의 큰 단계 · 세부 단계 (data.stage · data.step) — 진행 막대 순서
export const TRACE_STAGE = {
  receive: { label: '접수', tone: 'neutral' },
  process: { label: '처리', tone: 'primary' },
  done: { label: '완료', tone: 'success' },
}

export const TRACE_STEPS = [
  { step: '신규 주문', stage: 'receive' },
  { step: '확인', stage: 'receive' },
  { step: '발주확인', stage: 'receive' },
  { step: '타오바오 구매', stage: 'process' },
  { step: '중국 내 배송', stage: 'process' },
  { step: '배대지 입고', stage: 'process' },
  { step: '국제 발송', stage: 'process' },
  { step: '통관', stage: 'process' },
  { step: '국내 배송', stage: 'process' },
  { step: '도착', stage: 'done' },
  { step: '구매확정 · 정산', stage: 'done' },
]

// 진행 막대 칸에 마우스를 올리면 뜨는 설명 — 이 단계에서 무슨 일이 일어나고 누가 하는지 (2026-11-08)
//   auto: 30분 점검(에이전트)이 알아서 함 · me: 사람이 할 일 · wait: 바깥(판매처·택배·세관)을 기다림
export const TRACE_STEP_HELP = {
  '신규 주문': {
    text: '마켓(쿠팡·네이버·11번가)·자사몰에서 들어온 주문을 AGC가 5분마다 가져옴.',
    who: 'auto',
  },
  확인: {
    text: '받는 사람·통관부호를 관세청에서 확인해요. 틀리면 고객에게 다시 물어봐야 해요.',
    who: 'auto',
  },
  발주확인: {
    text: '마켓에 주문을 받았다고 알려요. 네이버는 해외배송 사유로 발송기한도 늘려요.',
    who: 'auto',
    now: { text: '발주확인을 보내기 전이에요. 30분 점검이 곧 보내요.', who: 'auto' },
  },
  '타오바오 구매': {
    text: '타오바오에서 고객 주소·통관부호로 상품을 샀어요 (알리페이 잔액).',
    who: 'auto',
    now: {
      text: '타오바오 결제를 기다리는 중이에요. 30분 점검이 사요. 알리페이 앱 인증·품절로 막히면 알려 드려요.',
      who: 'auto',
    },
  },
  '중국 내 배송': {
    text: '판매처가 웨이하이 집운 창고로 보냈어요. 보통 2~4일 걸려요.',
    who: 'wait',
    now: { text: '판매처가 발송하길 기다리는 중이에요 (보통 1~2일).', who: 'wait' },
  },
  '배대지 입고': {
    text: '집운 창고에 도착해 무게를 쟀어요.',
    who: 'wait',
    now: {
      text: '판매처가 보낸 소포가 집운 창고로 가는 중이에요. 들어오면 집운비 결제를 알려 드려요.',
      who: 'wait',
    },
  },
  '국제 발송': {
    text: '집운비를 내고 창고에서 나가 배로 한국에 오는 중이에요. 보통 출고 뒤 4~6일.',
    who: 'wait',
    now: {
      text: '창고에 들어와 있어요. 이 고객 소포만 묶어 집운비를 결제해 주세요 (알리페이 잔액).',
      who: 'me',
    },
  },
  통관: {
    text: '한국 항구에서 수입 통관을 했어요.',
    who: 'wait',
    now: {
      text: '배로 한국에 오는 중이거나 항구에서 통관을 기다려요. 붐비면 며칠 늦어질 수 있어요.',
      who: 'wait',
    },
  },
  '국내 배송': {
    text: '국내 택배(투데이·CJ 등) 송장을 마켓에 넣었어요.',
    who: 'auto',
    now: {
      text: '국내 택배 송장이 나오길 기다려요. 조회되면 30분 점검이 마켓에 넣어요.',
      who: 'auto',
    },
  },
  도착: {
    text: '고객이 받았어요 (마켓이 택배 조회로 배송완료 처리).',
    who: 'wait',
    now: { text: '고객에게 배송 중이에요. 받으면 마켓이 알아서 배송완료로 바꿔요.', who: 'wait' },
  },
  '구매확정 · 정산': {
    text: '고객이 구매확정했고 마켓 정산 대상이 됐어요.',
    who: 'wait',
    now: {
      text: '구매확정을 기다려요 (안 하면 배송완료 7~8일 뒤 자동). 그 뒤 마켓이 정산해요.',
      who: 'wait',
    },
  },
}
// 미국(아마존) 직배송 주문의 진행 막대 (2026-12-19) — 중국 내 배송 · 배대지 입고 · 집운 국제 발송이 없다.
//   아마존이 고객 주소·고객 통관부호로 바로 보냄 (playbooks/us-order-fulfillment.md 2절)
export const TRACE_STEPS_US = [
  { step: '신규 주문', stage: 'receive' },
  { step: '확인', stage: 'receive' },
  { step: '발주확인', stage: 'receive' },
  { step: '아마존 구매', stage: 'process' },
  { step: '아마존 배송', stage: 'process' },
  { step: '통관', stage: 'process' },
  { step: '국내 배송', stage: 'process' },
  { step: '도착', stage: 'done' },
  { step: '구매확정 · 정산', stage: 'done' },
]
// 미국 주문 칸 설명 — 같은 이름이면 TRACE_STEP_HELP 대신 이걸 씀다
export const TRACE_STEP_HELP_US = {
  '아마존 구매': {
    text: '아마존에서 고객 주소·고객 통관부호로 샀음 (사업자 카드, 달러 결제). 상품값과 배송비를 한 번에 냄.',
    who: 'auto',
    now: {
      text: '아마존 구매 전. 2시간 점검이 사고 기록(/ops/us-purchases). 카드 인증·금액 초과면 보고.',
      who: 'auto',
    },
  },
  '아마존 배송': {
    text: '아마존이 미국에서 출고해 항공으로 한국에 오는 중. 주문 하나가 여러 상자로 나뉜 수 있음.',
    who: 'wait',
    now: { text: '아마존 출고 대기. 도착 예정일은 금액 탭 구매 줄에 표시.', who: 'wait' },
  },
  통관: {
    text: '한국에서 수입 통관 끝. 통관 전에 수입식품 구매대행 수입신고 필요 (유니패스).',
    who: 'wait',
    now: {
      text: '항공으로 오는 중이거나 통관 대기. B/L(운송장) 나오면 수입신고 먼저.',
      who: 'me',
    },
  },
  '국내 배송': {
    text: '국내 택배 송장을 마켓에 넣음.',
    who: 'me',
    now: {
      text: '송장 대기. 아마존 운송장이 국내 조회되는 번호면 마켓 발송처리 (구매 담당).',
      who: 'me',
    },
  },
}

export const TRACE_WHO = {
  auto: { label: '자동', hint: '30분 점검이 알아서 해요' },
  me: { label: '내가 할 일', hint: '사람이 해야 넘어가요' },
  wait: { label: '기다림', hint: '판매처·택배·세관을 기다려요' },
}

// data.step 이 없는 기록 → 세부 단계
export const KIND_STEP = {
  collected: '신규 주문',
  code_issued: '신규 주문',
  pccc_check: '확인',
  market_confirmed: '발주확인',
  market_confirm_failed: '발주확인',
  dispatch_delayed: '발주확인',
  purchase_created: '타오바오 구매',
  jiyun_created: '국제 발송',
  warehouse_requested: '국제 발송',
  warehouse_dispatched: '국제 발송',
  market_dispatched: '국제 발송',
  customs_status: '통관',
  domestic_status: '국내 배송',
  domestic_created: '국내 배송',
  domestic_changed: '국내 배송',
  domestic_deleted: '국내 배송',
  delivered: '도착',
  purchase_decided: '구매확정 · 정산',
  settled: '구매확정 · 정산',
}

// 기록의 출처 (data.source) — 값이 어디서 왔는지
export const TRACE_SOURCE = {
  naver_api: '네이버 API',
  coupang_api: '쿠팡 API',
  '11st_api': '11번가 API',
  unipass: '관세청 UNI-PASS',
  jiyun: '집운',
  taobao: '타오바오',
  manual: '사람 입력',
  agent: '에이전트',
}

// 관련 번호 (data.refs) 이름
export const TRACE_REF = {
  product_order_id: '상품주문번호',
  taobao_order_no: '타오바오',
  cn_courier: '중국 택배',
  cn_tracking_no: '중국 운송장',
  jiyun_request_no: '집운 요청',
  hbl: 'H B/L',
  kr_courier: '국내 택배',
  kr_tracking_no: '국내 송장',
}

// 주문 목록 단계 탭
export const ORDER_STAGES = [
  { key: 'received', label: '접수' },
  { key: 'processing', label: '처리' },
  { key: 'done', label: '완료' },
  { key: 'cancelled', label: '취소' }, // 취소·반품 완료 — 사유와 함께 (2026-10-27)
  { key: 'all', label: '전체' },
]

// 중국 내 배송 (타오바오 판매처 → 집운 창고) — BE core/purchase_config.CN_STATUS
export const CN_STATUS = {
  ordered: { label: '주문함', hint: '판매처 발송 전', tone: 'neutral' },
  shipped: { label: '판매처 발송', hint: '집운 창고로 가는 중', tone: 'primary' },
  arrived: { label: '창고 입고', hint: '집운 창고에 도착', tone: 'success' },
  problem: { label: '문제', hint: '지연·누락·파손', tone: 'danger' },
  cancelled: { label: '취소·환불', hint: '', tone: 'neutral' },
}

// 중국 택배사 — 입력칸 추천 (목록에 없어도 저장된다)
export const CN_COURIERS = [
  '中通 (ZTO)',
  '圆通 (YTO)',
  '申通 (STO)',
  '韵达 (Yunda)',
  '顺丰 (SF)',
  '极兔 (J&T)',
  '京东 (JD)',
  '邮政 (EMS)',
  '德邦 (Deppon)',
]

// 타오바오 실제 결제 — BE core/purchase_config
export const PAY_METHOD = {
  card: '카드',
  kakaopay: '카카오페이',
  alipay: '알리페이',
  other: '기타',
}
export const PAY_CURRENCY = ['USD', 'KRW', 'CNY']
export const CHARGED_STATUS = {
  none: { label: '미확인', tone: 'warning' },
  approved: { label: '승인 금액', tone: 'primary' },
  settled: { label: '청구 확정', tone: 'success' },
}

// 집운 기록 — BE core/jiyun_config.JIYUN_STATUS
// 국내 배송 기록 상태 — BE core/domestic_config.DOMESTIC_STATUS. problem · cancelled 만 사람이 정하고 나머지는 자동
export const DOMESTIC_STATUS = {
  ready: { label: '송장 나옴', hint: '마켓 발송처리 전', tone: 'warning' },
  dispatched: { label: '발송처리', hint: '마켓에 송장 등록됨', tone: 'primary' },
  delivering: { label: '배송 중', hint: '택배사가 옮기는 중', tone: 'primary' },
  delivered: { label: '배송 완료', hint: '고객이 받음', tone: 'success' },
  problem: { label: '문제', hint: '오배송·분실·반송', tone: 'danger' },
  cancelled: { label: '취소', hint: '', tone: 'neutral' },
}

export const JIYUN_STATUS = {
  requested: { label: '배송 요청', hint: '집운에 배송 요청·배송비 결제', tone: 'primary' },
  dispatched: { label: '집운 출고', hint: '한국으로 출발', tone: 'success' },
  problem: { label: '문제', hint: '지연·누락·파손', tone: 'danger' },
  cancelled: { label: '취소', hint: '', tone: 'neutral' },
}

// 국내 택배사 — BE core/shipping_config.COURIERS (마켓 발송처리 코드)
export const KR_COURIERS = {
  CJGLS: 'CJ대한통운',
  HANJIN: '한진택배',
  LOTTE: '롯데택배',
  EPOST: '우체국택배',
  KGB: '로젠택배',
  TODAY: '투데이', // 타오바오 공식 집운 한국 해운 물량의 국내 배송 (2026-11-03)
}

// 배송 조회 — tracker.delivery 택배사 id (BE COURIERS.tracker 와 같게)
export const KR_TRACKERS = {
  CJGLS: 'kr.cjlogistics',
  HANJIN: 'kr.hanjin',
  LOTTE: 'kr.lotte',
  EPOST: 'kr.epost',
  KGB: 'kr.logen',
  TODAY: 'kr.today',
}
export const trackingUrl = (courier, no) =>
  courier && no && KR_TRACKERS[courier]
    ? `https://tracker.delivery/#/${KR_TRACKERS[courier]}/${encodeURIComponent(no)}`
    : null

export const TRANSPORTS = { sea: '해운', air: '항공' }

// 클레임 종류 (BE order_service.CLAIM_LABEL 과 같게) — 2026-10-27
export const CLAIM_TYPE = {
  CANCEL: '취소',
  ADMIN_CANCEL: '취소(관리자)',
  RETURN: '반품',
  EXCHANGE: '교환',
  STOP_SHIPPING: '출고중지 요청',
  PURCHASE_DECISION_HOLDBACK: '구매확정 보류',
}

// 클레임 한 줄 — 끝난 클레임(주문 단계가 취소)이면 '취소 완료' · '반품 완료', 아니면 '출고중지 요청' 처럼 (2026-10-27)
export const claimLabel = ({ claimType, stage }) => {
  if (!claimType) return ''
  const t = CLAIM_TYPE[claimType] || claimType
  return stage === 'cancelled' && !t.endsWith('요청') ? `${t} 완료` : t
}
