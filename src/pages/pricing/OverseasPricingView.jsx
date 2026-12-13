import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { getPriceResearch } from '@/api/priceResearch'
import { getShopPricing } from '@/api/shopPricing'
import PageHeader from '@/components/common/PageHeader'
import Section from '@/components/common/Section'
import { formatWon } from '@/utils/pricing'
import styles from './OverseasPricing.module.css'

const usd = (v) => (v == null || v === '' ? '-' : `$${Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`)

// 가격 책정 › 해외(미국) 상품 확인 — 쿠팡·네이버 가격 책정은 위안 기준이라 미지원 (2026-12-13).
//   섹션: 옵션별 가격 (달러 상품가 · 배송비 · 원가 · 자사몰 판매가 · 이익) · 한국 참고가 (조사 때 본 쿠팡·네이버 최저가)
//   숫자는 BE /shop-pricing 계산 결과 그대로 (계산은 서버 shop_calc). 저장 · 자사몰 반영 없음 — 확인용
export default function OverseasPricingView({ product, survey }) {
  const [rows, setRows] = useState(null)
  const [fx, setFx] = useState(null)
  const [ref, setRef] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getShopPricing()
      .then((d) => {
        setFx(d)
        setRows(d.items.filter((x) => x.product_id === product.id))
      })
      .catch((e) => setError(e.message))
    if (survey?.id)
      getPriceResearch(survey.id)
        .then(setRef)
        .catch(() => setRef(null))
  }, [product.id, survey?.id])

  return (
    <main className="page-flat">
      <PageHeader
        title="가격 책정"
        sub={`${product.titleKo || product.code} · 미국 상품 · 쿠팡·네이버 가격 책정 미지원`}
        back
      />
      <Section
        name="옵션별 가격"
        id="overseas-options"
        flush
        sub={fx?.usdFx ? `1달러 ${Number(fx.usdFx).toLocaleString('ko-KR')}원 · 원가 = (상품가 + 배송비) × 환율 × ${fx.rule?.card_fx_buffer || '1.015'}` : null}
        action={<Link to="/pricing/shop">자사몰 판매가 전체</Link>}
      >
        {error && <p className={`form-error ${styles.msg}`}>{error}</p>}
        {rows && rows.length === 0 && <p className={styles.msg}>계산된 옵션 없음 · 가격조사에 달러 상품가 필요</p>}
        {rows && rows.length > 0 && (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>옵션</th>
                <th className={styles.r}>상품가</th>
                <th className={styles.r}>배송비</th>
                <th className={styles.r}>원가</th>
                <th className={styles.r}>자사몰 판매가</th>
                <th className={styles.r}>결제 수수료</th>
                <th className={styles.r}>이익</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.option_id}>
                  <td>{x.option || '기본'}</td>
                  <td className={styles.r}>{usd(x.price_usd)}</td>
                  <td className={styles.r}>{usd(x.ship_usd)}</td>
                  <td className={styles.r}>{formatWon(x.cost_krw)}</td>
                  <td className={`${styles.r} ${styles.strong}`}>{formatWon(x.price)}</td>
                  <td className={styles.r}>{formatWon(x.pay_fee)}</td>
                  <td className={styles.r}>{formatWon(x.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section name="한국 참고가" id="overseas-ref" flush>
        <dl className={styles.kv}>
          <dt>쿠팡 최저가</dt>
          <dd>
            {ref?.coupangMinPrice ? formatWon(ref.coupangMinPrice) : '-'}
            {ref?.coupangUrl && (
              <a href={ref.coupangUrl} target="_blank" rel="noreferrer">
                보기
              </a>
            )}
          </dd>
          <dt>네이버 최저가</dt>
          <dd>
            {ref?.naverMinPrice ? formatWon(ref.naverMinPrice) : '-'}
            {ref?.naverUrl && (
              <a href={ref.naverUrl} target="_blank" rel="noreferrer">
                보기
              </a>
            )}
          </dd>
          <dt>구매 링크</dt>
          <dd>
            {ref?.taobaoUrl ? (
              <a href={ref.taobaoUrl} target="_blank" rel="noreferrer">
                구매처 열기
              </a>
            ) : (
              '-'
            )}
          </dd>
        </dl>
      </Section>
    </main>
  )
}
