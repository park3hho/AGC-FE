import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { getSalesSummary } from '@/api/sales'
import PageHeader from '@/components/common/PageHeader'
import Pager from '@/components/common/Pager'
import Section from '@/components/common/Section'
import { useMobile } from '@/hooks/useMobile'
import { usePagedRows } from '@/hooks/usePagedRows'
import styles from './Sales.module.css'

const MONTH_TARGET = 2000000 // 월 이익 목표 — 2027-01 사용자 "매출 1250 · 순이익 200 기준" (2026-12 는 91만 원)
const REVENUE_TARGET = 12500000 // 월 매출 목표 — 2027-01
const MARKET = { coupang: '쿠팡', naver: '네이버', shop: '자사몰' }

const won = (v) => (v == null ? '-' : `${Math.round(v).toLocaleString()}원`)
const man = (v) => (v == null ? '-' : `${(v / 10000).toFixed(v >= 1000000 ? 0 : 1)}만`)
const pct = (v) => (v == null ? '-' : `${v}%`)

// KST 오늘 · 기간 프리셋
const todayKst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)
const addDays = (s, n) => {
  const d = new Date(`${s}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const mondayOf = (s) => {
  const d = new Date(`${s}T00:00:00Z`)
  return addDays(s, -((d.getUTCDay() + 6) % 7))
}
const PRESETS = [
  ['week', '이번 주', (t) => [mondayOf(t), t]],
  ['lastweek', '지난 주', (t) => [addDays(mondayOf(t), -7), addDays(mondayOf(t), -1)]],
  ['month', '이번 달', (t) => [`${t.slice(0, 8)}01`, t]],
  [
    'lastmonth',
    '지난 달',
    (t) => {
      const first = `${t.slice(0, 8)}01`
      const end = addDays(first, -1)
      return [`${end.slice(0, 8)}01`, end]
    },
  ],
  ['all', '전체', () => [null, null]],
]

function Kpi({ label, value, sub, tone }) {
  return (
    <div className={styles.kpi} data-tone={tone}>
      <span className={styles.kpiLabel}>{label}</span>
      <b className={styles.kpiValue}>{value}</b>
      {sub && <small className={styles.kpiSub}>{sub}</small>}
    </div>
  )
}

// 날짜별 막대 — 매출(연한 막대) 위에 이익(진한 막대). 가로 스크롤 없이 칸 폭에 맞춤, 칸이 좁으면 날짜 · 건수 글자는 몇 칸마다 (2026-12-13)
// 주별로 묶기 — 월요일 시작 주 (KST 날짜), 매출·이익·건수 합 (2026-11-21 사용자)
const toWeeks = (days) => {
  const by = new Map()
  for (const d of days) {
    const k = mondayOf(d.date)
    const w = by.get(k) || { date: k, end: addDays(k, 6), lines: 0, revenue: 0, profit: 0 }
    w.lines += d.lines || 0
    w.revenue += d.revenue || 0
    w.profit += d.profit || 0
    by.set(k, w)
  }
  return [...by.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((w) => ({
      ...w,
      marginPct: w.revenue ? Math.round((w.profit / w.revenue) * 1000) / 10 : null,
    }))
}
const md = (s) => s.slice(5).replace('-', '/')
// 토·일 (날짜 문자열 기준, 시간대 영향 없음) — 막대 배경 회색 (2026-12-17 사용자)
const isWeekend = (s) => [0, 6].includes(new Date(`${s}T00:00:00Z`).getUTCDay())

function DayChart({ days, weekly, mobile }) {
  const max = Math.max(1, ...days.map((d) => d.revenue))
  const step = Math.max(1, Math.ceil(days.length / (mobile ? 8 : 31))) // 날짜 글자 간격
  const showCount = !mobile || days.length <= 16
  return (
    <div className={styles.chartWrap}>
      <div className={styles.chart} style={{ '--n': days.length }}>
        {days.map((d, i) => (
          <div
            key={d.date}
            className={`${styles.bar} ${!weekly && isWeekend(d.date) ? styles.weekend : ''}`}
            title={`${weekly ? `${d.date} ~ ${d.end} 주` : d.date} · ${d.lines}건 · 매출 ${won(d.revenue)} · 이익 ${won(d.profit)}${d.marginPct != null ? ` (${d.marginPct}%)` : ''}`}
          >
            <span className={styles.barCount}>{showCount ? d.lines || '' : ''}</span>
            <div className={styles.barTrack}>
              <i className={styles.barRev} style={{ height: `${(d.revenue / max) * 100}%` }} />
              <i
                className={`${styles.barProfit} ${d.profit < 0 ? styles.neg : ''}`}
                style={{ height: `${(Math.abs(d.profit) / max) * 100}%` }}
              />
            </div>
            <span className={styles.barDate}>
              {i % step === 0 || i === days.length - 1
                ? weekly
                  ? `${md(d.date)}~`
                  : md(d.date)
                : '\u00a0'}
            </span>
          </div>
        ))}
      </div>
      <div className={styles.legend}>
        <span>
          <i className={styles.barRev} /> 매출
        </span>
        <span>
          <i className={styles.barProfit} /> 이익
        </span>
        <span className={styles.weak}>막대 위 숫자 = 주문 건수</span>
      </div>
    </div>
  )
}

// 판매 › 매출 현황 — 섹션: 기간 · 요약 · 날짜별 · 판매처별 · 제품별 · 주문별
// 구매·집운 기록이 아직 없는 주문은 조사가·배송비 추정으로 넣고 '추정' 표시 (BE /sales/summary)
export default function SalesPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const preset = params.get('p') || 'month'
  const weekly = params.get('g') === 'week' // 날짜별 › 일별 · 주별
  const mobile = useMobile()
  // 아래 칸 보기 — 한 번에 한 섹션 (스크롤 없음, 2026-12-13). 모바일은 요약도 탭 하나
  const view = params.get('v') || (mobile ? 'summary' : 'days')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const range = useMemo(() => {
    const t = todayKst()
    if (preset === 'custom') return [params.get('from'), params.get('to')]
    return (PRESETS.find((p) => p[0] === preset) || PRESETS[2])[2](t)
  }, [preset, params])

  useEffect(() => {
    setLoading(true)
    setError('')
    getSalesSummary({ from: range[0], to: range[1] })
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [range])

  const setView = (v) => {
    const next = new URLSearchParams(params)
    next.set('v', v)
    setParams(next, { replace: true })
  }
  const setWeekly = (on) => {
    const next = new URLSearchParams(params)
    if (on) next.set('g', 'week')
    else next.delete('g')
    setParams(next, { replace: true })
  }
  const setPreset = (k) => {
    const next = new URLSearchParams()
    if (k !== 'month') next.set('p', k)
    if (weekly) next.set('g', 'week')
    if (params.get('v')) next.set('v', params.get('v'))
    setParams(next, { replace: true })
  }
  const setCustom = (from, to) => {
    const next = new URLSearchParams({ p: 'custom' })
    if (weekly) next.set('g', 'week')
    if (params.get('v')) next.set('v', params.get('v'))
    if (from) next.set('from', from)
    if (to) next.set('to', to)
    setParams(next, { replace: true })
  }

  const t = data?.total
  // 이번 달이면 월말 예상 이익 (지금까지 이익 ÷ 지난 시간 × 그 달 시간) — 당일도 하루 통째가 아니라 지난 시간만큼만 센다 (2026-12-02 사용자 "당일은 1시간 단위로 쪼개서")
  const forecast = useMemo(() => {
    if (preset !== 'month' || !t) return null
    const kstNow = Date.now() + 9 * 3600e3 // KST 를 UTC 숫자로 다룬다
    const today = todayKst()
    const [y, m] = today.split('-').map(Number)
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const elapsedHours = Math.floor((kstNow - Date.UTC(y, m - 1, 1)) / 3600e3) + 1 // 지난 시간(지금 시간대 포함)
    const passed = Math.max(24, elapsedHours) // 월 초 24시간 안은 하루로 (너무 들쭉날쭉 방지)
    return Math.round((t.profit / passed) * days * 24)
  }, [preset, t])

  const pgP = usePagedRows(data?.products, { fallback: 44, reset: [range] })
  const pgO = usePagedRows(data?.orders, { fallback: 48, reset: [range] })
  const VIEWS = [
    ...(mobile ? [['summary', '요약']] : []),
    ['days', '날짜별'],
    ['markets', '판매처별'],
    ['products', '제품별'],
    ['orders', '주문별'],
  ]

  return (
    <main className="page-flat">
      <PageHeader
        title="매출 현황"
        sub="주문일 기준 · 테스트 주문 제외 · 취소·반품은 매출 0 (환불 안 된 구매만 손실) · 구매·집운 기록 전이면 추정"
      />

      <Section name="기간" id="range" title={false}>
        <div className={styles.filters}>
          <div className={styles.chips} role="group" aria-label="기간">
            {PRESETS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`${styles.chip} ${preset === k ? styles.chipOn : ''}`}
                onClick={() => setPreset(k)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className={styles.dates}>
            <input
              type="date"
              className="form-input"
              aria-label="시작일"
              value={range[0] || ''}
              onChange={(e) => setCustom(e.target.value, range[1])}
            />
            <span>~</span>
            <input
              type="date"
              className="form-input"
              aria-label="종료일"
              value={range[1] || ''}
              onChange={(e) => setCustom(range[0], e.target.value)}
            />
          </div>
        </div>
        {error && <p className="form-error">{error}</p>}
      </Section>

      <Section
        name="요약"
        id="summary"
        title={false}
        plain
        className={mobile && view !== 'summary' ? 'mobile-hidden' : ''}
      >
        <div className={styles.kpis} aria-busy={loading}>
          <Kpi label="매출" value={t ? man(t.revenue) : '-'} sub={t ? won(t.revenue) : ''} />
          <Kpi
            label="이익"
            value={t ? man(t.profit) : '-'}
            sub={t ? won(t.profit) : ''}
            tone={t && t.profit < 0 ? 'danger' : 'success'}
          />
          <Kpi
            label="마진율"
            value={t ? pct(t.marginPct) : '-'}
            sub={t ? `정산 ${man(t.settlement)} · 원가 ${man(t.purchase + t.jiyun)}` : ''}
            tone="primary"
          />
          <Kpi
            label="주문"
            value={t ? `${t.orders}건` : '-'}
            sub={t ? `상품 ${t.lines}줄${t.cancelled ? ` · 취소 ${t.cancelled}` : ''}` : ''}
          />
          <Kpi
            label="건당 이익"
            value={t && t.lines ? won(t.profit / t.lines) : '-'}
            sub={t && t.lines ? `건당 매출 ${won(t.revenue / t.lines)}` : ''}
          />

          {forecast != null && (
            <Kpi
              label="이번 달 예상 이익"
              value={man(forecast)}
              sub={`목표 ${man(MONTH_TARGET)} 대비 ${Math.round((forecast / MONTH_TARGET) * 100)}%`}
              tone={forecast >= MONTH_TARGET ? 'success' : 'warning'}
            />
          )}
        </div>
        {forecast != null && (
          <div
            className={`${styles.goal} ${styles.goalRev}`}
            title={`이번 달 매출 ${won(t.revenue)} / 목표 ${won(REVENUE_TARGET)}`}
          >
            <i style={{ width: `${Math.min(100, (t.revenue / REVENUE_TARGET) * 100)}%` }} />
            <span>
              매출 목표 {man(REVENUE_TARGET)} 중 지금 {man(t.revenue)} (
              {Math.round((t.revenue / REVENUE_TARGET) * 100)}%)
            </span>
          </div>
        )}
        {forecast != null && (
          <div
            className={styles.goal}
            title={`이번 달 이익 ${won(t.profit)} / 목표 ${won(MONTH_TARGET)}`}
          >
            <i style={{ width: `${Math.min(100, (t.profit / MONTH_TARGET) * 100)}%` }} />
            <i
              className={styles.goalFc}
              style={{ width: `${Math.min(100, (forecast / MONTH_TARGET) * 100)}%` }}
            />
            <span>
              이익 목표 {man(MONTH_TARGET)} 중 지금 {man(t.profit)} (
              {Math.round((t.profit / MONTH_TARGET) * 100)}%)
            </span>
          </div>
        )}
        {t?.estimatedLines > 0 && (
          <p className={styles.note}>
            구매·집운 기록 전이라 원가 추정 주문 {t.estimatedLines}건 포함 — 기록이 들어오면 실제
            값으로 바뀜
          </p>
        )}
      </Section>

      <div className={styles.vtabs} role="tablist" aria-label="보기">
        {VIEWS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={view === k}
            className={view === k ? styles.vOn : ''}
            onClick={() => setView(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 모바일 요약 탭에도 날짜별 그래프 (2026-12-23) */}
      {(view === 'days' || view === 'summary') && (
        <Section
          name="날짜별"
          id="days"
          sub={
            data &&
            (weekly ? `${toWeeks(data.days).length}주 · 월요일 시작` : `${data.days.length}일`)
          }
          action={
            <div className={styles.chips} role="group" aria-label="일별 · 주별">
              {[
                [false, '일별'],
                [true, '주별'],
              ].map(([on, label]) => (
                <button
                  key={label}
                  type="button"
                  className={`${styles.chip} ${weekly === on ? styles.chipOn : ''}`}
                  onClick={() => setWeekly(on)}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        >
          {data && data.days.length > 0 ? (
            <DayChart
              days={weekly ? toWeeks(data.days) : data.days}
              weekly={weekly}
              mobile={mobile}
            />
          ) : (
            <p className={styles.empty}>주문 없음</p>
          )}
        </Section>
      )}

      {view === 'markets' && (
        <Section name="판매처별" id="markets" flush>
          <div className={styles.table}>
            <div className={`${styles.row} ${styles.mrow} ${styles.head}`}>
              <span>판매처</span>
              <span className={styles.num}>건수</span>
              <span className={styles.num}>매출</span>
              <span className={styles.num}>이익</span>
              <span className={styles.num}>마진</span>
            </div>
            {(data?.markets || []).map((m) => (
              <div key={m.market} className={`${styles.row} ${styles.mrow}`}>
                <b>{m.label}</b>
                <span className={styles.num}>
                  {m.lines}
                  {m.cancelled ? (
                    <small className={styles.weak}> (취소 {m.cancelled})</small>
                  ) : null}
                </span>
                <span className={styles.num}>{won(m.revenue)}</span>
                <span className={`${styles.num} ${m.profit < 0 ? styles.bad : ''}`}>
                  {won(m.profit)}
                </span>
                <span className={styles.num}>{pct(m.marginPct)}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {view === 'products' && (
        <Section
          name="제품별"
          id="products"
          sub={data && `${data.products.length}개 · 이익 순`}
          flush
          fill="stretch"
          bodyRef={pgP.ref}
          footer={<Pager {...pgP.pager} unit="개" />}
        >
          <div className={styles.table}>
            <div className={`${styles.row} ${styles.prow} ${styles.head}`} data-fit-head>
              <span>제품</span>
              <span className={styles.num}>건수</span>
              <span className={styles.num}>매출</span>
              <span className={styles.num}>이익</span>
              <span className={styles.num}>마진</span>
            </div>
            {pgP.visible.map((p) => (
              <div key={p.key} className={`${styles.row} ${styles.prow}`} data-fit-row>
                <span className={styles.main}>
                  <b>{p.title}</b>
                  <small className={styles.mono}>{p.key}</small>
                </span>
                <span className={styles.num}>{p.lines}</span>
                <span className={styles.num}>{won(p.revenue)}</span>
                <span className={`${styles.num} ${p.profit < 0 ? styles.bad : ''}`}>
                  {won(p.profit)}
                </span>
                <span
                  className={`${styles.num} ${p.marginPct != null && p.marginPct < 10 ? styles.warn : ''}`}
                >
                  {pct(p.marginPct)}
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {view === 'orders' && (
        <Section
          name="주문별"
          id="orders"
          sub={data && `${data.orders.length}줄 · 최근 순`}
          flush
          fill="stretch"
          bodyRef={pgO.ref}
          footer={<Pager {...pgO.pager} unit="줄" />}
        >
          {data && data.orders.length === 0 && <p className={styles.empty}>주문 없음</p>}
          {data && data.orders.length > 0 && (
            <div className={styles.table} role="table" aria-label="주문별 이익">
              <div
                className={`${styles.row} ${styles.orow} ${styles.head}`}
                role="row"
                data-fit-head
              >
                <span role="columnheader">주문</span>
                <span role="columnheader">상품</span>
                <span role="columnheader" className={styles.num}>
                  매출
                </span>
                <span role="columnheader" className={styles.num}>
                  정산
                </span>
                <span role="columnheader" className={styles.num}>
                  구매
                </span>
                <span role="columnheader" className={styles.num}>
                  집운
                </span>
                <span role="columnheader" className={styles.num}>
                  이익
                </span>
                <span role="columnheader" className={styles.num}>
                  마진
                </span>
              </div>
              {pgO.visible.map((o) => (
                <div
                  key={o.id}
                  role="row"
                  data-fit-row
                  tabIndex={0}
                  className={`${styles.row} ${styles.orow} ${styles.click} ${o.cancelled ? styles.cancel : ''}`}
                  onClick={() => navigate(`/orders/${o.id}`)}
                  onKeyDown={(e) => e.key === 'Enter' && navigate(`/orders/${o.id}`)}
                >
                  <span role="cell" className={styles.main}>
                    <b className={styles.mono}>{o.code}</b>
                    <small>
                      {o.date.slice(5).replace('-', '/')} · {MARKET[o.market] || o.market}
                      {o.cancelled ? ' · 취소' : ''}
                    </small>
                  </span>
                  <span role="cell" className={styles.main}>
                    <b>{o.productName}</b>
                    <small>
                      {o.optionName}
                      {o.quantity > 1 ? ` ×${o.quantity}` : ''}
                    </small>
                  </span>
                  <span role="cell" className={styles.num} data-label="매출">
                    {won(o.revenue)}
                  </span>
                  <span role="cell" className={styles.num} data-label="정산">
                    {won(o.settlement)}
                    {o.estimated.includes('settlement') && (
                      <em title="쿠팡 정산 전 — 수수료율로 계산">추정</em>
                    )}
                  </span>
                  <span role="cell" className={styles.num} data-label="구매">
                    {won(o.purchase)}
                    {o.estimated.includes('purchase') && (
                      <em title="타오바오 구매 전 — 조사가로 계산">추정</em>
                    )}
                  </span>
                  <span role="cell" className={styles.num} data-label="집운">
                    {won(o.jiyun)}
                    {o.estimated.includes('jiyun') && (
                      <em title="집운 결제 전 — 배송비 추정">추정</em>
                    )}
                  </span>
                  <span
                    role="cell"
                    className={`${styles.num} ${o.profit < 0 ? styles.bad : ''}`}
                    data-label="이익"
                  >
                    <b>{won(o.profit)}</b>
                  </span>
                  <span role="cell" className={styles.num} data-label="마진">
                    {pct(o.marginPct)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}
    </main>
  )
}
