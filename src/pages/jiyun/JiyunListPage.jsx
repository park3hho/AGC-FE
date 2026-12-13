import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { getJiyunBoxes, getJiyunList } from '@/api/jiyun'
import PageHeader from '@/components/common/PageHeader'
import FilterBar from '@/components/common/FilterBar'
import Pager from '@/components/common/Pager'
import Section from '@/components/common/Section'
import {
  CHARGED_STATUS,
  JIYUN_STATUS,
  MARKETS,
  PAY_METHOD,
  TRANSPORTS,
} from '@/constants/orderConst'
import { useMobile } from '@/hooks/useMobile'
import { usePagedRows } from '@/hooks/usePagedRows'
import styles from '../purchases/Purchases.module.css'

// 모바일 글자 탭 4개 — 나머지(취소)는 필터 시트
const M_TABS = [
  ['all', '전체'],
  ['requested', '요청'],
  ['dispatched', '출고'],
  ['problem', '문제'],
]

// 'MM-DD HH:mm' (KST)
const kst = (iso) =>
  iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(5, 16) : '-'

// 결제 대기 상자 → 받는 사람별 (목업 B, 2026-11-27) — 결제 가능 상자가 있는 사람이 위
const groupBoxes = (boxes) => {
  const m = new Map()
  for (const b of boxes) {
    const g = m.get(b.receiver) || { receiver: b.receiver, boxes: [], weightG: 0, feeCny: 0 }
    g.boxes.push(b)
    g.weightG += b.weightG || 0
    g.feeCny = Math.round((g.feeCny + (b.feeCny || 0)) * 100) / 100
    m.set(b.receiver, g)
  }
  return [...m.values()].sort((x, y) => y.boxes.some((b) => b.ready) - x.boxes.some((b) => b.ready))
}

// 판매 › 집운 기록 — 섹션: 검색·필터 · 결제 대기 상자 · 집운 목록
// 집운(배대지)에 배송 요청하고 배송비를 낸 기록 전체 — 출고 · H B/L · 국내 송장까지. 추가는 주문 접수의 고객 주문 추적 기록에서 한다
export default function JiyunListPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const mobile = useMobile()

  const status = params.get('status') || 'all'
  const q = params.get('q') || ''

  const [boxes, setBoxes] = useState(null)
  useEffect(() => {
    getJiyunBoxes()
      .then(setBoxes)
      .catch(() => setBoxes([]))
  }, [])
  useEffect(() => {
    getJiyunList({ limit: 500 })
      .then(setItems)
      .catch((err) => setError(err.message))
  }, [])

  const set = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (!v || v === 'all' ? next.delete(k) : next.set(k, v)))
    setParams(next, { replace: true })
  }

  const counts = useMemo(() => {
    const c = { all: items?.length || 0 }
    for (const j of items || []) c[j.status] = (c[j.status] || 0) + 1
    return c
  }, [items])

  const rows = useMemo(() => {
    const word = q.trim().toLowerCase()
    return (items || []).filter(
      (j) =>
        (status === 'all' || j.status === status) &&
        (!word ||
          [
            j.jiyunNo,
            j.bundleCode,
            j.hbl,
            j.krTrackingNo,
            j.order.code,
            j.order.orderNo,
            j.order.productName,
            ...j.packages,
          ].some((v) => (v || '').toLowerCase().includes(word))),
    )
  }, [items, status, q])

  // 스크롤 없음 (2026-12-13): 결제 대기 상자 · 집운 목록을 탭으로 한 번에 하나, 둘 다 페이지 넘김
  const view = params.get('view') || 'boxes'
  const groups = useMemo(() => (boxes ? groupBoxes(boxes) : []), [boxes])
  const bg = usePagedRows(groups, { fallback: 160 })
  const pg = usePagedRows(rows, { fallback: 64, reset: [status, q] })
  const viewTabs = (
    <span className={styles.ttabs} role="tablist" aria-label="보기">
      {[
        ['boxes', `결제 대기 상자 ${boxes ? boxes.length : ''}`],
        ['list', `집운 목록 ${items ? rows.length : ''}`],
      ].map(([k, label]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={view === k}
          className={`${styles.ttab} ${view === k ? styles.ttabOn : ''}`}
          onClick={() => set({ view: k === 'boxes' ? null : k })}
        >
          {label}
        </button>
      ))}
    </span>
  )

  return (
    <main className="page-flat">
      <PageHeader
        title="집운 기록"
        sub="집운 배송 요청 · 배송비 결제 · 출고 · 국내 송장"
        action={
          <span style={{ display: 'flex', gap: 8 }}>
            <button className="btn-primary btn-md" onClick={() => navigate('/jiyun/bundle')}>
              묶어서 보내기
            </button>
            <button className="btn-secondary btn-md" onClick={() => navigate('/orders')}>
              주문 접수에서 집운 기록 추가
            </button>
          </span>
        }
      />

      <Section name="검색·필터" id="filters" title={false}>
        {mobile ? (
          <div className={styles.mFilters}>
            <div className={styles.ttabs} role="tablist" aria-label="집운 상태">
              {M_TABS.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={status === k}
                  className={`${styles.ttab} ${status === k ? styles.ttabOn : ''}`}
                  onClick={() => set({ status: k })}
                >
                  {label} <small>{counts[k] || 0}</small>
                </button>
              ))}
            </div>
            <FilterBar
              active={status === 'cancelled' ? 1 : 0}
              onReset={() => set({ status: 'all' })}
              count={`${rows.length}건 보기`}
              search={
                <input
                  className="form-input"
                  placeholder="집운 번호 · H B/L · 송장 · OR 코드"
                  aria-label="집운 기록 검색"
                  value={q}
                  onChange={(e) => set({ q: e.target.value })}
                />
              }
            >
              <select
                className="form-input"
                aria-label="집운 상태"
                value={status}
                onChange={(e) => set({ status: e.target.value })}
              >
                <option value="all">상태 전체 {counts.all}</option>
                {Object.entries(JIYUN_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label} {counts[k] || 0}
                  </option>
                ))}
              </select>
            </FilterBar>
          </div>
        ) : (
          <div className={styles.filters}>
            <input
              className={`form-input ${styles.search}`}
              placeholder="집운 번호 · H B/L · 국내 송장 · 중국 운송장 · OR 코드 · 상품명"
              aria-label="집운 기록 검색"
              value={q}
              onChange={(e) => set({ q: e.target.value })}
            />
            <select
              className={`form-input ${styles.statusSel}`}
              value={status}
              onChange={(e) => set({ status: e.target.value })}
              aria-label="집운 상태로 거르기"
            >
              <option value="all">상태 전체 {counts.all}</option>
              {Object.entries(JIYUN_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label} {counts[k] || 0}
                </option>
              ))}
            </select>
          </div>
        )}
        {error && <p className="form-error">{error}</p>}
      </Section>

      {view === 'boxes' && (
        <Section
          name="결제 대기 상자"
          id="boxes"
          title={false}
          action={viewTabs}
          fill="stretch"
          bodyRef={bg.ref}
          footer={<Pager {...bg.pager} unit="명" />}
        >
          {boxes && boxes.length === 0 && <p className={styles.empty}>결제 대기 상자 없음</p>}
          {boxes && boxes.length > 0 && (
            <div className={styles.boxList}>
              {bg.visible.map((g) => (
                <div key={g.receiver} className={styles.rcv} data-fit-row>
                  <div className={styles.rcvHead}>
                    <b>{g.receiver}</b>
                    <small className={styles.num}>
                      {g.boxes.length}상자 · {(g.weightG / 1000).toFixed(1)}kg · 예상 ¥{g.feeCny}
                    </small>
                  </div>
                  <div className={styles.lanes}>
                    {g.boxes.map((b) => {
                      const kg = (b.weightG || 0) / 1000
                      const ready = b.ready
                      return (
                        <div key={b.code} className={styles.lane}>
                          <div className={styles.laneTop}>
                            <b className={styles.mono}>{b.code}</b>
                            <small className={styles.num}>
                              {b.feeCny != null ? `¥${b.feeCny}` : '-'}
                            </small>
                          </div>
                          <div className={styles.kgBar}>
                            <i style={{ width: `${Math.min(100, (kg / 30) * 100)}%` }} />
                          </div>
                          <div className={styles.laneTop}>
                            <small className={styles.num}>
                              {b.weightG ? `${kg.toFixed(1)} / 30kg` : '무게 미확인'} · 입고{' '}
                              {b.arrived}/{b.total}
                            </small>
                            <span
                              className={styles.st}
                              data-tone={
                                ready ? 'success' : b.status === 'confirmed' ? 'warning' : 'primary'
                              }
                            >
                              <i />
                              {ready ? '입고 완료 · 결제 가능' : b.statusLabel}
                            </span>
                          </div>
                          <ul className={styles.laneItems}>
                            {b.contents.length ? (
                              b.contents.map((c, k) => (
                                <li key={k} title={`${c.orderCode} ${c.label}`}>
                                  <span>
                                    <span className={styles.mono}>
                                      {c.orderCode.replace(/^OR-/, '')}
                                    </span>{' '}
                                    {c.label}
                                  </span>
                                  <b className={styles.num}>×{c.units}</b>
                                </li>
                              ))
                            ) : (
                              <li>
                                <span>구성 미확인</span>
                              </li>
                            )}
                          </ul>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}
      {view === 'list' && (
        <Section
          name="집운 목록"
          id="list"
          title={false}
          action={viewTabs}
          flush
          fill="stretch"
          bodyRef={pg.ref}
          footer={<Pager {...pg.pager} unit="건" />}
        >
          {items && rows.length === 0 && (
            <p className={styles.empty}>
              {items.length === 0
                ? '아직 집운 기록이 없어요. 주문 접수 › 추적 기록에서 국제 발송 칸이나 "집운 기록하기"를 눌러 적어요.'
                : '조건에 맞는 집운 기록이 없어요'}
            </p>
          )}
          {rows.length > 0 && (
            <div className={styles.table} role="table" aria-label="집운 기록">
              <div className={`${styles.row} ${styles.head}`} role="row" data-fit-head>
                <span role="columnheader">자사 · 집운 번호 · 소포</span>
                <span role="columnheader">고객 주문</span>
                <span role="columnheader">상태 · 송장</span>
                <span role="columnheader">요청 · 출고</span>
                <span role="columnheader" className={styles.num}>
                  배송비 · 실제 청구
                </span>
              </div>
              {pg.visible.map((j) => (
                <button
                  key={j.id}
                  type="button"
                  role="row"
                  data-fit-row
                  className={styles.row}
                  onClick={() =>
                    navigate(`/orders/jiyun/${j.id}/edit?order=${j.order.id}&from=jiyun`)
                  }
                >
                  <span role="cell" className={styles.main}>
                    <b className={styles.mono}>{j.bundleCode || '-'}</b>
                    <small className={styles.mono}>{j.jiyunNo}</small>
                    <small>
                      {j.packages.length ? `소포 ${j.packages.length}개` : '소포 미입력'}
                      {j.weightKg && ` · ${j.weightKg}kg`}
                      {j.transport && ` · ${TRANSPORTS[j.transport]}`}
                    </small>
                  </span>
                  <span role="cell" className={styles.main}>
                    <b>
                      <span className={styles.mono}>{j.order.code}</span> ·{' '}
                      {MARKETS[j.order.market]?.label}
                    </b>
                    <small>
                      {j.order.productName} ×{j.order.quantity}
                    </small>
                  </span>
                  <span role="cell" className={styles.main}>
                    <span className={styles.st} data-tone={JIYUN_STATUS[j.status]?.tone}>
                      <i />
                      {JIYUN_STATUS[j.status]?.label || j.status}
                    </span>
                    <small>
                      {j.krTrackingNo
                        ? `${j.krCourierName} ${j.krTrackingNo}`.trim()
                        : j.hbl
                          ? `H B/L ${j.hbl}`
                          : '송장 없음'}
                    </small>
                  </span>
                  <span role="cell" className={styles.main}>
                    <span>요청 {kst(j.requestedAt)}</span>
                    <small>출고 {kst(j.dispatchedAt)}</small>
                  </span>
                  <span role="cell" className={`${styles.num} ${styles.main} ${styles.payCell}`}>
                    <span>
                      {j.feeCny ? `¥${j.feeCny}` : '-'}
                      {j.payMethod && <small> · {PAY_METHOD[j.payMethod]}</small>}
                    </span>
                    <small className={j.chargedStatus === 'none' ? styles.warn : ''}>
                      {j.chargedKrw !== ''
                        ? `₩${Number(j.chargedKrw).toLocaleString('ko-KR')}`
                        : j.payAmount
                          ? `${j.payCurrency} ${j.payAmount}`
                          : '결제 미기록'}
                      {(j.chargedKrw !== '' || j.payAmount) &&
                        ` · ${CHARGED_STATUS[j.chargedStatus]?.label}`}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          )}
        </Section>
      )}
    </main>
  )
}
