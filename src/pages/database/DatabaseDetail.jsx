import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { getProductDbDetail } from '@/api/productDb'
import Section from '@/components/common/Section'
import {
  CURRENCY_SIGN,
  DETAIL_STATUS_LABEL,
  LISTING_PLATFORM_LABEL,
  SOURCE_PLATFORM_LABEL,
  STATE_TONE,
} from '@/constants/productDbConst'
import { toKstDate } from '@/utils/date'
import styles from './Database.module.css'

const cur = (p) => (p ? `${CURRENCY_SIGN[p.currency] || ''}${p.price}` : '-')
const LISTING_MAX = 4 // 판매처마다 보여 주는 올린 상품 수 (나머지는 개수만)

// 데이터베이스 › 제품 자료 — 고른 제품 1개의 매입 링크 · 옵션(기록가 · 실매입가 · 바코드) · 상표 · 고시정보 · 판매처별 사유
export default function DatabaseDetail({
  productId, // number: 제품 id
  channels, // [{ key, label }]: 판매처 열 (BE)
  stateLabel, // { 상태 코드: 이름 }
  onClose, // function: 닫기
}) {
  const [item, setItem] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    setItem(null)
    setError('')
    getProductDbDetail(productId)
      .then((d) => {
        if (alive) setItem(d)
      })
      .catch((err) => {
        if (alive) setError(err.message)
      })
    return () => {
      alive = false
    }
  }, [productId])

  const b = item?.brand
  const platformsOf = (key) => (key === 'esm' ? ['gmarket', 'auction'] : [key])

  return (
    <Section
      name="제품 자료"
      id="detail"
      sub={item?.code}
      fill
      action={
        <button type="button" className="btn-ghost btn-sm" onClick={onClose}>
          닫기
        </button>
      }
    >
      {error && <p className="form-error">{error}</p>}
      {!item && !error && <p className={styles.weak}>불러오는 중</p>}
      {item && (
        <div className={styles.detail}>
          <div className={styles.dTitle}>
            <b>{item.titleKo || item.titleCn}</b>
            <span className={styles.dLinks}>
              <Link to={`/research/products/${item.id}`}>제품 상세</Link>
              <Link to={`/pricing/${item.id}`}>가격 책정</Link>
              <Link to={`/design/${item.id}`}>디자인</Link>
            </span>
          </div>

          <h3 className={styles.dHead}>매입 링크</h3>
          {item.links.length === 0 && <p className={styles.lack}>매입 링크 없음</p>}
          {item.links.map((l) => (
            <div key={l.surveyId} className={styles.dRow}>
              <span className={l.priority === 1 ? styles.strong : styles.sub}>
                {l.priority}순위
              </span>
              <span>
                {SOURCE_PLATFORM_LABEL[l.platform] || l.platform || '-'}
                {l.shop ? ` · ${l.shop}` : ''}
                <small className={styles.weak}> {l.date}</small>
              </span>
              <a href={l.url} target="_blank" rel="noreferrer">
                열기 ↗
              </a>
            </div>
          ))}
          {item.links.length === 1 && (
            <p className={styles.hint}>
              차순위 링크 없음 ·{' '}
              <Link to={`/research/prices/new?product=${item.code}&priority=2`}>
                가격조사 추가에서 2순위로 등록
              </Link>
            </p>
          )}

          <h3 className={styles.dHead}>
            옵션 <small>{item.optionRows.length}개 · 기록가 · 실매입가 · 바코드</small>
          </h3>
          <table className={styles.dTable}>
            <tbody>
              {item.optionRows.map((o) => (
                <tr key={o.id}>
                  <td className={styles.dOpt}>
                    {[o.option1, o.option2].filter(Boolean).join(' / ')}
                  </td>
                  <td className={styles.num}>{cur(o.price)}</td>
                  <td className={styles.num}>
                    {o.lastCost != null ? (
                      <span title={`최근 구매 ${toKstDate(o.lastCostAt)}`}>
                        실 {CURRENCY_SIGN[o.lastCostCurrency] || ''}
                        {o.lastCost}
                      </span>
                    ) : (
                      <span className={styles.weak}>구매 전</span>
                    )}
                  </td>
                  <td className={o.barcode ? styles.num : styles.lack}>
                    {o.barcode || '바코드 없음'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 className={styles.dHead}>상표</h3>
          {b?.id ? (
            <>
              <div className={styles.dRow}>
                <span className={styles.strong}>{b.name}</span>
                <span className={styles.sub}>
                  {[b.nameZh, b.nameEn].filter(Boolean).join(' · ')}
                </span>
              </div>
              <div className={styles.dRow}>
                <span className={styles.sub}>번호</span>
                <span className={b.tmRegNo || b.tmAppNo ? '' : styles.lack}>
                  {b.tmRegNo || b.tmAppNo
                    ? [b.tmAppNo && `출원 ${b.tmAppNo}`, b.tmRegNo && `등록 ${b.tmRegNo}`]
                        .filter(Boolean)
                        .join(' · ')
                    : '없음'}
                  <small className={styles.weak}>
                    {' '}
                    {b.tmOffice || ''} {b.tmStatus || ''}
                  </small>
                </span>
              </div>
              <div className={styles.dRow}>
                <span className={styles.sub}>출처</span>
                <span className={styles.wrap}>
                  {/^https?:/.test(b.tmUrl || '') ? (
                    <a href={b.tmUrl} target="_blank" rel="noreferrer">
                      열기 ↗
                    </a>
                  ) : (
                    b.tmUrl || <span className={styles.lack}>없음</span>
                  )}
                </span>
              </div>
              <div className={styles.dRow}>
                <span className={styles.sub}>쿠팡 브랜드</span>
                <span>{b.coupangStatus || '-'}</span>
              </div>
            </>
          ) : (
            <p className={styles.lack}>
              상표 표에 없음
              {b?.text && <small className={styles.sub}> · 상세페이지 표기: {b.text}</small>}
            </p>
          )}

          <h3 className={styles.dHead}>상세 · 고시정보</h3>
          <div className={styles.dRow}>
            <span className={styles.sub}>상세페이지</span>
            <span className={item.detail === 'approved' ? '' : styles.lack}>
              {DETAIL_STATUS_LABEL[item.detail] || '없음'}
              <small className={styles.weak}>
                {' '}
                이미지{' '}
                {item.exports.length
                  ? item.exports.map((p) => LISTING_PLATFORM_LABEL[p] || p).join(' · ')
                  : '없음'}
              </small>
            </span>
          </div>
          <div className={styles.dRow}>
            <span className={styles.sub}>고시정보</span>
            <span className={item.noticeMissing.length ? styles.lack : ''}>
              {item.noticeMissing.length ? `${item.noticeMissing.join(' · ')} 없음` : '모두 있음'}
            </span>
          </div>

          <h3 className={styles.dHead}>판매처</h3>
          {channels.map((c) => {
            const cell = item.channels[c.key]
            const rows = platformsOf(c.key).flatMap((p) => item.listings[p] || [])
            return (
              <div key={c.key} className={styles.dChannel}>
                <div className={styles.dRow}>
                  <span className={styles.strong}>{c.label}</span>
                  <span className={styles.state}>
                    <i className={`${styles.dot} ${styles[`dot_${STATE_TONE[cell.state]}`]}`} />
                    {stateLabel[cell.state] || cell.state}
                    {cell.listed > 0 && (
                      <small className={styles.weak}> 상품 {cell.listed}개</small>
                    )}
                  </span>
                </div>
                {[...cell.reasons, ...cell.notes].map((r) => (
                  <p key={r} className={styles.reason}>
                    {r}
                  </p>
                ))}
                {rows.slice(0, LISTING_MAX).map((l) => (
                  <p key={l.id} className={styles.listing}>
                    {l.no.startsWith('sent:') ? '번호 미확인' : l.no}
                    {l.status ? ` · ${l.status}` : ''}
                    {l.listedAt ? ` · ${toKstDate(l.listedAt)}` : ''}
                    {l.url && (
                      <a href={l.url} target="_blank" rel="noreferrer">
                        {' '}
                        ↗
                      </a>
                    )}
                  </p>
                ))}
                {rows.length > LISTING_MAX && (
                  <p className={styles.listing}>외 {rows.length - LISTING_MAX}개</p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Section>
  )
}
