import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'

import {
  collectOrders,
  confirmOrder,
  markDelivered,
  shopRefund,
  getOrder,
  getOrders,
  getOrderUpdates,
  ORDERS_COLLECTED_EVENT,
  recheckPccc,
} from '@/api/order'
import { getExchangeRate } from '@/api/exchangeRate'
import { getJiyunList } from '@/api/jiyun'
import { getOrderDocuments, uploadOrderDocument } from '@/api/orderDocument'
import { getPurchases } from '@/api/taobaoPurchase'
import BottomSheet, { SheetItem } from '@/components/common/BottomSheet'
import FilterBar from '@/components/common/FilterBar'
import { CopyButton } from '@/components/common/MobileBits'
import PageHeader from '@/components/common/PageHeader'
import Pager from '@/components/common/Pager'
import { useFitRows } from '@/hooks/useFitRows'
import { useDevMode } from '@/hooks/useDevMode'
import { useMobile } from '@/hooks/useMobile'
import {
  autoDecideText,
  nextAction,
  SETTLE_STAGES,
  settleRemain,
  STEPS6,
  stepsDone,
} from '@/utils/nextAction'
import { collectMode, diffLines, eventTitle } from '@/utils/orderEvent'
import Section from '@/components/common/Section'
import DeclLine from '@/pages/importDecl/DeclLine'
import {
  ACTOR,
  CLAIM_TYPE,
  claimLabel,
  CN_STATUS,
  MARKET_STATUS,
  MARKETS,
  KIND_STEP,
  ORDER_STAGES,
  PCCC_FILTERS,
  TRACE_REF,
  TRACE_SOURCE,
  TRACE_STAGE,
  TRACE_STEPS,
  TRACE_STEP_HELP,
  TRACE_WHO,
  PCCC_STATUS,
  VIA,
} from '@/constants/orderConst'
import { formatWon } from '@/utils/pricing'
import OrderMoney from './OrderMoney'
import OrderProduct from './OrderProduct'
import styles from './Orders.module.css'

// 'YYYY-MM-DD HH:mm' (KST)
const kst = (iso) =>
  iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16) : '-'
const kstTime = (iso) => (iso ? kst(iso).slice(5) : '-')

const md = (iso) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')

// 목록 줄 상태 — 한 줄 짧게 (2026-12-13 개편: 긴 정산 문구 · '일치' 반복 제거, 통관부호는 문제 있을 때만)
//   → { tone, text, sub, subBad }
function rowStatus(it) {
  const warn = it.pcccStatus !== 'ok' ? PCCC_STATUS[it.pcccStatus]?.label : null
  if (it.claimType && it.stage === 'cancelled')
    return { tone: 'danger', text: claimLabel(it), sub: it.claimReason || '사유 없음' }
  if (it.claimType)
    return {
      tone: 'danger',
      text: claimLabel(it),
      sub: warn || MARKET_STATUS[it.marketStatus] || it.marketStatus,
      subBad: !!warn,
    }
  let r
  if (it.stage === 'processing' && it.progress) {
    r = {
      tone: 'primary',
      text: `${it.progress.step + 1}/${it.progress.total} ${it.progress.label}`,
    }
  } else if (it.stage === 'done') {
    const st = it.settle?.stage
    const f = it.settle?.fast90
    if (st === 'delivered') {
      const ad = autoDecideText(it.autoDecide)
      r = { tone: 'primary', text: '배송완료', sub: ad ? ad.text : '구매확정 대기' }
    } else if (st === 'decided') {
      r = {
        tone: 'success',
        text: '구매확정',
        sub:
          f && f.state !== 'settled'
            ? `90% 입금 예상 ${md(f.expectedOn)}`
            : it.settle.dueOn
              ? `정산 ${md(it.settle.dueOn)} 예정`
              : '',
      }
    } else if (st === 'paid70') {
      r = {
        tone: 'success',
        text: '정산 70%',
        sub: it.settle.finalOn ? `30% ${md(it.settle.finalOn)} 예정` : '',
      }
    } else if (st === 'paid90') {
      r = {
        tone: 'success',
        text: '정산 90%',
        sub: f?.balanceDueOn ? `잔액 ${md(f.balanceDueOn)} 예정` : '잔액 대기',
      }
    } else if (st === 'paid') {
      r = {
        tone: 'neutral',
        text: '정산완료',
        sub: it.settle.paidOn ? `${md(it.settle.paidOn)} 받음` : '',
      }
    } else {
      r = { tone: 'success', text: nextAction(it)?.label || '완료' }
    }
  } else {
    r = {
      tone: it.confirmed ? 'success' : 'warning',
      text: MARKET_STATUS[it.marketStatus] || it.marketStatus,
      sub: it.confirmed ? '발주확인됨' : '발주확인 전',
    }
  }
  return warn ? { ...r, sub: warn, subBad: true } : r
}

function MarketMark({
  market, // 'naver' | 'coupang'
}) {
  return (
    <span className={`${styles.mark} ${styles[market]}`} title={MARKETS[market].label}>
      {MARKETS[market].short}
    </span>
  )
}

// 상태 표시 — 색 점 + 글자 (DESIGN.md §4.2-9: 둥근 배지 대신)
// 값 + 복사 버튼 (타오바오 한국 주소에 그대로 붙여넣기용)
function CopyValue({
  value, // string: 보여줄 값 (빈 값이면 '없음')
  label, // string?: 값 뒤 보조 글자
}) {
  const [done, setDone] = useState(false)
  if (!value) return <span className={styles.weak}>없음</span>
  const copy = async () => {
    await navigator.clipboard.writeText(value)
    setDone(true)
    setTimeout(() => setDone(false), 1200)
  }
  return (
    <span className={styles.copyVal}>
      <span>{value}</span>
      {label && <span className={styles.weak}>{label}</span>}
      <button type="button" className="btn-text" onClick={copy}>
        {done ? '복사됨' : '복사'}
      </button>
    </span>
  )
}

const fmtPhone = (v) =>
  !v
    ? ''
    : v.length === 11
      ? `${v.slice(0, 3)}-${v.slice(3, 7)}-${v.slice(7)}`
      : v.length === 12
        ? `${v.slice(0, 4)}-${v.slice(4, 8)}-${v.slice(8)}`
        : v

function StatusDot({
  tone = 'neutral', // 'success' | 'warning' | 'danger' | 'primary' | 'neutral'
  weak, // boolean?: 글자는 연하게 (점만 색)
  children,
}) {
  return (
    <span className={`${styles.dotText} ${styles['dot_' + tone]} ${weak ? styles.dotWeak : ''}`}>
      {children}
    </span>
  )
}

// 기록의 세부 단계 — data.step 이 있으면 그것, 없으면 종류로 (타오바오 구매 수정은 바뀐 중국 배송 상태로)
const stepOf = (e) => {
  const d = e.data || {}
  if (d.step) return d.step
  if (e.kind === 'pccc_check') return d.result?.status === 'ok' ? '확인' : null
  // 마켓에서 발주확인된 걸 수집으로 알게 된 경우 (AGC 버튼으로 보낸 게 아님) — 주문 변경의 발주확인 false→true
  if (e.kind === 'changed') return d.diff?.confirmed?.[1] === true ? '발주확인' : null
  if (e.kind === 'purchase_changed') {
    const to = d.changes?.cn_status?.to
    return to === 'shipped' ? '중국 내 배송' : to === 'arrived' ? '배대지 입고' : null
  }
  return KIND_STEP[e.kind] || null
}
const occurredOf = (e) => e.data?.occurred_at || e.at

// 지워졌거나 취소된 타오바오 구매·집운 기록 — 그 기록의 이벤트는 진행 막대에서 뺀다 (2026-10-31)
// 집운을 취소하고 다시 보낸 주문에서 옛 집운 등록이 '국제 발송' 칸을 계속 채워 칸 사이가 비던 문제.
// 기록 자체(아래 추적 기록 줄)는 그대로 남긴다 — 막대만 살아 있는 기록 기준.
function deadRecords(events) {
  const purchase = new Set()
  const jiyun = new Set()
  for (const e of events) {
    const d = e.data || {}
    if (e.kind === 'purchase_deleted' && d.purchase_id) purchase.add(d.purchase_id)
    if (e.kind === 'jiyun_deleted' && d.jiyun_id) jiyun.add(d.jiyun_id)
    if (e.kind === 'purchase_changed' && d.changes?.cn_status?.to === 'cancelled')
      purchase.add(d.purchase_id)
    if (e.kind === 'jiyun_changed' && d.changes?.status?.to === 'cancelled') jiyun.add(d.jiyun_id)
  }
  return (e) => {
    const d = e.data || {}
    return (d.purchase_id && purchase.has(d.purchase_id)) || (d.jiyun_id && jiyun.has(d.jiyun_id))
  }
}

// 타오바오 구매 쪽 세부 단계 — 누르면 구매 기록(추가·수정) 화면으로
const PURCHASE_STEPS = ['타오바오 구매', '중국 내 배송', '배대지 입고']

// 진행 막대 칸 설명 (마우스 올리면 바로) — 단계 · 상태 · 무슨 일인지 · 누가 하는지 · 최근 기록
const TIP_STATE = {
  done: { label: '완료', tone: 'success' },
  now: { label: '지금 이 단계', tone: 'primary' },
  skip: { label: '지나감 (기록 없음)', tone: 'neutral' },
  todo: { label: '아직', tone: 'neutral' },
}
function StepTip({ x, y, step, state, at, lastEvent, clickable }) {
  const base = TRACE_STEP_HELP[step.step]
  // 지금 이 단계(아직 안 일어남) = 이 단계를 기다리는 중 — 설명·누가 하는지가 다르다
  const help = state === 'now' || state === 'todo' ? base?.now || base : base
  const who = help && TRACE_WHO[help.who]
  const st = TIP_STATE[state]
  const left = Math.min(Math.max(x, 170), window.innerWidth - 170)
  return (
    <div className={styles.stepTip} style={{ left, top: y + 8 }} role="tooltip">
      <div className={styles.stepTipHead}>
        <span className={styles.stepTipStage}>{TRACE_STAGE[step.stage].label}</span>
        <b>{step.step}</b>
        <span className={styles.stepTipState} data-tone={st.tone}>
          {st.label}
          {at ? ` · ${kst(at).slice(5, 16)}` : ''}
        </span>
      </div>
      {help && <p className={styles.stepTipText}>{help.text}</p>}
      {who && (
        <p className={styles.stepTipWho} data-who={help.who}>
          {who.label} — {who.hint}
        </p>
      )}
      {lastEvent && (
        <p className={styles.stepTipLast}>
          최근 기록 · {kst(occurredOf(lastEvent)).slice(5, 16)} ·{' '}
          {lastEvent.summary || eventTitle(lastEvent)}
        </p>
      )}
      {state === 'skip' && (
        <p className={styles.stepTipLast}>뒤 단계가 기록돼서 지나간 것으로 봐요.</p>
      )}
      {clickable && <p className={styles.stepTipClick}>눌러서 기록 열기</p>}
    </div>
  )
}

// 추적 기록 위 진행 막대 — 세부 단계 11칸, 단계마다 처음 일어난 날. 타오바오 구매 칸은 눌러서 기록
function TraceProgress({
  events, // Array: 주문 기록
  onPurchase, // function?: 타오바오 구매기록 열기 (없으면 누를 수 없음)
  hasPurchase, // boolean: 이미 기록한 타오바오 구매가 있는지
  onJiyun, // function?: 집운 기록 열기 — 국제 발송 칸
  hasJiyun, // boolean: 이미 적은 집운 기록이 있는지
}) {
  const first = {}
  const last = {} // 단계마다 가장 최근 기록 — 마우스 올렸을 때 '최근 기록'으로 보여 준다
  const isDead = deadRecords(events)
  for (const e of events) {
    if (isDead(e)) continue
    const s = stepOf(e)
    if (!s) continue
    const t = occurredOf(e)
    if (!first[s] || t < first[s]) first[s] = t
    if (!last[s] || t > occurredOf(last[s])) last[s] = e
  }
  // 칸 설명 — 마우스를 올리거나 키보드로 고르면 바로 뜬다 (title 기본 툴팁은 늦고 작아서, 2026-11-08)
  const [tip, setTip] = useState(null) // { i, x, y }
  const showTip = (i) => (ev) => {
    const r = ev.currentTarget.getBoundingClientRect()
    setTip({ i, x: r.left + r.width / 2, y: r.bottom })
  }
  const hideTip = () => setTip(null)
  const lastDone = TRACE_STEPS.reduce((n, x, i) => (first[x.step] ? i : n), -1)
  const now = TRACE_STEPS[lastDone + 1]
  const done = TRACE_STEPS[lastDone]
  const start = first[TRACE_STEPS[0].step]
  const days =
    done && start ? Math.round((new Date(first[done.step]) - new Date(start)) / 86400000) : null
  const nowIsPurchase = now && PURCHASE_STEPS.includes(now.step)
  return (
    <div className={styles.progress} aria-label="진행 단계">
      <ol className={styles.pBar}>
        {TRACE_STEPS.map((x, i) => {
          // 뒤 단계가 기록됐는데 이 칸만 기록이 없으면 '지나감(기록 없음)' — 빈칸으로 두지 않는다
          const skipped = !first[x.step] && i < lastDone
          const cls = `${styles.pSeg} ${
            first[x.step]
              ? styles.pDone
              : skipped
                ? styles.pSkip
                : i === lastDone + 1
                  ? styles.pNow
                  : ''
          } ${i > 0 && TRACE_STEPS[i - 1].stage !== x.stage ? styles.pGap : ''}`
          const title = `${TRACE_STAGE[x.stage].label} › ${x.step}${
            first[x.step]
              ? ` · ${kst(first[x.step])}`
              : skipped
                ? ' · 기록 없음 (뒤 단계가 있어 지나간 것으로 봐요)'
                : ''
          }`
          // 타오바오 구매 쪽 칸 → 타오바오 구매기록, 국제 발송 칸 → 집운 기록
          const go = PURCHASE_STEPS.includes(x.step)
            ? onPurchase
            : x.step === '국제 발송'
              ? onJiyun
              : null
          const goName = PURCHASE_STEPS.includes(x.step) ? '타오바오 구매기록' : '집운 기록'
          const hover = { onMouseEnter: showTip(i), onMouseLeave: hideTip }
          return go ? (
            <li key={x.step} className={cls} {...hover}>
              <button
                type="button"
                className={styles.pBtn}
                aria-label={`${title} — 눌러서 ${goName}`}
                onClick={go}
                onFocus={showTip(i)}
                onBlur={hideTip}
              />
            </li>
          ) : (
            <li key={x.step} className={cls} aria-label={title} {...hover} />
          )
        })}
      </ol>
      {tip &&
        createPortal(
          <StepTip
            x={tip.x}
            y={tip.y}
            step={TRACE_STEPS[tip.i]}
            state={
              first[TRACE_STEPS[tip.i].step]
                ? 'done'
                : tip.i < lastDone
                  ? 'skip'
                  : tip.i === lastDone + 1
                    ? 'now'
                    : 'todo'
            }
            at={first[TRACE_STEPS[tip.i].step]}
            lastEvent={last[TRACE_STEPS[tip.i].step]}
            clickable={
              (PURCHASE_STEPS.includes(TRACE_STEPS[tip.i].step) && !!onPurchase) ||
              (TRACE_STEPS[tip.i].step === '국제 발송' && !!onJiyun)
            }
          />,
          document.body,
        )}
      <div className={styles.pText}>
        {done ? (
          <>
            <b>{done.step}</b> {kst(first[done.step]).slice(5, 10)}
          </>
        ) : (
          '아직 시작 전'
        )}
        {now && !nowIsPurchase && !(now.step === '국제 발송' && onJiyun) && (
          <span className={styles.weak}> · 다음 {now.step}</span>
        )}
        {now?.step === '국제 발송' && onJiyun && (
          <>
            {' · '}
            <button type="button" className={`btn-text ${styles.pLink}`} onClick={onJiyun}>
              {hasJiyun ? '집운 기록 이어서 적기' : '집운 배송 요청했으면 기록하기'}
            </button>
          </>
        )}
        {nowIsPurchase && onPurchase && (
          <>
            {' · '}
            <button type="button" className={`btn-text ${styles.pLink}`} onClick={onPurchase}>
              {hasPurchase ? `${now.step} 기록하기` : '타오바오에서 샀으면 구매기록 적기'}
            </button>
          </>
        )}
        {days != null && days > 0 && <span className={styles.weak}> · 주문부터 {days}일</span>}
      </div>
    </div>
  )
}

// 추적 기록 1줄 — 시각 · 단계(중분류) · 종류만. 누르면 내용 칸이 뜬다 (한 번에 하나, 바깥 누르기·스크롤·Esc 로 닫힘)
// 내용 칸은 섹션 스크롤에 잘리지 않게 body 위에 fixed 로 그린다 (아래 자리가 모자라면 위로)
// 할인 부담 주체 — '쿠팡 부담' · '판매자 부담' · '쿠팡 2,000 · 판매자 1,000'
const burdenText = (a, market) => {
  const m = MARKETS[market]?.label || market
  if (!a.discount) return ''
  if (!a.discountSeller) return `${m} 부담`
  if (!a.discountMarket) return '판매자 부담'
  return `${m} ${a.discountMarket.toLocaleString('ko-KR')} · 판매자 ${a.discountSeller.toLocaleString('ko-KR')}`
}
const minus = (n) => `−${(n || 0).toLocaleString('ko-KR')}`

function EventRow({
  event, // object: 주문 기록
  onPurchase, // function?: 타오바오 구매기록이면 그 구매 열기 (누르면 바로 이동)
  onJiyun, // function?: 집운 기록이면 그 집운 기록 열기 (누르면 바로 이동)
  onDomestic, // function?: 국내 배송 기록이면 그 기록 열기 (2026-11-03)
  popOpen, // boolean: 내용 칸이 열려 있는지 (한 번에 하나 — 부모가 정함)
  onTogglePop, // function(open: boolean): 내용 칸 열기·닫기
}) {
  const [open, setOpen] = useState(false) // 보낸 값·받은 값 펼침
  const [pos, setPos] = useState(null) // 내용 칸 위치
  const rowRef = useRef(null)
  const popRef = useRef(null)
  const actor = ACTOR[event.actorType] || ACTOR.system
  const d = event.data || {}
  // 누르면 바로 넘어갈 기록 (타오바오 구매기록 · 집운 기록)
  const goTo = onPurchase || onJiyun || onDomestic
  const goLabel = onPurchase
    ? '구매기록 보기 ›'
    : onJiyun
      ? '집운 기록 보기 ›'
      : '국내 배송 기록 보기 ›'
  const hasData = Object.keys(d).length > 0
  const step = stepOf(event)
  const stage = d.stage || TRACE_STEPS.find((x) => x.step === step)?.stage
  const occurred = occurredOf(event)
  // 실제 시각과 기록 시각이 5분 넘게 다르면 기록 시각도 보여준다
  const late = d.occurred_at && Math.abs(new Date(event.at) - new Date(d.occurred_at)) > 5 * 60000
  const refs = Object.entries(d.refs || {}).filter(([, v]) => v)
  const bad = event.kind === 'pccc_check' && d.result?.status && d.result.status !== 'ok'

  // 열릴 때 줄 위치에 맞춰 칸 자리를 잡는다 (아래 자리가 모자라면 위로)
  useLayoutEffect(() => {
    if (!popOpen) {
      setPos(null)
      return
    }
    const r = rowRef.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.max(r.width, 300)
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8))
    setPos(
      window.innerHeight - r.bottom < 180
        ? { left, width, bottom: window.innerHeight - r.top + 2 }
        : { left, width, top: r.bottom - 2 },
    )
  }, [popOpen])

  // 바깥을 누르거나 스크롤·창 크기 바꿈·Esc 면 닫는다
  useEffect(() => {
    if (!popOpen) return undefined
    const close = () => onTogglePop(false)
    const outside = (e) => {
      if (rowRef.current?.contains(e.target) || popRef.current?.contains(e.target)) return
      close()
    }
    const esc = (e) => e.key === 'Escape' && close()
    document.addEventListener('mousedown', outside)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    window.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', outside)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('keydown', esc)
    }
  }, [popOpen, onTogglePop])

  return (
    <li
      ref={rowRef}
      className={`${styles.event} ${popOpen ? styles.eventOn : ''} ${goTo ? styles.eventLink : ''}`}
      tabIndex={0}
      // 타오바오 구매 기록은 누르면 바로 그 구매 화면으로, 나머지는 내용 칸 열고 닫기
      onClick={() => (goTo ? goTo() : onTogglePop(!popOpen))}
      onKeyDown={(e) => e.key === 'Enter' && (goTo ? goTo() : onTogglePop(!popOpen))}
    >
      <div className={styles.eventHead}>
        <span className={styles.eventTime}>{kst(occurred).slice(5)}</span>
        {step && (
          <StatusDot tone={TRACE_STAGE[stage]?.tone || 'neutral'} weak>
            {TRACE_STAGE[stage]?.label ? `${TRACE_STAGE[stage].label} › ` : ''}
            {step}
          </StatusDot>
        )}
        <b className={`${styles.eventKind} ${bad ? styles.bad : ''}`}>
          {eventTitle(event)}
          {bad && ' — 불일치'}
        </b>
        {event.via === 'mock' && <span className={styles.weak}>목업</span>}
        {goTo && <span className={styles.go}>{goLabel}</span>}
      </div>
      {open && <pre className={styles.eventData}>{JSON.stringify(d, null, 2)}</pre>}
      {popOpen &&
        pos &&
        createPortal(
          <div
            className={styles.pop}
            style={pos}
            role="tooltip"
            ref={popRef}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.eventSummary}>{event.summary}</div>
            {event.kind === 'changed' && diffLines(event).length > 0 && (
              <ul className={styles.diffList}>
                {diffLines(event).map((x) => (
                  <li key={x.key}>
                    <span className={styles.weak}>{x.label}</span> {x.from} → <b>{x.to}</b>
                  </li>
                ))}
              </ul>
            )}
            <div className={styles.weak}>
              {actor.label}
              {event.actorName && ` ${event.actorName}`} ·{' '}
              {collectMode(event) || TRACE_SOURCE[d.source] || VIA[event.via] || event.via}
              {event.syncRunId && ` · 수집 #${event.syncRunId}`}
              {late && ` · 기록 ${kst(event.at).slice(5)}`}
            </div>
            {refs.length > 0 && (
              <div className={styles.refs}>
                {refs.map(([k, v]) => (
                  <span key={k} className={styles.ref}>
                    {TRACE_REF[k] || k} <b>{v}</b>
                  </span>
                ))}
              </div>
            )}
            {(hasData || goTo) && (
              <div className={styles.popActs}>
                {hasData && (
                  <button type="button" className="btn-text" onClick={() => setOpen(!open)}>
                    {open ? '보낸 값·받은 값 접기' : '보낸 값·받은 값'}
                  </button>
                )}
                {goTo && (
                  <button type="button" className="btn-text" onClick={goTo}>
                    {onPurchase ? '타오바오 구매기록 열기' : '집운 기록 열기'}
                  </button>
                )}
              </div>
            )}
          </div>,
          document.body,
        )}
    </li>
  )
}

// ---------------------------------------------------------------- 모바일 (≤ 768px) — 주문 상세 화면
// 플레이북 'AGC 모바일 화면 설계' §4.3 · 목업 M3. 데스크탑의 '목록 | 상세' 한 화면을 모바일에서는 /orders/:orderId 로 나눈다.
// 요약(진행 6칸) → 다음 할 일 → 글자 탭(주문 정보 · 기록 · 금액 · 원본) → 아래 고정 버튼(다음 할 일) + ⋯ 시트
const NEXT_DESC = {
  claim: '마켓 판매자 센터에서 클레임을 처리해요. 처리 결과는 다음 수집 때 따라와요.',
  pccc: '고객에게 연락해 통관부호·이름·전화를 바로잡은 뒤 다시 검증해요.',
  confirm: '배송지·통관부호를 보고 보내요. 보내면 고객이 바로 취소할 수 없어요.',
  purchase: '타오바오에서 산 뒤 주문번호와 결제 금액을 적어요.',
  shipped: '판매처가 보내면 30분 점검이 중국 운송장을 기록해요. 할 일 없어요.',
  arrived: '중국 택배로 창고에 가는 중이에요. 들어오면 30분 점검이 입고로 바꿔요. 할 일 없어요.',
  jiyun:
    '집운 앱(또는 PC)에서 창고에 들어온 이 고객 소포만 골라 결제해요. 결제하면 30분 점검이 기록해요.',
  dispatch: '집운 결제는 끝났어요. 창고에서 출고되면 한국으로 출발해요. 할 일 없어요.',
  tracking:
    '한국으로 오는 중이에요. 국내 송장이 나오면 30분 점검이 쿠팡·네이버에 자동으로 발송처리해요. 할 일 없어요.',
  delivered: '고객이 받았으면 배송 완료로 표시해요. 고객 화면도 바뀌어요.',
  shipping: '국내 배송 중이에요. 마켓이 배송 완료를 알려 줘요.',
}
// 상세 '지금 상태' 칸 제목 · 목록 셋째 줄 앞말 (utils/nextAction kind)
const KIND_TITLE = { todo: '내가 할 일', wait: '기다리는 중', none: '지금 상태' }
const KIND_PREFIX = { todo: '할 일', wait: '기다림', none: '' }

function MobileOrderDetail({
  detail, // getOrder 결과
  purchases, // 타오바오 구매 (null = 불러오는 중)
  jiyuns, // 집운 기록
  docs,
  fx,
  busy,
  error,
  onConfirm,
  onRecheck,
  onDelivered,
  onPurchase,
  onJiyun,
  onUpload,
}) {
  const devMode = useDevMode()
  const [tab, setTab] = useState('info')
  const [more, setMore] = useState(false)
  const [evOpen, setEvOpen] = useState(null) // 내용을 펼친 기록 줄
  if (!detail) {
    return (
      <main className="page-flat">
        <PageHeader back title="주문" />
        {error ? (
          <p className={`form-error ${styles.pad}`}>{error}</p>
        ) : (
          <p className={styles.empty}>불러오는 중…</p>
        )}
      </main>
    )
  }
  const o = detail.order
  const rf = detail.receiverFull
  const src = detail.sourcing
  const extra = purchases && jiyuns ? { purchases, jiyuns } : undefined
  const next = nextAction(o, extra)
  const done = stepsDone(o, extra)
  const pc = PCCC_STATUS[o.pcccStatus] || PCCC_STATUS.pending
  const tabs = [
    ['info', '주문 정보'],
    ['trace', `기록 ${detail.events.length}`],
    ['money', '금액'],
    ...(devMode && detail.raw ? [['raw', '원본']] : []),
  ]
  const cancelled = o.stage === 'cancelled'

  // 아래 고정 버튼 — 다음 할 일 그대로
  const primary = {
    claim: { label: '기록 보기', run: () => setTab('trace') },
    pccc: { label: busy === 'recheck' ? '검증 중…' : '통관부호 다시 검증', run: onRecheck },
    confirm: {
      label: busy === 'confirm' ? '보내는 중…' : `${MARKETS[o.market].label}에 발주확인 보내기`,
      run: onConfirm,
    },
    purchase: { label: '타오바오 구매 기록하기', run: () => onPurchase() },
    shipped: { label: '구매기록 열기', run: () => onPurchase() },
    arrived: { label: '구매기록 열기', run: () => onPurchase() },
    jiyun: { label: '집운 결제 기록하기', run: () => onJiyun() },
    dispatch: { label: '집운 기록 열기', run: () => onJiyun() },
    tracking: { label: '집운 기록 열기', run: () => onJiyun() },
    delivered: { label: busy === 'delivered' ? '표시 중…' : '배송 완료 표시', run: onDelivered },
  }[next?.key]

  return (
    <main className={`page-flat ${styles.mPage}`}>
      <PageHeader
        back
        title={o.code || '코드 없음'}
        action={
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setMore(true)}
            aria-label="더보기"
          >
            ⋯
          </button>
        }
      />

      <div className={styles.mSum}>
        <div className={styles.mSumHead}>
          <MarketMark market={o.market} />
          <b>{o.productName}</b>
        </div>
        <ol className={styles.m6} aria-label={`진행 ${done}/6`}>
          {STEPS6.map((s, i) => (
            <li key={s} className={i < done ? styles.m6On : i === done ? styles.m6Now : ''}>
              <i />
              <span>{s}</span>
            </li>
          ))}
        </ol>
        {o.claimType && (
          <p className={styles.mClaim}>
            ● {claimLabel(o)}
            {o.claimReason && ` · ${o.claimReason}`}
            {o.claimAt && ` · ${kstTime(o.claimAt)}`}
          </p>
        )}
        {/* 배송완료 → 자동 구매확정 예정일 (D-day) — 데스크탑 목록과 같은 문구 (모바일에서 안 보이던 것, 2026-11-19) */}
        {(() => {
          const ad =
            !o.claimType && o.stage === 'done' && o.settle?.stage === 'delivered'
              ? autoDecideText(o.autoDecide)
              : null
          return (
            ad && (
              <p className={`${styles.mAutoDecide} ${styles['ad_' + ad.tone]}`} title={ad.title}>
                <i className={styles.adDot} />
                배송완료 · {ad.text}
                {ad.title && <small>{ad.title}</small>}
              </p>
            )
          )
        })()}
      </div>

      {next && !cancelled && (
        <div className={`${styles.mNext} ${next.tone === 'danger' ? styles.mNextBad : ''}`}>
          <small>{KIND_TITLE[next.kind] || '다음 할 일'}</small>
          <b>
            {next.label}
            {next.info && ` · ${next.info}`}
          </b>
          <span>
            {next.key === 'pccc' && o.pcccMessage ? `UNI-PASS: ${o.pcccMessage}. ` : ''}
            {NEXT_DESC[next.key]}
          </span>
        </div>
      )}

      <div className={styles.mTabs} role="tablist" aria-label="주문 보기">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? styles.mTabOn : ''}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={styles.mBody}>
        {error && <p className="form-error">{error}</p>}
        {tab === 'info' && <OrderProduct order={o} sourcing={detail.sourcing} />}
        {tab === 'info' && (
          <dl className={styles.mKv}>
            <dt>받는 분</dt>
            <dd>{rf?.name || o.receiver.name || '-'}</dd>
            <dd>
              <CopyButton value={rf?.name} />
            </dd>
            <dt>통관용 전화</dt>
            <dd>
              {rf?.customsPhone ? (
                <a href={`tel:${rf.customsPhone}`}>{fmtPhone(rf.customsPhone)}</a>
              ) : (
                o.receiver.phone || '-'
              )}
            </dd>
            <dd>
              <CopyButton value={rf?.customsPhone} />
            </dd>
            {rf?.contactPhone && rf.contactPhone !== rf.customsPhone && (
              <>
                <dt>쇼핑몰 연락처</dt>
                <dd>
                  <a href={`tel:${rf.contactPhone}`}>{fmtPhone(rf.contactPhone)}</a>
                  {rf.contactPhone.startsWith('050') && (
                    <small className={styles.weak}> 안심번호</small>
                  )}
                </dd>
                <dd>
                  <CopyButton value={rf.contactPhone} />
                </dd>
              </>
            )}
            <dt>주소</dt>
            <dd>
              {(rf?.zip || o.receiver.zip) && `(${rf?.zip || o.receiver.zip}) `}
              {rf?.address || o.receiver.address || '-'}
            </dd>
            <dd>
              <CopyButton value={rf?.address} />
            </dd>
            <dt>통관부호</dt>
            <dd>
              <StatusDot tone={pc.tone}>{pc.short}</StatusDot> {rf?.pccc || o.receiver.pccc || '-'}
            </dd>
            <dd>
              <CopyButton value={rf?.pccc} />
            </dd>
            <dt>옵션 · 수량</dt>
            <dd>
              {o.optionName || '-'} × {o.quantity}
            </dd>
            <dd />
            <dt>결제 시각</dt>
            <dd>{kst(o.paidAt || o.orderedAt)}</dd>
            <dd />
            <dt>마켓 주문</dt>
            <dd>
              {MARKETS[o.market].label} {o.orderNo}
              <small className={styles.weak}>
                {' '}
                · {MARKET_STATUS[o.marketStatus] || o.marketStatus}
              </small>
            </dd>
            <dd>
              <CopyButton value={o.orderNo} />
            </dd>
            {src && (
              <>
                <dt>타오바오</dt>
                <dd>
                  {src.taobaoUrl ? (
                    <a href={src.taobaoUrl} target="_blank" rel="noreferrer">
                      {src.productTitle || src.productCode} ↗
                    </a>
                  ) : (
                    src.productTitle || src.productCode
                  )}
                  {(src.option1 || src.taobaoQty) && (
                    <small className={styles.weak}>
                      {' '}
                      · {[src.option1, src.option2].filter(Boolean).join(' / ')}
                      {src.taobaoQty ? ` × ${src.taobaoQty}` : ''}
                    </small>
                  )}
                </dd>
                <dd />
              </>
            )}
            {purchases?.length > 0 && (
              <>
                <dt>구매</dt>
                <dd>
                  {purchases.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={styles.mLink}
                      onClick={() => onPurchase(p.id)}
                    >
                      {p.taobaoOrderNo || '구매'} · {CN_STATUS[p.cnStatus]?.label || p.cnStatus}
                    </button>
                  ))}
                </dd>
                <dd />
              </>
            )}
            {jiyuns?.length > 0 && (
              <>
                <dt>집운</dt>
                <dd>
                  {jiyuns.map((j) => (
                    <button
                      key={j.id}
                      type="button"
                      className={styles.mLink}
                      onClick={() => onJiyun(j.id)}
                    >
                      {j.jiyunNo || '집운'}
                      {j.krTrackingNo ? ` · 송장 ${j.krTrackingNo}` : ''}
                    </button>
                  ))}
                </dd>
                <dd />
              </>
            )}
            {jiyuns?.some((j) => j.status === 'dispatched') && (
              <>
                <dt>수입신고</dt>
                <dd>
                  <DeclLine order={detail.order} />
                </dd>
                <dd />
              </>
            )}
          </dl>
        )}

        {tab === 'trace' && (
          <ol className={styles.mEvents}>
            {detail.events.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setEvOpen(evOpen === e.id ? null : e.id)}>
                  <time>{kstTime(occurredOf(e))}</time>
                  <span>
                    <b>{eventTitle(e)}</b>
                    {evOpen === e.id && (
                      <small>
                        {e.summary}
                        {(ACTOR[e.actorType]?.label || e.actorType) &&
                          ` · ${ACTOR[e.actorType]?.label || e.actorType}`}
                        {e.actorName && ` ${e.actorName}`}
                      </small>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}

        {tab === 'money' && (
          <OrderMoney
            key={o.id}
            order={o}
            purchases={purchases}
            jiyuns={jiyuns}
            docs={docs}
            fx={fx}
            onUpload={onUpload}
            onShowRaw={() => devMode && setTab('raw')}
            onPurchase={onPurchase}
            onJiyun={onJiyun}
          />
        )}

        {tab === 'raw' && <pre className={styles.raw}>{JSON.stringify(detail.raw, null, 2)}</pre>}
      </div>

      {!cancelled && primary && (
        <div className={`sticky-cta ${styles.mCta}`}>
          <button
            type="button"
            className="btn-secondary btn-md"
            onClick={() => setMore(true)}
            aria-label="더보기"
          >
            ⋯
          </button>
          <button
            type="button"
            className={`${next?.kind === 'todo' ? 'btn-primary' : 'btn-secondary'} btn-md`}
            disabled={!!busy}
            onClick={primary.run}
          >
            {primary.label}
          </button>
        </div>
      )}

      <BottomSheet open={more} title={o.code} onClose={() => setMore(false)}>
        <SheetItem
          onClick={() => {
            setMore(false)
            onRecheck()
          }}
          sub="UNI-PASS 로 다시 확인"
        >
          통관부호 다시 검증
        </SheetItem>
        {o.confirmed && !cancelled && (
          <SheetItem
            onClick={() => {
              setMore(false)
              onPurchase()
            }}
          >
            {purchases?.length ? '타오바오 구매기록 열기' : '타오바오 구매 기록하기'}
          </SheetItem>
        )}
        {purchases?.length > 0 && !cancelled && (
          <SheetItem
            onClick={() => {
              setMore(false)
              onJiyun()
            }}
          >
            {jiyuns?.length ? '집운 기록 열기' : '집운 기록하기'}
          </SheetItem>
        )}
        <SheetItem
          onClick={() => {
            setMore(false)
            setTab('money')
          }}
          sub="증빙 올리기"
        >
          금액 보기
        </SheetItem>
        {devMode && detail.raw && (
          <SheetItem
            onClick={() => {
              setMore(false)
              setTab('raw')
            }}
          >
            마켓 원본 보기
          </SheetItem>
        )}
      </BottomSheet>
    </main>
  )
}

// 판매 › 주문 접수 — 섹션: 수집 · 접수 목록 · 금액 · 추적 기록 (머리 탭: 기록 · 주문 상세 · 마켓 원본)
// 마켓 주문을 가져오면 새 주문·바뀐 주문은 BE 가 바로 통관부호(UNI-PASS)를 검증한다. 모든 동작은 추적 기록에 남는다.
export default function OrderReceivePage() {
  const navigate = useNavigate()
  const mobile = useMobile()
  const { orderId } = useParams() // /orders/:orderId — 모바일 주문 상세 (데스크톱은 이 주문을 고른 채 열린다)
  const [params, setParams] = useSearchParams()
  const [purchases, setPurchases] = useState(null)
  const [jiyuns, setJiyuns] = useState(null) // 고른 주문의 집운 기록 // 고른 주문의 타오바오 구매
  const [docs, setDocs] = useState([]) // 고른 주문의 증빙 파일 (금액 섹션)
  const [fx, setFx] = useState(null) // 오늘 1위안 원화 — 원가 추정용
  const [data, setData] = useState(null) // { items, total, pcccCounts, lastRuns, pollMinutes }
  const [detail, setDetail] = useState(null) // { order, events }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('') // 'collect' | 'recheck' | ''
  const [popId, setPopId] = useState(null) // 내용 칸이 열린 추적 기록 줄 (한 번에 하나)
  const [view, setView] = useState('summary') // 주문 상세 탭: summary 요약 · money 금액 · trace 기록 · detail 주문 정보 · raw 마켓 원본 (2026-12-13 한 섹션 탭으로)
  const [lp, setLp] = useState(1) // 목록 페이지 (스크롤 대신 페이지 넘김, DESIGN §4.4)
  const [ep, setEp] = useState(1) // 기록 페이지
  const listRef = useRef(null)
  const sideRef = useRef(null)
  const listSize = useFitRows(listRef, { fallback: 52 })
  const eventSize = useFitRows(sideRef, { fallback: 48 })
  const [alerts, setAlerts] = useState({ orders: [], claims: [] }) // 화면을 연 뒤 새로 생긴 주문·클레임 (알림)
  const [notifyPerm, setNotifyPerm] = useState(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  )
  const lastEventId = useRef(null) // 알림 기준 — 이 id 뒤의 수집·클레임 기록만 새 소식

  const stage = params.get('stage') || 'received' // 목록 단계 탭
  const filter = params.get('pccc') || 'all'
  const search = params.get('q') || '' // 자사 코드 · 마켓 주문번호
  const settleF = params.get('ss') || 'all' // 완료 탭 — 정산 단계 걸러보기 (2026-11-11)
  const progF = params.get('ps') ?? 'all' // 처리 탭 — 진행 단계 걸러보기 (진행 막대 칸 번호, 2026-11-14)
  // ?id= (데스크톱 목록에서 고름) 가 먼저, 없으면 주소의 /orders/:orderId
  const selected = Number(params.get('id')) || Number(orderId) || null
  useEffect(() => setLp(1), [stage, filter, search, settleF, progF])
  useEffect(() => setEp(1), [selected, view])

  const load = useCallback(
    () =>
      getOrders({
        stage: stage === 'all' ? null : stage, // null = 모든 단계 (undefined 면 api 기본값 '접수'가 들어가 전체가 접수만 보이던 문제)
        pccc: filter === 'all' ? undefined : filter,
        search: search.trim() || undefined,
      })
        .then(setData)
        .catch((err) => setError(err.message)),
    [stage, filter, search],
  )

  useEffect(() => {
    const timer = setTimeout(load, search ? 300 : 0) // 검색어 입력 중엔 잠깐 기다렸다가
    return () => clearTimeout(timer)
  }, [load, search])

  useEffect(() => {
    if (!selected) {
      setDetail(null)
      setPurchases(null)
      setJiyuns(null)
      setDocs([])
      return
    }
    setDocs([])
    getOrderDocuments(selected)
      .then(setDocs)
      .catch((err) => setError(err.message))
    getOrder(selected)
      .then(setDetail)
      .catch((err) => setError(err.message))
    getPurchases({ orderId: selected })
      .then(setPurchases)
      .catch((err) => setError(err.message))
    getJiyunList({ orderId: selected })
      .then(setJiyuns)
      .catch((err) => setError(err.message))
  }, [selected])

  useEffect(() => {
    getExchangeRate()
      .then((r) => setFx(r.current.cnyKrw))
      .catch(() => {})
  }, [])

  // 증빙 올리기 (금액 섹션) — 올리고 나면 목록 · 추적 기록 다시
  const uploadDoc = async (file, meta) => {
    try {
      await uploadOrderDocument(selected, file, meta)
      setDocs(await getOrderDocuments(selected))
      getOrder(selected).then(setDetail)
    } catch (err) {
      setError(err.message)
    }
  }

  // 새 소식 확인 — 기준 id 뒤의 새 주문·클레임을 알림에 쌓고, 화면이 안 보일 땐 브라우저 알림
  const checkUpdates = useCallback(async () => {
    const u = await getOrderUpdates(lastEventId.current)
    const first = lastEventId.current == null
    lastEventId.current = u.lastEventId
    if (first || (!u.newOrders.length && !u.claims.length)) return
    setAlerts((a) => ({
      orders: [...a.orders, ...u.newOrders],
      claims: [...a.claims, ...u.claims],
    }))
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      document.hidden
    ) {
      const parts = []
      if (u.newOrders.length) parts.push(`새 주문 ${u.newOrders.length}건`)
      if (u.claims.length) parts.push(`클레임 ${u.claims.length}건`)
      const n = new Notification(`AGC 주문 — ${parts.join(' · ')}`, {
        body: [...u.claims, ...u.newOrders]
          .slice(0, 3)
          .map((x) => `${x.code} ${x.summary}`)
          .join('\n'),
        tag: 'agc-orders',
      })
      n.onclick = () => window.focus()
    }
  }, [])

  // 자동 새로고침 — 자동 수집 주기(기본 5분)마다 목록·고른 주문·새 소식을 다시 읽는다. 화면으로 돌아오면 바로 한 번
  const pollMinutes = data?.pollMinutes || 5
  const refreshRef = useRef(null)
  refreshRef.current = async () => {
    await load()
    if (selected)
      getOrder(selected)
        .then(setDetail)
        .catch(() => {})
    await checkUpdates().catch(() => {})
    window.dispatchEvent(new Event(ORDERS_COLLECTED_EVENT)) // 아래 바도
  }
  useEffect(() => {
    checkUpdates().catch(() => {}) // 기준 id 잡기
  }, [checkUpdates])
  useEffect(() => {
    const timer = setInterval(() => refreshRef.current(), Math.max(1, pollMinutes) * 60 * 1000)
    const onVisible = () => document.visibilityState === 'visible' && refreshRef.current()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [pollMinutes])

  const askNotify = async () => {
    if (typeof Notification === 'undefined') return
    setNotifyPerm(await Notification.requestPermission())
  }

  const set = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) =>
      // 'all' 은 필터(통관부호)에선 '없음'이지만 단계에선 '전체' 라는 값 — 지우면 기본값 '접수'로 돌아가 전체 탭이 안 먹던 버그
      v == null || (v === 'all' && k !== 'stage') ? next.delete(k) : next.set(k, v),
    )
    setParams(next, { replace: true })
  }

  const collect = async () => {
    setBusy('collect')
    setError('')
    try {
      await collectOrders()
      window.dispatchEvent(new Event(ORDERS_COLLECTED_EVENT)) // 아래 바도 바로 다시 읽게
      await load()
      await checkUpdates().catch(() => {})
      if (selected) setDetail(await getOrder(selected))
    } catch (err) {
      setError(err.message)
    }
    setBusy('')
  }

  const recheck = async () => {
    setBusy('recheck')
    try {
      setDetail(await recheckPccc(selected))
      await load()
    } catch (err) {
      setError(err.message)
    }
    setBusy('')
  }

  // 자사몰 주문 배송 완료 표시 (마켓 주문은 마켓 상태로 바뀐다)
  // 자사몰 품절 환불 — 개수 → 금액 확인 → 카드 부분 취소 (상품 금액 + 배송비 차액, 2026-11-27)
  const refund = async () => {
    const max = o?.quantity || 1
    const n = Number(window.prompt(`품절로 취소할 개수 (최대 ${max}개)`, String(max)))
    if (!n || n < 1 || n > max) return
    setBusy('refund')
    try {
      const q = await shopRefund(selected, n, true)
      const msg = q.full
        ? `주문 전체 취소 · ${q.refund.toLocaleString()}원 환불`
        : `상품 ${q.items_amount.toLocaleString()}원 + 배송비 차액 ${q.shipping_refund.toLocaleString()}원 = ${q.refund.toLocaleString()}원 환불`
      if (window.confirm(`${msg}\n카드 결제를 이만큼 취소해요. 진행할까요?`)) {
        await shopRefund(selected, n, false)
        await load()
      }
    } catch (err) {
      setError(err.message)
    }
    setBusy('')
  }

  const delivered = async () => {
    if (
      !window.confirm('이 자사몰 주문을 배송 완료로 표시할까요? 고객 화면이 배송 완료로 바뀌어요.')
    )
      return
    setBusy('delivered')
    try {
      setDetail(await markDelivered(selected))
      await load()
    } catch (err) {
      setError(err.message)
    }
    setBusy('')
  }

  // 발주확인 — 모바일 주문 상세의 아래 버튼 (데스크톱은 타오바오 구매 화면에서 보낸다 — 같은 API)
  const confirm = async () => {
    if (
      !window.confirm(
        '배송지·통관부호를 확인했나요? 발주확인을 보내면 고객 화면이 상품준비중으로 바뀌어 바로 취소할 수 없어요',
      )
    )
      return
    setBusy('confirm')
    setError('')
    try {
      const d = await confirmOrder(selected)
      setDetail(d)
      await load()
    } catch (err) {
      setError(err.message)
    }
    setBusy('')
  }

  // 모바일은 목록에서 주문을 누르면 상세 화면(/orders/:id)으로 이동, 데스크톱은 같은 화면 오른쪽에
  const openOrder = (id) => (mobile ? navigate(`/orders/${id}`) : set({ id }))

  const counts = data?.pcccCounts || {}
  const allCount = Object.values(counts).reduce((a, b) => a + b, 0)
  const filtered = (data?.items || [])
    .filter((it) => stage !== 'done' || settleF === 'all' || it.settle?.stage === settleF)
    .filter(
      (it) =>
        stage !== 'processing' ||
        progF === 'all' ||
        (progF === 'none' ? !it.progress : String(it.progress?.step ?? '') === progF),
    )
  const listPages = Math.max(1, Math.ceil(filtered.length / listSize))
  const curLp = Math.min(lp, listPages)
  const visible = mobile ? filtered : filtered.slice((curLp - 1) * listSize, curLp * listSize)
  const evPages = Math.max(1, Math.ceil((detail?.events.length || 0) / eventSize))
  const curEp = Math.min(ep, evPages)
  const o = detail?.order
  const rf = detail?.receiverFull // 수취인 원본 (상세 전용)

  // 타오바오 구매 기록 열기 — id 를 주면 그 구매, 아니면 이 주문의 마지막 구매 (없으면 새로)
  const openPurchase = (purchaseId) => {
    const id = typeof purchaseId === 'number' ? purchaseId : purchases?.[purchases.length - 1]?.id
    navigate(id ? `/orders/purchases/${id}/edit?order=${o.id}` : `/orders/${o.id}/purchases/new`)
  }
  // 집운 기록 열기 — id 를 주면 그 기록, 아니면 이 주문의 마지막 집운 기록 (없으면 새로)
  const openJiyun = (jiyunId) => {
    const id = typeof jiyunId === 'number' ? jiyunId : jiyuns?.[0]?.id
    navigate(id ? `/orders/jiyun/${id}/edit?order=${o.id}` : `/orders/${o.id}/jiyun/new`)
  }

  // 모바일 — 주문 상세는 따로 한 화면 (목록은 안 보인다)
  if (mobile && selected) {
    return (
      <MobileOrderDetail
        key={selected}
        detail={detail && detail.order?.id === selected ? detail : null}
        purchases={purchases}
        jiyuns={jiyuns}
        docs={docs}
        fx={fx}
        busy={busy}
        error={error}
        onConfirm={confirm}
        onRecheck={recheck}
        onDelivered={delivered}
        onPurchase={openPurchase}
        onJiyun={openJiyun}
        onUpload={uploadDoc}
      />
    )
  }

  return (
    <main className="page-flat">
      <PageHeader
        title={mobile ? '주문' : '주문 접수'}
        sub="마켓 주문을 받아 통관부호를 바로 검증해요"
        action={
          <button className="btn-primary btn-md" onClick={collect} disabled={busy === 'collect'}>
            {busy === 'collect' ? '가져오는 중…' : mobile ? '↻ 가져오기' : '지금 가져오기'}
          </button>
        }
      />

      {(alerts.orders.length > 0 || alerts.claims.length > 0) && (
        <Section name="알림" id="alerts" title={false} className={styles.alertBar}>
          <div className={styles.alertRow}>
            {alerts.claims.length > 0 && (
              <span className={styles.alertClaim}>● 클레임 {alerts.claims.length}건</span>
            )}
            {alerts.orders.length > 0 && (
              <span className={styles.alertNew}>● 새 주문 {alerts.orders.length}건</span>
            )}
            <span className={styles.alertList}>
              {[...alerts.claims, ...alerts.orders].slice(0, 4).map((x) => (
                <button
                  key={x.eventId}
                  type="button"
                  className={styles.alertItem}
                  onClick={() =>
                    mobile ? navigate(`/orders/${x.orderId}`) : set({ stage: null, id: x.orderId })
                  }
                  title={x.summary}
                >
                  {x.code}
                </button>
              ))}
            </span>
            <span className={styles.alertSpacer} />
            {notifyPerm === 'default' && (
              <button type="button" className={styles.alertBtn} onClick={askNotify}>
                브라우저 알림 켜기
              </button>
            )}
            <button
              type="button"
              className={styles.alertBtn}
              onClick={() => setAlerts({ orders: [], claims: [] })}
            >
              확인
            </button>
          </div>
        </Section>
      )}

      <div className={`fit-row ${styles.split}`}>
        <Section
          name="접수 목록"
          id="list"
          sub={data && `${data.total}건`}
          flush
          fill="stretch"
          bodyRef={listRef}
          footer={
            !mobile && (
              <Pager
                page={curLp}
                pageCount={listPages}
                total={filtered.length}
                unit="건"
                onChange={setLp}
              />
            )
          }
        >
          <div data-fit-head>
            <div className={styles.toolbar}>
              <span className={styles.tTabs} role="tablist" aria-label="주문 단계">
                {ORDER_STAGES.filter((s) => !mobile || s.key !== 'cancelled').map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    role="tab"
                    aria-selected={stage === s.key}
                    className={`${styles.tTab} ${stage === s.key ? styles.tOn : ''}`}
                    onClick={() =>
                      set({
                        stage: s.key === 'received' ? null : s.key,
                        id: null,
                        ps: null,
                        ss: null,
                      })
                    }
                  >
                    {s.label}
                  </button>
                ))}
              </span>
              {(() => {
                const searchEl = (
                  <input
                    className={styles.search}
                    value={search}
                    onChange={(e) => set({ q: e.target.value || null, id: null })}
                    placeholder={mobile ? '코드 · 마켓 주문번호' : 'OR-… · 마켓 주문번호'}
                    aria-label="자사 코드·마켓 주문번호 검색"
                  />
                )
                const selectEl = (
                  <select
                    className={styles.select}
                    value={filter}
                    onChange={(e) => set({ pccc: e.target.value, id: null })}
                    aria-label="통관부호 검증 결과로 거르기"
                  >
                    {PCCC_FILTERS.map((k) => (
                      <option key={k} value={k}>
                        {k === 'all'
                          ? `통관부호 전체 ${allCount}`
                          : `${PCCC_STATUS[k].label} ${counts[k] || 0}`}
                      </option>
                    ))}
                  </select>
                )
                // 모바일 — 검색 + '필터' 버튼(시트 안에 통관부호 드롭다운)
                return mobile ? (
                  <FilterBar
                    className={styles.mFilter}
                    search={searchEl}
                    active={filter === 'all' ? 0 : 1}
                    onReset={() => set({ pccc: null })}
                    count={data ? `${data.total}건 보기` : '보기'}
                  >
                    {selectEl}
                  </FilterBar>
                ) : (
                  <>
                    {searchEl}
                    {selectEl}
                  </>
                )
              })()}
            </div>
            {error && <p className={`form-error ${styles.pad}`}>{error}</p>}
            {/* 완료 탭 — 정산 단계 (배송완료 · 구매확정 · 정산 70% · 정산 90% · 정산완료, 서로 겹치지 않음) + 단계별 받을 돈 (2026-11-11) */}
            {stage === 'done' && data && (
              <div className={styles.settleChips} role="group" aria-label="정산 단계로 걸러보기">
                {[{ key: 'all', label: '전체' }, ...SETTLE_STAGES].map((s) => {
                  const list =
                    s.key === 'all'
                      ? data.items
                      : data.items.filter((o) => o.settle?.stage === s.key)
                  if (s.key === 'paid90' && !list.length && settleF !== 'paid90') return null // 빠른정산 끄면 칸 없음
                  const sum = list.reduce((a, o) => a + settleRemain(o), 0)
                  return (
                    <button
                      key={s.key}
                      type="button"
                      className={`${styles.settleChip} ${settleF === s.key ? styles.settleOn : ''}`}
                      onClick={() => set({ ss: s.key === 'all' ? null : s.key, id: null })}
                      title={s.sub}
                    >
                      {s.label} <b>{list.length}</b>
                      {/* 전체 = 단계별 받을 돈 합 (2026-12-10 사용자) */}
                      {s.key !== 'paid' && sum > 0 && <small>{formatWon(sum)}</small>}
                    </button>
                  )
                })}
              </div>
            )}

            {/* 처리 탭 — 진행 막대 지금 칸(타오바오 구매 · 판매처 발송 · 집운 입고 · 국제 발송)별 건수 + 판매가 합계. 완료 탭 칩과 같은 모양 (2026-11-14) */}
            {stage === 'processing' &&
              data &&
              (() => {
                const total = (o) => o.amount?.total ?? o.totalPrice ?? 0
                const labels = data.items.find((o) => o.progress)?.progress?.labels || [
                  '타오바오 구매',
                  '판매처 발송',
                  '집운 입고',
                  '국제 발송',
                ]
                const chips = [
                  { key: 'all', label: '전체', list: data.items },
                  ...labels.map((label, i) => ({
                    key: String(i),
                    label,
                    list: data.items.filter((o) => (o.progress?.step ?? -1) === i),
                  })),
                ]
                const none = data.items.filter((o) => !o.progress)
                if (none.length) chips.push({ key: 'none', label: '기록 없음', list: none })
                return (
                  <div
                    className={styles.settleChips}
                    role="group"
                    aria-label="진행 단계로 걸러보기"
                  >
                    {chips.map((c) => {
                      const sum = c.list.reduce((a, o) => a + total(o), 0)
                      return (
                        <button
                          key={c.key}
                          type="button"
                          className={`${styles.settleChip} ${progF === c.key ? styles.settleOn : ''}`}
                          onClick={() => set({ ps: c.key === 'all' ? null : c.key, id: null })}
                          title="판매가(고객 결제 전 총액) 합계"
                        >
                          {c.label} <b>{c.list.length}</b>
                          {sum > 0 && <small>{formatWon(sum)}</small>}
                        </button>
                      )
                    })}
                  </div>
                )
              })()}
          </div>
          {data && data.items.length === 0 && (
            <p className={styles.empty}>
              {search
                ? '검색한 번호의 주문이 없어요'
                : filter === 'all'
                  ? '접수된 주문이 없어요. "지금 가져오기"로 네이버·쿠팡 주문을 받아요.'
                  : '이 상태의 주문이 없어요'}
            </p>
          )}
          <div className={styles.rows} role="list" data-fit-list>
            {visible.map((it) =>
              !mobile ? (
                <button
                  key={it.id}
                  type="button"
                  role="listitem"
                  className={`${styles.row} ${styles.rowD} ${it.id === selected ? styles.rowOn : ''}`}
                  onClick={() => openOrder(it.id)}
                >
                  <span className={styles.mk}>
                    <i className={styles['mk_' + it.market]} />
                    {MARKETS[it.market]?.label || it.market}
                  </span>
                  <span className={styles.codeCol}>
                    <b className={styles.code}>{it.code || '코드 없음'}</b>
                    <small>{kstTime(it.paidAt || it.orderedAt)}</small>
                  </span>
                  <span className={styles.prod}>
                    <b title={it.productName}>{it.productName}</b>
                    <small>
                      {it.optionName && `${it.optionName} · `}×{it.quantity} · {it.receiver.name}
                    </small>
                  </span>
                  <span className={styles.price}>
                    {it.amount
                      ? formatWon(it.amount.total)
                      : it.totalPrice == null
                        ? '-'
                        : formatWon(it.totalPrice)}
                    <small
                      className={it.amount?.discountSeller ? styles.sellerCut : styles.weak}
                      title={
                        it.amount?.discount > 0
                          ? `할인 ${minus(it.amount.discount)} · ${burdenText(it.amount, it.market)}`
                          : undefined
                      }
                    >
                      {it.amount?.discount > 0 ? `할인 ${minus(it.amount.discount)}` : '\u00a0'}
                    </small>
                  </span>
                  {(() => {
                    const r = rowStatus(it)
                    return (
                      <span className={styles.rowState}>
                        <StatusDot tone={r.tone}>{r.text}</StatusDot>
                        <small className={r.subBad ? styles.bad : styles.weak}>
                          {r.sub || '\u00a0'}
                        </small>
                      </span>
                    )
                  })()}
                </button>
              ) : (
                <button
                  key={it.id}
                  type="button"
                  role="listitem"
                  className={`${styles.row} ${it.id === selected ? styles.rowOn : ''}`}
                  onClick={() => openOrder(it.id)}
                >
                  <MarketMark market={it.market} />
                  <span className={styles.prod}>
                    <b>
                      <span className={styles.code}>{it.code || '코드 없음'}</span> {it.productName}
                    </b>
                    <small>
                      {it.optionName && `${it.optionName} · `}×{it.quantity} · {it.receiver.name} ·{' '}
                      {kstTime(it.paidAt || it.orderedAt)}
                    </small>
                    {/* 모바일 — 셋째 줄 '다음 할 일' (utils/nextAction) */}
                    {mobile &&
                      (() => {
                        // 배송완료 · 자동 확정 예정일이 있으면 그 D-day 를 셋째 줄에 (데스크탑과 같은 문구, 2026-11-19)
                        const ad =
                          !it.claimType && it.stage === 'done' && it.settle?.stage === 'delivered'
                            ? autoDecideText(it.autoDecide)
                            : null
                        if (ad)
                          return (
                            <small
                              className={`${styles.mNextLine} ${styles['ad_' + ad.tone]}`}
                              title={ad.title}
                            >
                              배송완료 · {ad.text}
                            </small>
                          )
                        const n = nextAction(it)
                        return (
                          n && (
                            <small
                              className={`${styles.mNextLine} ${n.tone === 'danger' ? styles.bad : n.tone === 'neutral' ? styles.weak : ''}`}
                            >
                              {KIND_PREFIX[n.kind] ? `${KIND_PREFIX[n.kind]}: ` : ''}
                              {n.label}
                              {n.info && ` · ${n.info}`}
                            </small>
                          )
                        )
                      })()}
                  </span>
                  {/* 취소·반품 완료면 첫 줄 = 클레임(빨강), 둘째 줄 = 사유 (통관부호·마켓 상태는 의미가 없어 뺀다) */}
                  {it.claimType && it.stage === 'cancelled' ? (
                    <span className={styles.rowState}>
                      <StatusDot tone="danger">{claimLabel(it)}</StatusDot>
                      <small
                        className={styles.weak}
                        title={[it.claimReason, it.claimStatus].filter(Boolean).join(' · ')}
                      >
                        {it.claimReason || '사유 없음'}
                      </small>
                    </span>
                  ) : (
                    <span className={styles.rowState}>
                      <StatusDot tone={PCCC_STATUS[it.pcccStatus].tone}>
                        {PCCC_STATUS[it.pcccStatus].short}
                      </StatusDot>
                      <small className={styles.weak}>
                        {/* 처리 단계면 진행 위치 — 4칸 막대 + 지금 칸 이름 */}
                        {it.stage === 'processing' && it.progress && (
                          <span
                            className={styles.prog}
                            title={`처리 ${it.progress.step + 1}/${it.progress.total} — ${it.progress.label}`}
                          >
                            {Array.from({ length: it.progress.total }, (_, i) => (
                              <i key={i} className={i <= it.progress.step ? styles.progOn : ''} />
                            ))}
                            <b>{it.progress.label}</b>{' '}
                          </span>
                        )}
                        {it.claimType && (
                          <span
                            className={styles.claimText}
                            title={[it.claimReason, it.claimStatus].filter(Boolean).join(' · ')}
                          >
                            ● {claimLabel(it)}{' '}
                          </span>
                        )}
                        {/* 완료 단계 — '배송완료 · 구매확정 대기 중' / '구매확정 완료' (utils/nextAction, 2026-11-06) */}
                        {it.stage === 'done' &&
                          !it.claimType &&
                          (() => {
                            const n = nextAction(it)
                            const ad =
                              it.settle?.stage === 'delivered'
                                ? autoDecideText(it.autoDecide)
                                : null
                            return (
                              <>
                                {/* 예정일이 있으면 '배송완료 · 자동 확정 11/22 (D-6)' 로 짧게 — 줄이 금액 칸을 넘지 않게 */}
                                {ad
                                  ? '배송완료'
                                  : n
                                    ? `${n.label}${n.info ? ` · ${n.info}` : ''}`
                                    : ''}
                                {ad && (
                                  <span
                                    className={`${styles.adLine} ${styles['ad_' + ad.tone]}`}
                                    title={ad.title}
                                  >
                                    {' · '}
                                    <i className={styles.adDot} />
                                    {ad.text}
                                  </span>
                                )}
                              </>
                            )
                          })()}
                        {it.stage !== 'done' && !(it.stage === 'processing' && it.progress) && (
                          <>
                            {MARKET_STATUS[it.marketStatus] || it.marketStatus}
                            {it.confirmed && ' · 발주확인됨'}
                          </>
                        )}
                      </small>
                    </span>
                  )}
                  {/* 줄 높이를 모든 행에서 같게 — 둘째 줄은 할인이 없어도 자리를 둔다, 길면 말줄임(올리면 전체) */}
                  <span className={styles.price}>
                    {it.amount
                      ? formatWon(it.amount.total)
                      : it.totalPrice == null
                        ? '-'
                        : formatWon(it.totalPrice)}
                    <small
                      className={it.amount?.discountSeller ? styles.sellerCut : styles.weak}
                      title={
                        it.amount?.discount > 0
                          ? `할인 ${minus(it.amount.discount)} · ${burdenText(it.amount, it.market)}`
                          : undefined
                      }
                    >
                      {it.amount?.discount > 0
                        ? `${minus(it.amount.discount)} ${burdenText(it.amount, it.market)}`
                        : '\u00a0'}
                    </small>
                  </span>
                </button>
              ),
            )}
          </div>
        </Section>

        {/* 오른쪽 — 주문 상세 한 섹션 + 탭 (요약 · 금액 · 기록 · 주문 정보 · 마켓 원본). 스크롤 대신 탭 · 페이지 넘김 (2026-12-13 개편)
            모바일 목록 화면에서는 숨긴다 — 주문을 누르면 /orders/:id 상세 화면 */}
        <div className={`fit-col ${styles.side} ${mobile ? 'mobile-hidden' : ''}`}>
          <Section
            name="주문 상세"
            id="trace"
            sub={o ? o.code : null}
            fill="stretch"
            bodyRef={sideRef}
            action={
              detail && (
                <div className={styles.tTabs} role="tablist" aria-label="주문 상세 보기">
                  {[
                    ['summary', '요약'],
                    ['money', '금액'],
                    ['trace', `기록 ${detail.events.length}`],
                    ['detail', '주문 정보'],
                    ...(detail.raw ? [['raw', '원본']] : []),
                  ].map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={view === k}
                      className={`${styles.tTab} ${view === k ? styles.tOn : ''}`}
                      onClick={() => setView(k)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )
            }
            footer={
              detail &&
              view === 'trace' && (
                <Pager
                  page={curEp}
                  pageCount={evPages}
                  total={detail.events.length}
                  unit="건"
                  onChange={setEp}
                />
              )
            }
          >
            {!detail && (
              <p className={styles.weak}>왼쪽에서 주문 선택 시 요약 · 금액 · 기록 표시</p>
            )}
            {detail && o && view === 'summary' && (
              <div className={styles.summary}>
                <OrderProduct key={`p${o.id}`} order={o} sourcing={detail.sourcing} bare />
                <TraceProgress
                  events={detail.events}
                  hasPurchase={!!purchases?.length}
                  onPurchase={o && o.stage !== 'cancelled' ? openPurchase : undefined}
                  hasJiyun={!!jiyuns?.length}
                  onJiyun={o && o.stage !== 'cancelled' ? openJiyun : undefined}
                />
              </div>
            )}
            {detail && o && view === 'money' && (
              <OrderMoney
                key={o.id}
                order={o}
                purchases={purchases}
                jiyuns={jiyuns}
                docs={docs}
                fx={fx}
                onUpload={uploadDoc}
                onShowRaw={() => setView('raw')}
                onPurchase={openPurchase}
                onJiyun={openJiyun}
                bare
              />
            )}
            {detail && view === 'raw' && (
              <>
                <p className={styles.rawNote}>마켓이 보낸 응답 그대로예요 — 개인정보만 가렸어요.</p>
                <pre className={styles.raw}>{JSON.stringify(detail.raw, null, 2)}</pre>
              </>
            )}
            {detail && view === 'detail' && (
              <div className={styles.detail}>
                <div className={styles.dTitle}>
                  <MarketMark market={o.market} />
                  <b>{o.productName}</b>
                </div>
                <dl className={styles.kv}>
                  <dt>자사 코드</dt>
                  <dd className={styles.code}>{o.code || '-'}</dd>
                  <dt>마켓 주문번호</dt>
                  <dd>
                    {MARKETS[o.market].label} {o.orderNo}
                    <span className={styles.weak}> · 줄 {o.lineNo}</span>
                  </dd>
                  <dt>옵션 · 수량</dt>
                  <dd>
                    {o.optionName || '-'} × {o.quantity}
                  </dd>
                  <dt>결제 시각</dt>
                  <dd>{kst(o.paidAt || o.orderedAt)}</dd>
                  {o.claimType && (
                    <>
                      <dt>클레임</dt>
                      <dd className={styles.claimText}>
                        {claimLabel(o)}
                        {o.claimReason && ` · ${o.claimReason}`}
                        {o.claimAt && (
                          <span className={styles.weak}> · {kst(o.claimAt).slice(5)}</span>
                        )}
                      </dd>
                    </>
                  )}
                  <dt>마켓 상태</dt>
                  <dd>
                    {MARKET_STATUS[o.marketStatus] || o.marketStatus}
                    {o.confirmed ? ' · 발주확인됨' : ' · 발주확인 전'}
                    {o.shipDueAt &&
                      o.stage === 'received' &&
                      ` · 발송기한 ${kst(o.shipDueAt).slice(5, 10)}`}
                  </dd>
                  <dt>판매자 코드</dt>
                  <dd>{o.sellerCode || '-'}</dd>
                  <dt>수취인</dt>
                  <dd>
                    <CopyValue value={rf?.name || o.receiver.name} />
                  </dd>
                  <dt>주소</dt>
                  <dd>
                    <CopyValue
                      value={rf ? rf.address : o.receiver.address}
                      label={(rf?.zip || o.receiver.zip) && `(${rf?.zip || o.receiver.zip})`}
                    />
                  </dd>
                  <dt>통관용 전화</dt>
                  <dd>
                    <CopyValue
                      value={fmtPhone(rf?.customsPhone) || o.receiver.phone}
                      label="통관부호 검증·타오바오 주소용"
                    />
                  </dd>
                  <dt>쇼핑몰 연락처</dt>
                  <dd>
                    <CopyValue
                      value={fmtPhone(rf?.contactPhone) || o.receiver.contact_phone}
                      label={
                        (rf?.contactPhone || '').startsWith('050')
                          ? '안심번호 · 고객 연락용'
                          : '고객 연락용'
                      }
                    />
                  </dd>
                  <dt>통관부호</dt>
                  <dd className={styles.pccc}>
                    <CopyValue value={rf?.pccc || o.receiver.pccc} />
                    <StatusDot tone={PCCC_STATUS[o.pcccStatus].tone}>
                      {PCCC_STATUS[o.pcccStatus].label}
                    </StatusDot>
                  </dd>
                  <dt>검증 결과</dt>
                  <dd>
                    {o.pcccMessage || '-'}
                    {o.pcccValidTo && ` · 유효기간 ${o.pcccValidTo}`}
                    <span className={styles.weak}> · {kst(o.pcccCheckedAt)}</span>
                  </dd>
                  {/* 수입식품 구매대행 수입신고 (2026-11-11) */}
                  <dt>수입신고</dt>
                  <dd>
                    <DeclLine order={o} />
                  </dd>
                </dl>
                <div className={styles.dActs}>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={recheck}
                    disabled={busy === 'recheck'}
                  >
                    {busy === 'recheck' ? '검증 중…' : '통관부호 다시 검증'}
                  </button>
                  {o.market === 'shop' &&
                    o.confirmed &&
                    o.marketStatus !== 'DELIVERED' &&
                    o.stage !== 'cancelled' && (
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={delivered}
                        disabled={busy === 'delivered'}
                        title="국내 송장이 있는 집운 기록이 있어야 해요"
                      >
                        {busy === 'delivered' ? '표시 중…' : '배송 완료 표시'}
                      </button>
                    )}
                </div>
              </div>
            )}
            {detail && view === 'trace' && (
              <ol className={styles.events} data-fit-list>
                {detail.events.slice((curEp - 1) * eventSize, curEp * eventSize).map((e) => (
                  <EventRow
                    key={e.id}
                    event={e}
                    popOpen={popId === e.id}
                    onTogglePop={(open) => setPopId(open ? e.id : null)}
                    onPurchase={
                      e.data?.purchase_id ? () => openPurchase(e.data.purchase_id) : undefined
                    }
                    onJiyun={e.data?.jiyun_id ? () => openJiyun(e.data.jiyun_id) : undefined}
                    onDomestic={
                      e.data?.domestic_id
                        ? () => navigate(`/domestic/${e.data.domestic_id}`)
                        : undefined
                    }
                  />
                ))}
              </ol>
            )}
          </Section>
        </div>
      </div>
    </main>
  )
}
