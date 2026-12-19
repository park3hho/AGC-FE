import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { addBlacklist, getBlacklist, patchBlacklist } from '@/api/blacklist'
import PageHeader from '@/components/common/PageHeader'
import Pager from '@/components/common/Pager'
import Section from '@/components/common/Section'
import { useFitRows } from '@/hooks/useFitRows'
import styles from './Blacklist.module.css'

const TONE = { active: 'danger', released: 'muted' }
const MARKET = { coupang: '쿠팡', naver: '네이버' }
const kst = (iso) =>
  iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(5, 16) : '-'
const won = (n) => (n || 0).toLocaleString('ko-KR')

// 대시보드(개발자 모드) › 블랙리스트 (2026-12-01 사용자 "블랙리스트도 데이터베이스화 · 개발자 모드에서 볼 수 있게 · 무슨 제품 때문에 올라갔나")
// 섹션: 거르기·등록 · 블랙리스트 목록. 올라간 이유가 된 주문(제품 · 마켓 · 사유 · 손실)을 줄마다 모두 보여 준다.
export default function BlacklistPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [memoEdit, setMemoEdit] = useState(null) // { id, text }
  const [code, setCode] = useState('')
  const listRef = useRef(null)
  const size = useFitRows(listRef, { fallback: 20 })

  const load = () =>
    getBlacklist({ status, page, size })
      .then((d) => (setData(d), setError('')))
      .catch((e) => setError(e.message))
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, page, size])

  const save = async (id, body) => {
    try {
      const u = await patchBlacklist(id, body)
      setData((d) => ({ ...d, items: d.items.map((x) => (x.id === id ? u : x)) }))
      setMemoEdit(null)
    } catch (e) {
      setError(e.message)
    }
  }

  const add = async () => {
    if (!code.trim()) return
    try {
      await addBlacklist(code.trim(), '수동 등록')
      setCode('')
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  const pageCount = data ? Math.max(1, Math.ceil(data.total / size)) : 1

  return (
    <main className="page-flat">
      <PageHeader
        title="블랙리스트"
        sub="고객 귀책 취소·반품 반복 고객 · 어떤 제품 때문에 올랐는지"
      />
      <Section name="거르기" id="filters" title={false}>
        <div className={styles.filters}>
          <select
            className="form-input"
            value={status}
            onChange={(e) => (setStatus(e.target.value), setPage(1))}
            aria-label="상태"
          >
            <option value="">상태 전체</option>
            {Object.entries(data?.statuses || {}).map(([k, v]) => (
              <option key={k} value={k}>
                {v} {data?.counts?.[k] ?? ''}
              </option>
            ))}
          </select>
          {error && <span className="form-error">{error}</span>}
          <div className={styles.add}>
            <input
              className="form-input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
              placeholder="주문 코드로 등록 (OR-…)"
              aria-label="주문 코드"
            />
            <button type="button" className="btn" onClick={add}>
              등록
            </button>
          </div>
        </div>
      </Section>

      <Section
        name="블랙리스트 목록"
        id="list"
        sub={data && `${data.total}명`}
        flush
        fill="stretch"
        bodyRef={listRef}
        footer={
          <Pager
            page={page}
            pageCount={pageCount}
            total={data?.total ?? null}
            unit="명"
            onChange={setPage}
          />
        }
      >
        <div className={styles.table} role="table" aria-label="블랙리스트">
          <div className={`${styles.row} ${styles.head}`} role="row" data-fit-head>
            <span role="columnheader">등록 시각</span>
            <span role="columnheader">고객</span>
            <span role="columnheader">상태</span>
            <span role="columnheader">심각도</span>
            <span role="columnheader">취소·반품</span>
            <span role="columnheader">올라간 이유 (제품 · 마켓 · 사유 · 손실)</span>
            <span role="columnheader">손실 합계</span>
            <span role="columnheader">메모</span>
          </div>
          {data?.items.length === 0 && <p className={styles.empty}>등록된 고객 없음</p>}
          {data?.items.map((b) => (
            <div key={b.id} className={styles.row} role="row" data-fit-row>
              <span role="cell" className={`${styles.num} ${styles.time}`}>
                {kst(b.created_at)}
              </span>
              <span role="cell" className={styles.name} title={b.receiver_hash}>
                {b.name_masked || '-'}
              </span>
              <span role="cell" className={styles.stCell}>
                <span className={styles.st} data-tone={TONE[b.status]}>
                  <i />
                  <select
                    value={b.status}
                    onChange={(e) => save(b.id, { status: e.target.value })}
                    aria-label="상태 바꾸기"
                  >
                    {Object.entries(data.statuses).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </span>
              </span>
              <span role="cell" className={styles.stCell} title={data.severities?.[b.severity] || ''}>
                <select
                  value={b.severity}
                  onChange={(e) => save(b.id, { severity: e.target.value })}
                  aria-label="심각도 바꾸기"
                >
                  {Object.keys(data.severities || { 하: 1, 중: 1, 상: 1 }).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </span>
              <span role="cell" className={`${styles.num} ${styles.ev}`}>
                {b.events}회
              </span>
              <span role="cell" className={styles.incs}>
                {b.incidents.map((i) => (
                  <span
                    key={i.order_code}
                    className={styles.inc}
                    title={`${i.product_name} · ${i.option_name || ''}`}
                  >
                    <Link to={`/orders?q=${i.order_code}`}>{i.order_code}</Link> {i.product_name}{' '}
                    <span className={styles.sub}>
                      · {MARKET[i.market] || i.market} ·{' '}
                      {i.claim_type === 'RETURN' ? '반품' : '취소'} {i.claim_reason || ''} ·{' '}
                      {i.loss_krw ? `손실 ${won(i.loss_krw)}원` : '손실 없음'}
                    </span>
                  </span>
                ))}
              </span>
              <span role="cell" className={`${styles.num} ${styles.loss}`}>
                {won(b.incidents.reduce((s, i) => s + (i.loss_krw || 0), 0))}원
              </span>
              <span role="cell" className={styles.memo}>
                {memoEdit?.id === b.id ? (
                  <input
                    className="form-input"
                    autoFocus
                    value={memoEdit.text}
                    onChange={(e) => setMemoEdit({ id: b.id, text: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') save(b.id, { memo: memoEdit.text })
                      if (e.key === 'Escape') setMemoEdit(null)
                    }}
                    onBlur={() => save(b.id, { memo: memoEdit.text })}
                    placeholder="메모 · Enter 저장"
                  />
                ) : (
                  <button
                    type="button"
                    className={styles.memoBtn}
                    onClick={() => setMemoEdit({ id: b.id, text: b.memo || b.reason || '' })}
                    title={b.memo || b.reason || ''}
                  >
                    {b.memo || b.reason || <em>메모 추가</em>}
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      </Section>
    </main>
  )
}
