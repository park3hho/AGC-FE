import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { getAmazonRule, getShippingRule, updateAmazonRule } from '@/api/shipping'
import PageHeader from '@/components/common/PageHeader'
import Pager from '@/components/common/Pager'
import Section from '@/components/common/Section'
import SectionTabs, { useSectionTabs } from '@/components/common/SectionTabs'
import { useFitRows } from '@/hooks/useFitRows'
import ShippingTabs from '@/pages/shipping/ShippingTabs'
import { cnyToKrw, formatCny, formatFx, formatWon } from '@/utils/pricing'
import styles from './Shipping.module.css'

const formatMl = (ml) => `${ml.toLocaleString('ko-KR')}ml`

// 모바일은 한 번에 한 섹션 (DESIGN.md §4.4)
const MOBILE_TABS = [
  { id: 'table', name: '요금표' },
  { id: 'rule', name: '요금 규칙' },
  { id: 'estimate', name: '운임 예측' },
  { id: 'guide', name: '공식 기준' },
  { id: 'amazon', name: '아마존' },
]

const usdText = (v) =>
  v == null || v === '' ? '-' : `$${Number(v).toFixed(2).replace(/\.00$/, '')}`
const mdText = (d) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '-')
const toAmazonForm = (r) => ({
  baseUsd: r.baseUsd ?? '',
  dutyFreeUsd: r.dutyFreeUsd ?? '',
  estItemBaseUsd: r.estItemBaseUsd ?? '',
  estPerLbUsd: r.estPerLbUsd ?? '',
  measuredOn: r.measuredOn || '',
  evidence: r.evidence || '',
})

// 아마존 글로벌(미국 → 한국) 운임 규칙 — 보기 · 고치기 (BE overseas_ship_rule amazon_us_kr, 2026-12-16)
function AmazonRule({ rule, onSaved }) {
  const [form, setForm] = useState(null) // null = 보기
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const bad =
    form &&
    (!(Number(form.baseUsd) >= 0 && Number(form.baseUsd) <= 100) ||
      !(Number(form.dutyFreeUsd) >= 0 && Number(form.dutyFreeUsd) <= 10000) ||
      !(Number(form.estItemBaseUsd) >= 0 && Number(form.estItemBaseUsd) <= 100) ||
      !(Number(form.estPerLbUsd) >= 0 && Number(form.estPerLbUsd) <= 100))
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      onSaved(await updateAmazonRule(form))
      setForm(null)
    } catch (x) {
      setErr(x.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={styles.rule}>
      <div className={styles.ruleTitle}>
        {rule.name || '아마존 글로벌 (미국 → 한국)'}{' '}
        {!form && (
          <button type="button" className="btn-text" onClick={() => setForm(toAmazonForm(rule))}>
            고치기
          </button>
        )}
      </div>
      {!form ? (
        <>
          <div className={styles.hint}>
            주문당 기본료 <strong>{usdText(rule.baseUsd)}</strong> · 개당 운임 = 1개 주문 배송비 −
            기본료 · 면세 한도 {usdText(rule.dutyFreeUsd)} · 실측 {mdText(rule.measuredOn)}
          </div>
          {rule.estItemBaseUsd != null && (
            <div className={styles.hint}>
              배송비 없을 때 추정: 개당 운임 = {usdText(rule.estItemBaseUsd)} + 파운드당{' '}
              {usdText(rule.estPerLbUsd)} × 무게(lb)
            </div>
          )}
          {rule.formula && <div className={styles.hint}>{rule.formula}</div>}
          {rule.evidence && (
            <details className={styles.guide}>
              <summary className={styles.hint}>근거</summary>
              <div className={styles.hint} style={{ whiteSpace: 'pre-wrap' }}>
                {rule.evidence}
              </div>
            </details>
          )}
        </>
      ) : (
        <form onSubmit={save} className={styles.formula}>
          <label className={styles.formulaRow}>
            <span className={styles.formulaKey}>주문당 기본료 ($)</span>
            <input
              className="form-input"
              inputMode="decimal"
              value={form.baseUsd}
              onChange={set('baseUsd')}
            />
          </label>
          <label className={styles.formulaRow}>
            <span className={styles.formulaKey}>면세 한도 ($)</span>
            <input
              className="form-input"
              inputMode="decimal"
              value={form.dutyFreeUsd}
              onChange={set('dutyFreeUsd')}
            />
          </label>
          <label className={styles.formulaRow}>
            <span className={styles.formulaKey}>추정 기본 ($)</span>
            <input
              className="form-input"
              inputMode="decimal"
              value={form.estItemBaseUsd}
              onChange={set('estItemBaseUsd')}
            />
          </label>
          <label className={styles.formulaRow}>
            <span className={styles.formulaKey}>추정 파운드당 ($)</span>
            <input
              className="form-input"
              inputMode="decimal"
              value={form.estPerLbUsd}
              onChange={set('estPerLbUsd')}
            />
          </label>
          <label className={styles.formulaRow}>
            <span className={styles.formulaKey}>실측일</span>
            <input
              className="form-input"
              type="date"
              value={form.measuredOn}
              onChange={set('measuredOn')}
            />
          </label>
          <label className={styles.formulaRow}>
            <span className={styles.formulaKey}>근거</span>
            <textarea
              className="form-input"
              rows={4}
              maxLength={4000}
              value={form.evidence}
              onChange={set('evidence')}
            />
          </label>
          <div className={styles.hint}>
            저장해도 판매가는 바로 안 바뀜 · 다음 가격 재책정 때 반영
          </div>
          {err && <p className="form-error">{err}</p>}
          <div>
            <button className="btn-primary btn-sm" type="submit" disabled={busy || bad}>
              {busy ? '저장 중…' : '저장'}
            </button>{' '}
            <button type="button" className="btn-ghost btn-sm" onClick={() => setForm(null)}>
              취소
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

// 집운 운임 수식 (2026-11-27 사용자: 타오바오 공식 기준 · 글 대신 수식 · 명사형)
// 공식: 韩国集运海运-经济型运费报价 (world.taobao.com rule-guide, 11-27 확인) · AGC 예측: BE services/pricing/jiyun_estimate.py
const ESTIMATE_STEPS = [
  { k: '[공식] 계산 무게', f: 'W = max(실제 무게, 부피 무게)' },
  { k: '[공식] 부피 무게', f: '가로 × 세로 × 높이(cm) ÷ 6000' },
  { k: '[공식] 합포장', f: 'W = Σ 소포 Wᵢ' },
  { k: '[공식] 청구 kg (≤30kg)', f: 'W ≤ 1 → 1 · W > 1 → 1 + ⌈(W − 1) ÷ 0.5⌉ × 0.5' },
  { k: '[공식] 운임 (≤30kg)', f: 'F = F₁ + (청구 kg − 1) ÷ 0.5 × ¥2 · F₁ = 식품 ¥33 / 일반 ¥21.5' },
  {
    k: '[공식] 운임 (30~200kg)',
    f: '⌈W⌉ × ¥5 (≤100) · ¥19 (≤150) · ¥20 (≤200) + 대형 작업비 · 일반 화물',
  },
  { k: '[AGC] 실제 무게', f: 'Wᵢ = 실측 중앙값 → 없으면 V × k + 0.5kg (음료 k ≈ 1.03)' },
  { k: '[AGC] 과자 부피', f: 'max(실측 상자 중앙값, V × 4.1) · 옵션에 상자 cm 있으면 그 값' },
  { k: '[AGC] 여유', f: 'W × 1.01' },
  { k: '[AGC] F₁ (안전)', f: 'F₁ = ¥40 고정 (실제 요금표 ¥33 / ¥21.5 대신, 2026-11-27)' },
  { k: '[AGC] 30kg 초과', f: 'n = ⌈W ÷ 30⌉ · F = n × F(W ÷ n) (대형보다 저렴)' },
  { k: '[AGC] 추가 운임', f: 'ΔF = F(묶음 + 추가) − F(묶음)' },
]

// 배송비 — 무게 구간별 요금표. 위안은 BE 요금 규칙, 원화 = 위안 × 현재 환율 (환율을 바꾸면 같이 바뀐다)
// 옵션별 실제 배송비는 가격 책정 화면에서 계산한다
// 요금표는 남은 높이를 채우고, 들어가는 구간 수만큼 한 페이지로 보여준다 (DESIGN.md §4.4)
export default function ShippingFeePage() {
  const [data, setData] = useState(null) // { fx, rule, brackets }
  const [error, setError] = useState('')
  const [amazon, setAmazon] = useState(null) // 아마존 운임 규칙 (못 불러오면 구역만 숨김)
  const [page, setPage] = useState(1)
  const tableRef = useRef(null)
  const pageSize = useFitRows(tableRef, { fallback: 45 })
  const tabs = useSectionTabs(MOBILE_TABS)

  useEffect(() => {
    getShippingRule()
      .then(setData)
      .catch((err) => setError(err.message))
    getAmazonRule()
      .then(setAmazon)
      .catch(() => setAmazon(null))
  }, [])

  if (error) {
    return (
      <main className="page-flat">
        <PageHeader title="배송" sub={<ShippingTabs />} subKeep back />
        <p className="form-error">{error}</p>
      </main>
    )
  }
  if (!data) return null

  const { fx, rule, brackets } = data
  const max = brackets[brackets.length - 1] // 소형 한도 구간 (30kg)
  const maxKrw = max ? cnyToKrw(max.shippingCny, fx.cnyKrw) : null
  const pageCount = Math.max(1, Math.ceil(brackets.length / pageSize))
  const current = Math.min(page, pageCount)
  const start = (current - 1) * pageSize
  const rows = brackets.slice(start, start + pageSize)

  return (
    <main className="page-flat">
      <PageHeader title="배송" sub={<ShippingTabs />} subKeep back />
      <SectionTabs {...tabs} />

      {/* 요금 규칙 + 현재 환율 */}
      <Section name="요금 규칙" id="rule" title={false} plain className={tabs.hide('rule')}>
        <div className={styles.rule}>
          <div className={styles.ruleTitle}>
            {rule.service} · {rule.category}
          </div>
          <div className={styles.hint}>
            첫 {Number(rule.firstKg)}kg {formatCny(rule.firstCny)} · {Number(rule.stepKg)}kg마다{' '}
            {formatCny(rule.stepCny)} · 최대 {Number(rule.maxKg)}kg
          </div>
          <div className={styles.hint}>
            무게 = 용량(ml) × 1g + 박스 {rule.boxWeightG}g → {Number(rule.stepKg)}kg 단위 올림
          </div>
          {max && (
            <div className={styles.ruleMax}>
              최대 {Number(max.billableKg)}kg = 용량 {formatMl(max.maxVolumeMl)}까지 ·{' '}
              {formatCny(max.shippingCny)} ·{' '}
              <strong>{maxKrw == null ? '-' : formatWon(maxKrw)}</strong>
            </div>
          )}
          <div className={styles.hint}>
            {Number(rule.maxKg)}kg을 넘으면 이 요금표(집운 소형)로 보낼 수 없어요. 관세는 반영하지
            않아요.
          </div>
          {rule.volumetric && (
            <div className={styles.hint}>
              차(티백)는 부피 무게도 봐요 — 상자 {rule.volumetric.boxCm.join('×')}cm ÷{' '}
              {rule.volumetric.divisor} = {rule.volumetric.boxWeightG / 1000}kg, 실제 무게와 큰
              값으로 계산
            </div>
          )}
          <div className={styles.ruleFx}>
            <span>
              환율 <strong>1위안 = {formatFx(fx.cnyKrw)}원</strong>
              {!fx.date && <span className={styles.hint}> · 기본값</span>}
            </span>
            <Link to="/exchange-rate" className="btn-text">
              환율 설정
            </Link>
          </div>
        </div>
      </Section>

      {/* 아마존 글로벌 (미국 → 한국) 운임 규칙 — 집운 요금 규칙 옆 (2026-12-16) */}
      {amazon && (
        <Section name="아마존 운임" id="amazon" title={false} plain className={tabs.hide('amazon')}>
          <AmazonRule rule={amazon} onSaved={setAmazon} />
        </Section>
      )}

      {/* 집운 운임 예측 수식 — 실측 우선, 없으면 예측 (2026-11-26) */}
      <Section name="운임 예측" id="estimate" title={false} plain className={tabs.hide('estimate')}>
        <details className={`${styles.rule} ${styles.guide}`}>
          <summary className={styles.ruleTitle}>
            운임 수식 <span className={styles.hint}>· 타오바오 공식 + AGC 예측</span>
          </summary>
          <div className={styles.formula}>
            {ESTIMATE_STEPS.map((s) => (
              <div key={s.k} className={styles.formulaRow}>
                <span className={styles.formulaKey}>{s.k}</span>
                <span>{s.f}</span>
              </div>
            ))}
          </div>
          <div className={styles.hint}>
            대조 11-27 · 실제 집운 60건(예외 3건 제외) · 실측 37건 전부 일치 · 평균 오차 ¥1.27 (예전
            ¥5.03) · 집운 결제마다 실측 누적
          </div>
        </details>
      </Section>

      {/* 타오바오 공식 집운 기준 — 표시용 (계산은 식품 요율) */}
      <Section name="공식 기준" id="guide" title={false} plain className={tabs.hide('guide')}>
        <details className={`${styles.rule} ${styles.guide}`}>
          <summary className={styles.ruleTitle}>
            타오바오 공식 집운 기준 <span className={styles.hint}>· 해운 택배 (한국)</span>
          </summary>
          {rule.eta && <div className={styles.hint}>{rule.eta}</div>}
          <div className={styles.guideRates}>
            {rule.rates.map((r) => (
              <div key={r.cn} className={styles.guideRate}>
                <span className={r.applied ? styles.guideOn : undefined}>
                  {r.name} <span className={styles.hint}>{r.cn}</span>
                  {r.applied && <span className={styles.guideTag}>AGC 계산</span>}
                </span>
                <span className={styles.hint}>{r.range}</span>
                <span>{r.price}</span>
              </div>
            ))}
          </div>
          <ul className={styles.guideList}>
            {rule.billableRule && <li>계산 무게: {rule.billableRule}</li>}
            {rule.rounding.map((t) => (
              <li key={t}>{t}</li>
            ))}
            {rule.sizeLimits.map((t) => (
              <li key={t}>{t}</li>
            ))}
            {rule.taxNote && <li>{rule.taxNote}</li>}
            {rule.notes.map((t) => (
              <li key={t}>{t}</li>
            ))}
            {rule.volumetric && <li>부피 무게 나누는 값: {rule.volumetric.sourceNote}</li>}
          </ul>
          {rule.sourceUrl && (
            <div className={styles.hint}>
              출처{' '}
              <a href={rule.sourceUrl} target="_blank" rel="noreferrer" className="btn-text">
                타오바오 집운 안내
              </a>
              {rule.sourceChecked && ` · ${rule.sourceChecked} 확인`}
            </div>
          )}
        </details>
      </Section>

      {/* 무게 구간별 요금표 */}
      <Section
        name="요금표"
        id="table"
        title="무게 구간별 요금"
        sub={`${brackets.length}구간`}
        flush
        fill
        bodyRef={tableRef}
        className={tabs.hide('table')}
        footer={
          <Pager
            page={current}
            pageCount={pageCount}
            total={brackets.length}
            unit="구간"
            onChange={setPage}
          />
        }
      >
        <div className={styles.table} role="table" aria-label="무게별 배송비">
          <div className={`${styles.tableRow} ${styles.tableHead}`} role="row" data-fit-head>
            <span role="columnheader">무게</span>
            <span role="columnheader">용량</span>
            <span role="columnheader" className={styles.num}>
              위안
            </span>
            <span role="columnheader" className={styles.num}>
              원화
            </span>
          </div>
          {rows.map((b, j) => {
            const i = start + j
            const krw = cnyToKrw(b.shippingCny, fx.cnyKrw)
            const prevMl = i > 0 ? brackets[i - 1].maxVolumeMl : null
            return (
              <div key={b.billableKg} className={styles.tableRow} role="row" data-fit-row>
                <span role="cell">{Number(b.billableKg)}kg</span>
                <span role="cell" className={styles.hint}>
                  {prevMl == null
                    ? `~${formatMl(b.maxVolumeMl)}`
                    : `${formatMl(prevMl + 1)}~${formatMl(b.maxVolumeMl)}`}
                </span>
                <span role="cell" className={`${styles.num} ${styles.hint}`}>
                  {formatCny(b.shippingCny)}
                </span>
                <span role="cell" className={`${styles.num} ${styles.fee}`}>
                  {krw == null ? '-' : formatWon(krw)}
                </span>
              </div>
            )
          })}
        </div>
      </Section>
    </main>
  )
}
