import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { getShopAnalytics } from '@/api/shopAnalytics'
import PageHeader from '@/components/common/PageHeader'
import Pager from '@/components/common/Pager'
import Section from '@/components/common/Section'
import { useMobile } from '@/hooks/useMobile'
import { usePagedRows } from '@/hooks/usePagedRows'
import s from './Sales.module.css'
import a from './ShopAnalytics.module.css'

const won = (v) => (v == null ? '-' : `${Math.round(v).toLocaleString()}원`)
const num = (v) => (v == null ? '-' : v.toLocaleString())
const DEVICE = { mobile: '휴대폰', tablet: '태블릿', desktop: 'PC' }
const dur = (sec) =>
  sec == null ? '-' : sec < 60 ? `${sec}초` : `${Math.floor(sec / 60)}분 ${sec % 60}초`

const todayKst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)
const addDays = (d, n) => {
  const x = new Date(`${d}T00:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
const PRESETS = [
  ['today', '오늘', (t) => [t, t]],
  ['7', '최근 7일', (t) => [addDays(t, -6), t]],
  ['30', '최근 30일', (t) => [addDays(t, -29), t]],
  ['month', '이번 달', (t) => [`${t.slice(0, 8)}01`, t]],
]

function Kpi({ label, value, sub, tone }) {
  return (
    <div className={s.kpi} data-tone={tone}>
      <span className={s.kpiLabel}>{label}</span>
      <b className={s.kpiValue}>{value}</b>
      {sub && <small className={s.kpiSub}>{sub}</small>}
    </div>
  )
}

// 날짜별 — 방문자(막대) · 위 숫자 = 주문 건수
function DayChart({ days, mobile }) {
  const max = Math.max(1, ...days.map((d) => d.visitors))
  const step = Math.max(1, Math.ceil(days.length / (mobile ? 8 : 31))) // 칸이 좁으면 날짜 · 숫자는 몇 칸마다
  const dense = step > 1
  return (
    <div className={s.chartWrap}>
      <div className={`${s.chart} ${a.chart}`} style={{ '--n': days.length }}>
        {days.map((d, i) => (
          <div
            key={d.date}
            className={s.bar}
            title={`${d.date} · 방문자 ${d.visitors} · 열람 ${d.views} · 주문 ${d.orders}건 ${won(d.revenue)}`}
          >
            <span className={s.barCount}>
              {d.orders ? (dense ? d.orders : `${d.orders}건`) : ''}
            </span>
            <div className={s.barTrack}>
              <i className={a.barVisit} style={{ height: `${(d.visitors / max) * 100}%` }} />
            </div>
            <span className={a.barVal}>{dense ? '' : d.visitors || ''}</span>
            <span className={s.barDate}>
              {i % step === 0 || i === days.length - 1
                ? d.date.slice(5).replace('-', '/')
                : '\u00a0'}
            </span>
          </div>
        ))}
      </div>
      <div className={s.legend}>
        <span>
          <i className={a.barVisit} /> 방문자
        </span>
        <span className={s.weak}>막대 위 = 결제된 주문</span>
      </div>
    </div>
  )
}

// 가로 막대 목록 — 섹션 높이만큼만 보이고 나머지는 페이지 넘김 (스크롤 없음, 2026-12-13)
//   rows: Array<{ key, name, value, sub }>
function HList({ name, id, sub, rows, max, footer, children }) {
  const pg = usePagedRows(rows, { fallback: 34 })
  return (
    <Section
      name={name}
      id={id}
      sub={sub}
      flush
      fill="stretch"
      bodyRef={pg.ref}
      footer={
        <>
          <Pager {...pg.pager} unit="개" />
          {footer}
        </>
      }
    >
      {rows.length === 0 && <p className={s.empty}>기록 없음</p>}
      {pg.visible.map((x) => (
        <HBar key={x.key} name={x.name} value={x.value} max={max} sub={x.sub} />
      ))}
      {children}
    </Section>
  )
}

// 가로 막대 줄 — 이름 · 막대 · 숫자
function HBar({ name, value, max, sub }) {
  return (
    <div className={a.hrow} data-fit-row>
      <span className={a.hname} title={name}>
        {name}
      </span>
      <span className={a.htrack}>
        <i style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
      </span>
      <span className={s.num}>
        {num(value)}
        {sub && <small className={s.weak}> {sub}</small>}
      </span>
    </div>
  )
}

// 판매 › 자사몰 분석 — 섹션: 기간 · 요약 · 날짜별 · 유입 경로 · 구매 단계 · 많이 본 상품 · 많이 본 화면 · 기기
// 자사몰(eidofood.com) 손님 브라우저가 보낸 방문 기록 (SHOP-FE lib/track.js) + 결제 주문. 봇 제외 · 개인정보 없음
export default function ShopAnalyticsPage() {
  const [params, setParams] = useSearchParams()
  const preset = params.get('p') || '7'
  const showAll = params.get('all') === '1' // 기본 = 국내 손님만 (해외 봇 · 우리 계정 제외)
  const mobile = useMobile()
  // 아래 칸 보기 — 한 번에 한 묶음 (스크롤 없음, 2026-12-13). 모바일은 섹션 하나씩
  const VIEWS = mobile
    ? [
        ['summary', '요약'],
        ['days', '날짜별'],
        ['sources', '유입'],
        ['funnel', '구매 단계'],
        ['products', '상품'],
        ['pages', '화면'],
        ['devices', '기기'],
        ['traffic', '무효'],
        ['detail', '무효 상세'],
      ]
    : [
        ['days', '날짜별'],
        ['flow', '유입 · 구매 단계 · 기기'],
        ['content', '많이 본 상품 · 화면'],
        ['traffic', '무효 트래픽'],
        ['detail', '무효 상세'],
      ]
  const view = VIEWS.some((v) => v[0] === params.get('v')) ? params.get('v') : VIEWS[0][0]
  const on = (...ids) => ids.includes(view)
  const [listKey, setListKey] = useState('reasons') // 무효 상세 › 목록
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const range = useMemo(() => {
    if (preset === 'custom') return [params.get('from'), params.get('to')]
    return (PRESETS.find((p) => p[0] === preset) || PRESETS[1])[2](todayKst())
  }, [preset, params])

  useEffect(() => {
    setLoading(true)
    setError('')
    getShopAnalytics({ from: range[0], to: range[1], all: showAll })
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [range, showAll])

  const keepAll = {
    ...(showAll ? { all: '1' } : {}),
    ...(params.get('v') ? { v: params.get('v') } : {}),
  }
  const setView = (v) => setParams({ ...Object.fromEntries(params), v }, { replace: true })
  const setPreset = (k) => setParams(k === '7' ? keepAll : { p: k, ...keepAll }, { replace: true })
  const setCustom = (from, to) =>
    setParams(
      { p: 'custom', ...(from && { from }), ...(to && { to }), ...keepAll },
      { replace: true },
    )
  const setShowAll = (on) => {
    const next = Object.fromEntries(params)
    if (on) next.all = '1'
    else delete next.all
    setParams(next, { replace: true })
  }

  const t = data?.total
  const f0 = data?.funnel?.[0]?.sessions || 0
  const srcMax = Math.max(0, ...(data?.sources || []).map((x) => x.sessions))
  const pageMax = Math.max(0, ...(data?.pages || []).map((x) => x.views))
  const prodMax = Math.max(0, ...(data?.products || []).map((x) => x.views))
  const devMax = Math.max(0, ...(data?.devices || []).map((x) => x.visitors))
  const empty = data && t.sessions === 0
  const tr = data?.traffic
  const rowsOf = (list, k, val, nm, sub) =>
    (list || []).map((x) => ({
      key: x[k],
      name: nm ? nm(x) : x.name,
      value: x[val],
      sub: sub ? sub(x) : '',
    }))
  const DETAIL = tr
    ? [
        ['reasons', '무효 이유', rowsOf(tr.reasons, 'key', 'hits')],
        ['agents', '무효 에이전트', rowsOf(tr.agents, 'name', 'hits')],
        ['paths', '찔러 본 주소', rowsOf(tr.paths, 'path', 'hits', (x) => x.path)],
        [
          'countries',
          '무효 국가',
          rowsOf(tr.countries, 'code', 'hits', (x) => (x.code === '?' ? '알 수 없음' : x.code)),
        ],
        ['crawlers', '검색 · 미리보기 봇', rowsOf(tr.crawlers, 'name', 'hits')],
      ]
    : []
  const detail = DETAIL.find((d) => d[0] === listKey) || DETAIL[0]

  return (
    <main className="page-flat">
      <PageHeader
        title="자사몰 분석"
        sub="eidofood.com 방문 기록 · 기본은 국내 손님만 · 주문·매출은 결제 완료 기준(시험 결제 제외)"
        action={
          data && (
            <span className={a.live} title="최근 30분 안에 움직인 방문자">
              <i data-on={data.live > 0} /> 지금 {data.live}명
            </span>
          )
        }
      />

      <Section name="기간" id="range" title={false}>
        <div className={s.filters}>
          <div className={s.chips} role="group" aria-label="기간">
            {PRESETS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`${s.chip} ${preset === k ? s.chipOn : ''}`}
                onClick={() => setPreset(k)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className={s.chips} role="group" aria-label="누구까지">
            <button
              type="button"
              className={`${s.chip} ${!showAll ? s.chipOn : ''}`}
              onClick={() => setShowAll(false)}
            >
              국내 손님만
            </button>
            <button
              type="button"
              className={`${s.chip} ${showAll ? s.chipOn : ''}`}
              onClick={() => setShowAll(true)}
            >
              전체
            </button>
          </div>
          <div className={s.dates}>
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
        <div className={s.kpis} aria-busy={loading}>
          <Kpi
            label="방문자"
            value={t ? num(t.visitors) : '-'}
            sub={t ? `세션 ${num(t.sessions)}` : ''}
            tone="primary"
          />
          <Kpi
            label="화면 열람"
            value={t ? num(t.views) : '-'}
            sub={t?.viewsPerSession != null ? `세션당 ${t.viewsPerSession}` : ''}
          />
          <Kpi
            label="바로 나감"
            value={t?.bouncePct != null ? `${t.bouncePct}%` : '-'}
            sub={t ? `머문 시간 중간값 ${dur(t.medianSec)}` : ''}
            tone={t?.bouncePct > 70 ? 'warning' : undefined}
          />
          <Kpi
            label="주문"
            value={t ? `${t.orders}건` : '-'}
            sub={t ? won(t.revenue) : ''}
            tone="success"
          />
          <Kpi
            label="구매 전환율"
            value={t?.conversionPct != null ? `${t.conversionPct}%` : '-'}
            sub="주문 ÷ 세션"
          />
        </div>
        {data && !data.filter.all && data.filter.foreign + data.filter.internal > 0 && (
          <p className={s.note}>
            뺀 방문자: 해외 접속 {data.filter.foreign}명 (봇 · 크롤러로 보임) · 우리 계정{' '}
            {data.filter.internal}명 (테스트 · 심사 · 대표). ‘전체’로 같이 보기.
          </p>
        )}
        {empty && (
          <p className={s.note}>
            이 기간 방문 기록 없음.
            {data.trackingSince
              ? ` 기록은 ${data.trackingSince.slice(0, 10)}부터.`
              : ' 방문 기록은 2026-11-15부터 — 그 전 기간은 비어 있음.'}
          </p>
        )}
      </Section>

      <div className={s.vtabs} role="tablist" aria-label="보기">
        {VIEWS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={view === k}
            className={view === k ? s.vOn : ''}
            onClick={() => setView(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {on('days') && (
        <Section name="날짜별" id="days" sub={data && `${data.days.length}일`}>
          {data && <DayChart days={data.days} mobile={mobile} />}
        </Section>
      )}

      {on('flow', 'content', 'sources', 'funnel', 'products', 'pages', 'devices') && data && (
        <div className={`fit-row ${a.cols}`} data-n={mobile ? 1 : on('flow') ? 3 : 2}>
          {on('flow', 'sources') && (
            <HList
              name="유입 경로"
              id="sources"
              sub="세션 · 장바구니 · 주문"
              max={srcMax}
              rows={rowsOf(data.sources, 'name', 'sessions', null, (x) =>
                x.carts || x.orders ? `· 담음 ${x.carts} · 주문 ${x.orders}` : '',
              )}
            />
          )}
          {on('flow', 'funnel') && (
            <HList
              name="구매 단계"
              id="funnel"
              sub="세션 기준"
              max={f0}
              rows={(data.funnel || []).map((x, i) => ({
                key: x.key,
                name: x.label,
                value: x.sessions,
                sub: i > 0 && f0 ? `· ${Math.round((x.sessions / f0) * 100)}%` : '',
              }))}
            />
          )}
          {on('flow', 'devices') && (
            <HList
              name="기기"
              id="devices"
              sub="방문자"
              max={devMax}
              rows={rowsOf(data.devices, 'name', 'visitors', (x) => DEVICE[x.name] || x.name)}
              footer={
                (data.browsers || []).length > 0 && (
                  <p className={a.foot}>
                    {data.browsers.map((b) => `${b.name} ${b.visitors}`).join(' · ')}
                  </p>
                )
              }
            />
          )}
          {on('content', 'products') && (
            <HList
              name="많이 본 상품"
              id="products"
              sub="본 세션 · 담은 세션"
              max={prodMax}
              rows={rowsOf(data.products, 'code', 'views', null, (x) =>
                x.carts ? `· 담음 ${x.carts}` : '',
              )}
            />
          )}
          {on('content', 'pages') && (
            <HList
              name="많이 본 화면"
              id="pages"
              max={pageMax}
              rows={rowsOf(data.pages, 'name', 'views')}
            />
          )}
        </div>
      )}

      {on('traffic') && (
        <Section
          name="자사몰 분석 › 무효 트래픽"
          id="traffic"
          sub={
            tr && tr.total
              ? `서버 요청 ${num(tr.total)} · 무효 ${num(tr.kinds.invalid)} (${tr.invalid_pct}%)`
              : '서버가 받은 요청 — 봇 · 스캐너까지 (2026-11-18부터)'
          }
        >
          {tr && tr.total === 0 ? (
            <p className={s.empty}>쌓인 요청 없음. 서버가 받은 요청을 1분마다 모아 저장.</p>
          ) : (
            tr && (
              <>
                <div className={a.trafficKinds}>
                  <Kpi label="정상 (손님 브라우저)" value={num(tr.kinds.valid)} />
                  <Kpi
                    label="검색 · 미리보기 봇"
                    value={num(tr.kinds.crawler)}
                    sub="구글 · 네이버 등 — 쓸모 있는 봇"
                  />
                  <Kpi
                    label="무효"
                    value={num(tr.kinds.invalid)}
                    sub={`전체의 ${tr.invalid_pct ?? 0}%`}
                    tone="danger"
                  />
                </div>
                <div className={a.trafficDays}>
                  {tr.days.map((d, i) => {
                    const t = d.valid + d.crawler + d.invalid
                    const step = Math.max(1, Math.ceil(tr.days.length / (mobile ? 7 : 31)))
                    const lab = i % step === 0 || i === tr.days.length - 1
                    return (
                      <div
                        key={d.date}
                        className={a.trafficDay}
                        title={`${d.date} · 정상 ${d.valid} · 검색 봇 ${d.crawler} · 무효 ${d.invalid}`}
                      >
                        <div className={a.trafficStack}>
                          {t > 0 && (
                            <>
                              <i data-k="invalid" style={{ flex: d.invalid }} />
                              <i data-k="crawler" style={{ flex: d.crawler }} />
                              <i data-k="valid" style={{ flex: d.valid }} />
                            </>
                          )}
                        </div>
                        <span>{lab ? d.date.slice(5) : '\u00a0'}</span>
                        <b>{t && (step === 1 || lab) ? num(t) : ''}</b>
                      </div>
                    )
                  })}
                </div>
                <p className={a.foot}>
                  무효 = 검색엔진이 아닌 봇 · 스캐너(.env · wp-admin 같은 없는 파일 찔러보기) · 과다
                  요청 · 없는 주소 · 브라우저 정보 없음. 방문 기록(위 숫자)에는 안 들어가고 서버
                  부담만 줌. 많아지면 '무효 상세' 목록으로 막을 대상 결정.
                </p>
              </>
            )
          )}
        </Section>
      )}

      {on('detail') && tr && (
        <div className={s.chips} role="group" aria-label="무효 상세 목록">
          {DETAIL.map(([k, label, rows]) => (
            <button
              key={k}
              type="button"
              className={`${s.chip} ${detail[0] === k ? s.chipOn : ''}`}
              onClick={() => setListKey(k)}
            >
              {label} {rows.length}
            </button>
          ))}
        </div>
      )}
      {on('detail') && tr && detail && (
        <HList
          key={detail[0]}
          name={detail[1]}
          id="detail"
          sub={`${detail[2].length}개`}
          max={detail[2][0]?.value || 0}
          rows={detail[2]}
        />
      )}
    </main>
  )
}
