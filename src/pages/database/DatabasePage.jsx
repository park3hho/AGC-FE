import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { clearRequestCache } from '@/api/client'
import { getProductDb, syncProductDb } from '@/api/productDb'
import Icon from '@/components/Icon'
import Thumb from '@/components/Thumb'
import ListItem from '@/components/common/ListItem'
import PageHeader from '@/components/common/PageHeader'
import Pager from '@/components/common/Pager'
import Section from '@/components/common/Section'
import {
  CURRENCY_SIGN,
  DETAIL_STATUS_LABEL,
  SOURCE_COUNTRIES,
  SOURCE_PLATFORM_LABEL,
  STATE_SHORT,
  STATE_TONE,
  SUMMARY_STATES,
} from '@/constants/productDbConst'
import { useFitRows } from '@/hooks/useFitRows'
import { useMobile } from '@/hooks/useMobile'
import DatabaseDetail from './DatabaseDetail'
import styles from './Database.module.css'

const money = (p) =>
  p ? `${CURRENCY_SIGN[p.currency] || ''}${p.min === p.max ? p.min : `${p.min}~${p.max}`}` : '-'

// 판매처 한 칸 — 색 점 + 짧은 상태. 마우스를 올리면 사유
function ChannelCell({
  cell, // { state, reasons, notes, listed }: 판매처 상태
}) {
  const tip = [...cell.reasons, ...cell.notes].join(' · ')
  if (cell.state === 'na') return <span className={styles.weak}>-</span>
  return (
    <span className={styles.state} title={tip || undefined}>
      <i className={`${styles.dot} ${styles[`dot_${STATE_TONE[cell.state]}`]}`} />
      {STATE_SHORT[cell.state]}
      {cell.notes.length > 0 && <em className={styles.mark}>!</em>}
    </span>
  )
}

// 데이터베이스 — 섹션: 판매처 현황 · 검색·필터 · 제품 목록 · 제품 자료 (행을 누르면 오른쪽)
//   업로드에 쓰는 자료가 제품마다 있는지, 판매처마다 어디까지 올라갔고 왜 막혔는지 한 화면에서 본다 (2026-12-18 사용자)
//   판정은 BE 요건표 하나 (core/listing_requirement_config.py). 검색어 · 필터 · 페이지 · 고른 제품은 주소에 둔다
export default function DatabasePage() {
  const mobile = useMobile()
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState(null) // getProductDb 결과
  const [error, setError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState('')
  const listRef = useRef(null)
  const pageSize = useFitRows(listRef, { fallback: 14 })

  const q = params.get('q') || ''
  const country = params.get('country') || ''
  const miss = params.get('miss') || '' // 빠진 자료 코드
  const ch = params.get('ch') || '' // '판매처:상태'
  const page = Number(params.get('page')) || 1
  const selectedId = Number(params.get('id')) || null

  const load = () =>
    getProductDb()
      .then(setData)
      .catch((err) => setError(err.message))

  useEffect(() => {
    load()
  }, [])

  const set = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries({ page: 1, ...patch }).forEach(([k, v]) =>
      v === '' || v == null || (k === 'page' && v === 1) ? next.delete(k) : next.set(k, v),
    )
    setParams(next, { replace: true })
  }

  const sync = async () => {
    setSyncing(true)
    setSyncMsg('')
    try {
      await syncProductDb()
      clearRequestCache()
      await load()
      setSyncMsg('맞춤 완료')
    } catch (err) {
      setSyncMsg(err.message)
    } finally {
      setSyncing(false)
    }
  }

  const filtered = useMemo(() => {
    const word = q.trim().toLowerCase()
    const [chKey, chState] = ch.split(':')
    return (data?.items || []).filter(
      (it) =>
        (!word ||
          [it.code, it.titleKo, it.titleCn, it.brand?.name, it.brand?.text].some((v) =>
            (v || '').toLowerCase().includes(word),
          )) &&
        (!country || it.country === country) &&
        (!miss || it.missing.includes(miss)) &&
        (!chKey || it.channels[chKey]?.state === chState),
    )
  }, [data, q, country, miss, ch])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const current = Math.min(page, pageCount)
  const rows = filtered.slice((current - 1) * pageSize, current * pageSize)
  const channels = data?.channels || []
  const stateLabel = Object.fromEntries((data?.states || []).map((s) => [s.key, s.label]))
  const compact = !!selectedId // 제품 자료가 열리면 표는 제품 + 판매처 칸만
  const showDetail = !!selectedId
  const mobileSub = (it) =>
    channels.map((c) => `${c.label} ${STATE_SHORT[it.channels[c.key].state]}`).join(' · ')

  return (
    <main className="page-flat">
      <PageHeader
        title="데이터베이스"
        sub={
          data
            ? `제품 ${data.counts.total.toLocaleString()}개 · 업로드 자료와 판매처별 등록 상태`
            : '업로드 자료와 판매처별 등록 상태'
        }
        action={
          <span className={styles.headAction}>
            {syncMsg && <span className={styles.weak}>{syncMsg}</span>}
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={sync}
              disabled={syncing}
              title="등록 장부 → DB · 상표 연결 · 최근 실매입가 다시 계산 (마켓에는 아무것도 안 보냄)"
            >
              {syncing ? '맞추는 중' : '다시 맞추기'}
            </button>
          </span>
        }
      />

      <Section
        name="판매처 현황"
        id="channels"
        title={false}
        flush
        className={mobile && showDetail ? 'mobile-hidden' : ''}
      >
        <div className={styles.summary}>
          {channels.map((c) => (
            <div key={c.key} className={styles.sumCol}>
              <b>{c.label}</b>
              <div className={styles.sumStates}>
                {SUMMARY_STATES.filter((s) => data.counts.channels[c.key][s] > 0).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`${styles.sumBtn} ${ch === `${c.key}:${s}` ? styles.sumOn : ''}`}
                    onClick={() => set({ ch: ch === `${c.key}:${s}` ? '' : `${c.key}:${s}` })}
                  >
                    <i className={`${styles.dot} ${styles[`dot_${STATE_TONE[s]}`]}`} />
                    {STATE_SHORT[s]}{' '}
                    <small>{data.counts.channels[c.key][s].toLocaleString()}</small>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section
        name="검색·필터"
        id="filters"
        title={false}
        className={mobile && showDetail ? 'mobile-hidden' : ''}
      >
        <div className={styles.filters}>
          <label className={styles.search}>
            <Icon name="search" size={16} />
            <input
              value={q}
              onChange={(e) => set({ q: e.target.value })}
              placeholder="이름·코드·상표 검색 (현지어 가능)"
            />
          </label>
          <select
            className={`form-input ${styles.select}`}
            value={country}
            onChange={(e) => set({ country: e.target.value })}
            aria-label="구매 국가"
          >
            <option value="">구매 국가: 전체</option>
            {SOURCE_COUNTRIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            className={`form-input ${styles.select}`}
            value={miss}
            onChange={(e) => set({ miss: e.target.value })}
            aria-label="빠진 자료"
          >
            <option value="">빠진 자료: 전체</option>
            {(data?.materials || []).map((m) => (
              <option key={m.key} value={m.key}>
                {m.label} 없음 {data.counts.missing[m.key].toLocaleString()}
              </option>
            ))}
          </select>
          <select
            className={`form-input ${styles.select}`}
            value={ch}
            onChange={(e) => set({ ch: e.target.value })}
            aria-label="판매처 상태"
          >
            <option value="">판매처 상태: 전체</option>
            {channels.map((c) => (
              <optgroup key={c.key} label={c.label}>
                {(data?.states || [])
                  .filter((s) => data.counts.channels[c.key][s.key] > 0)
                  .map((s) => (
                    <option key={s.key} value={`${c.key}:${s.key}`}>
                      {c.label} · {s.label} {data.counts.channels[c.key][s.key].toLocaleString()}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
      </Section>

      <div className={`fit-row ${showDetail ? styles.split : styles.single}`}>
        <Section
          name="제품 목록"
          id="list"
          sub={data && `${filtered.length.toLocaleString()}개`}
          flush
          fill
          bodyRef={listRef}
          className={mobile && showDetail ? 'mobile-hidden' : ''}
          footer={
            <Pager
              page={current}
              pageCount={pageCount}
              total={data ? filtered.length : null}
              onChange={(n) => set({ page: n })}
            />
          }
        >
          {error && <p className={`form-error ${styles.msg}`}>{error}</p>}
          {data && filtered.length === 0 && (
            <p className={styles.empty}>조건에 맞는 제품이 없어요</p>
          )}

          {rows.length > 0 && (
            <>
              <table className={styles.table}>
                <thead data-fit-head>
                  <tr>
                    <th>제품</th>
                    {!compact && (
                      <>
                        <th>매입처</th>
                        <th>기록가 · 실매입가</th>
                        <th>상표</th>
                        <th>바코드</th>
                        <th>상세</th>
                      </>
                    )}
                    {channels.map((c) => (
                      <th key={c.key}>{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((it) => (
                    <tr
                      key={it.id}
                      data-fit-row
                      className={it.id === selectedId ? styles.rowOn : ''}
                      onClick={() => set({ id: it.id === selectedId ? '' : it.id, page: current })}
                    >
                      <td className={styles.productCell}>
                        <div className={styles.product}>
                          <Thumb src={it.photoUrl} size={28} />
                          <span className={styles.title}>{it.titleKo || it.titleCn || '-'}</span>
                          <span className={styles.code}>{it.code}</span>
                        </div>
                      </td>
                      {!compact && (
                        <>
                          <td>
                            {it.link ? (
                              <>
                                {SOURCE_PLATFORM_LABEL[it.link.platform] || it.link.platform || '-'}
                                <small
                                  className={it.linkCount > 1 ? styles.sub : styles.lack}
                                  title="차순위 매입 링크 수"
                                >
                                  {' '}
                                  +{it.linkCount - 1}
                                </small>
                              </>
                            ) : (
                              <span className={styles.lack}>링크 없음</span>
                            )}
                          </td>
                          <td className={styles.num}>
                            {money(it.price)}
                            {it.costed > 0 ? (
                              <small
                                className={it.costDiffPct >= 5 ? styles.lack : styles.sub}
                                title="실매입가가 있는 옵션 수 · 기록가와 가장 큰 차이"
                              >
                                {' '}
                                실 {it.costed}/{it.options}
                                {it.costDiffPct ? ` ±${it.costDiffPct}%` : ''}
                              </small>
                            ) : (
                              <small className={styles.weak}> 구매 전</small>
                            )}
                          </td>
                          <td className={styles.brandCell}>
                            {it.brand?.id ? (
                              <>
                                {it.brand.name}
                                <small className={it.brand.tmNo ? styles.sub : styles.lack}>
                                  {' '}
                                  {it.brand.tmNo
                                    ? `${it.brand.tmOffice || ''} ${it.brand.tmNo}`
                                    : '번호 없음'}
                                </small>
                              </>
                            ) : (
                              <span className={styles.lack} title={it.brand?.text || undefined}>
                                미연결
                              </span>
                            )}
                          </td>
                          <td
                            className={`${styles.num} ${it.barcodes < it.options ? styles.lack : ''}`}
                          >
                            {it.barcodes}/{it.options}
                          </td>
                          <td className={it.detail === 'approved' ? '' : styles.lack}>
                            {DETAIL_STATUS_LABEL[it.detail] || '없음'}
                          </td>
                        </>
                      )}
                      {channels.map((c) => (
                        <td key={c.key}>
                          <ChannelCell cell={it.channels[c.key]} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className={styles.mobileList} data-fit-list>
                {rows.map((it) => (
                  <ListItem
                    key={it.id}
                    left={<Thumb src={it.photoUrl} />}
                    onClick={() => set({ id: it.id, page: current })}
                    title={it.titleKo || it.titleCn || '-'}
                    sub={mobileSub(it)}
                  />
                ))}
              </div>
            </>
          )}
        </Section>

        {showDetail && (
          <DatabaseDetail
            productId={selectedId}
            channels={channels}
            stateLabel={stateLabel}
            onClose={() => set({ id: '', page: current })}
          />
        )}
      </div>
    </main>
  )
}
