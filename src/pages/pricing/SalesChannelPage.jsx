import { useEffect, useState } from 'react'

import { getSalesChannels, saveSalesChannel } from '@/api/pricing'
import PageHeader from '@/components/common/PageHeader'
import Section from '@/components/common/Section'
import PricingTabs from '@/pages/pricing/PricingTabs'
import styles from './SalesChannel.module.css'

// 가격 책정 › 판매처 설정 (2026-12-15 사용자: "새로운 판매처에 대한 가격 책정 기능이 있어야 한다")
//   판매처마다 수수료 · 최소 배수 · 최소 이익 · 올림 단위 · 카드 보정 · 구매 국가별 완료 필수 · 사용 여부.
//   판매 수수료를 비우면 계산 꺼짐(가격 책정 화면에 열이 안 생김). 저장은 줄마다 바뀐 칸만 보낸다.
const COUNTRIES = [
  { key: 'CN', label: '중국' },
  { key: 'US', label: '미국' },
  { key: 'JP', label: '일본' },
]
const NUM_FIELDS = [
  { key: 'platformFeeRate', label: '판매 수수료', unit: '%', nullable: true },
  { key: 'paymentFeeRate', label: '결제 수수료', unit: '%' },
  { key: 'minMarkup', label: '최소 배수', unit: '×' },
  { key: 'minProfit', label: '최소 이익', unit: '원' },
  { key: 'roundUnit', label: '올림 단위', unit: '원' },
  { key: 'cardFxBuffer', label: '카드 보정', unit: '×' },
]
const trim = (v) =>
  v == null
    ? ''
    : String(v)
        .replace(/(\.\d*?)0+$/, '$1')
        .replace(/\.$/, '')
const toRow = (c) => ({
  ...Object.fromEntries(NUM_FIELDS.map((f) => [f.key, trim(c[f.key])])),
  required: { ...c.required },
  enabled: !!c.enabled,
  memo: c.memo || '',
})
const validNum = (v) => v === '' || Number.isFinite(Number(v))

export default function SalesChannelPage() {
  const [items, setItems] = useState(null)
  const [rows, setRows] = useState({})
  const [error, setError] = useState('')
  const [msg, setMsg] = useState({})
  const [busy, setBusy] = useState('')

  useEffect(() => {
    getSalesChannels()
      .then((list) => {
        setItems(list)
        setRows(Object.fromEntries(list.map((c) => [c.key, toRow(c)])))
      })
      .catch((e) => setError(e.message))
  }, [])

  const set = (key, patch) => {
    setRows((r) => ({ ...r, [key]: { ...r[key], ...patch } }))
    setMsg((m) => ({ ...m, [key]: '' }))
  }

  const changesOf = (c) => {
    const base = toRow(c)
    const row = rows[c.key]
    const body = {}
    for (const f of NUM_FIELDS) {
      if (row[f.key] !== base[f.key]) {
        body[f.key] = row[f.key] === '' ? (f.nullable ? null : '0') : row[f.key]
      }
    }
    if (JSON.stringify(row.required) !== JSON.stringify(base.required)) body.required = row.required
    if (row.enabled !== base.enabled) body.enabled = row.enabled
    if (row.memo !== base.memo) body.memo = row.memo
    return body
  }

  const save = async (c) => {
    const body = changesOf(c)
    if (!Object.keys(body).length) return
    setBusy(c.key)
    try {
      const item = await saveSalesChannel(c.key, body)
      setItems((list) => list.map((x) => (x.key === c.key ? item : x)))
      setRows((r) => ({ ...r, [c.key]: toRow(item) }))
      setMsg((m) => ({ ...m, [c.key]: '저장 완료' }))
    } catch (e) {
      setMsg((m) => ({ ...m, [c.key]: e.message }))
    } finally {
      setBusy('')
    }
  }

  return (
    <main className="page-flat">
      <PageHeader title="가격 책정" sub={<PricingTabs />} subKeep back />
      {error && <p className="form-error">{error}</p>}
      {items && (
        <Section
          name="판매처 설정"
          id="channels"
          sub={<span className={styles.weak}>판매 수수료 비움 = 계산 꺼짐</span>}
        >
          <div className={styles.table} role="table" aria-label="판매처 설정">
            <div className={`${styles.row} ${styles.head}`} role="row">
              <span>판매처</span>
              {NUM_FIELDS.map((f) => (
                <span key={f.key} className={styles.num}>
                  {f.label} ({f.unit})
                </span>
              ))}
              <span>완료 필수</span>
              <span>사용</span>
              <span>메모</span>
              <span />
            </div>
            {items.map((c) => {
              const row = rows[c.key]
              const dirty = Object.keys(changesOf(c)).length > 0
              const bad = NUM_FIELDS.some((f) => !validNum(row[f.key]))
              return (
                <div key={c.key} className={styles.row} role="row">
                  <span className={styles.name}>
                    <b>{c.label}</b>
                    <small>
                      <i className={c.calcOn ? styles.dotOn : styles.dotOff} />
                      {c.calcOn ? '계산 중' : '계산 꺼짐'}
                      {c.isMarket ? '' : ' · 가격만'}
                    </small>
                  </span>
                  {NUM_FIELDS.map((f) => (
                    <input
                      key={f.key}
                      className={`form-input ${styles.input} ${validNum(row[f.key]) ? '' : styles.invalid}`}
                      inputMode="decimal"
                      aria-label={`${c.label} ${f.label}`}
                      placeholder={f.nullable ? '꺼짐' : '0'}
                      value={row[f.key]}
                      onChange={(e) =>
                        set(c.key, { [f.key]: e.target.value.replace(/[^0-9.]/g, '') })
                      }
                    />
                  ))}
                  <span className={styles.checks}>
                    {COUNTRIES.map((k) => (
                      <label key={k.key}>
                        <input
                          type="checkbox"
                          checked={!!row.required[k.key]}
                          onChange={(e) =>
                            set(c.key, { required: { ...row.required, [k.key]: e.target.checked } })
                          }
                        />
                        {k.label}
                      </label>
                    ))}
                  </span>
                  <label className={styles.checks}>
                    <input
                      type="checkbox"
                      checked={row.enabled}
                      onChange={(e) => set(c.key, { enabled: e.target.checked })}
                    />
                    사용
                  </label>
                  <input
                    className={`form-input ${styles.input}`}
                    aria-label={`${c.label} 메모`}
                    value={row.memo}
                    title={row.memo}
                    onChange={(e) => set(c.key, { memo: e.target.value })}
                  />
                  <span className={styles.actions}>
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      disabled={!dirty || bad || busy === c.key}
                      onClick={() => save(c)}
                    >
                      저장
                    </button>
                    {msg[c.key] && <small className={styles.weak}>{msg[c.key]}</small>}
                  </span>
                </div>
              )
            })}
          </div>
          <p className={styles.weak}>
            판매가 = max(원가 × 최소 배수, 원가 + 최소 이익) ÷ (1 − 수수료) → 올림 단위로 올림 → ×
            카드 보정. 완료 필수에 체크한 판매처를 모두 저장해야 제품이 가격 책정 완료.
          </p>
        </Section>
      )}
    </main>
  )
}
