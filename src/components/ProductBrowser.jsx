import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { getProductSources, getProducts } from '@/api/product'
import Badge from '@/components/Badge'
import Icon from '@/components/Icon'
import Thumb from '@/components/Thumb'
import ListItem from '@/components/common/ListItem'
import Pager from '@/components/common/Pager'
import Section from '@/components/common/Section'
import { PRICING_STATUS, PRICING_STATUS_FILTERS } from '@/constants/pricingConst'
import { useFitRows } from '@/hooks/useFitRows'
import { formatCny } from '@/utils/pricing'
import styles from './ProductBrowser.module.css'

const SORTS = [
  { key: 'recent', label: '추가일: 최근 순' },
  { key: 'price', label: '최저가: 낮은 순' },
]

const matchStatus = (p, status) => {
  if (status === 'all') return true
  // 할 일 = 판매가를 아직 안 정했거나, 채택한 묶음 판매가가 빈 제품
  if (status === 'todo')
    // 미국 상품(unsupported)도 넣는다 — 쿠팡·네이버는 미지원이지만 달러 원가·자사몰 판매가 확인이 필요 (2026-12-13)
    return ['pending', 'partial', 'noship', 'unsupported'].includes(p.pricingStatus) || p.bundleUnpriced > 0
  return p.pricingStatus === status
}

const minPrice = (p) => {
  const v = p.sourceCountry === 'US' ? p.latestSurvey?.minPriceUsd : p.latestSurvey?.minPriceCny
  return v == null || Number(v) === 0 ? Infinity : Number(v)
}

// 제품 목록 — 섹션 '검색·필터' + '제품 목록' (데스크탑 표 / 모바일 행 목록, DESIGN.md §4.4)
// 목록은 남은 높이를 채우고, 그 높이에 들어가는 행 수만큼 한 페이지로 보여준다 (스크롤 대신 페이지 넘김)
// 검색어·필터·정렬·페이지는 주소(?q=&status=&country=&platform=&sort=&page=)에 둔다 — 뒤로 가기 해도 그대로
export default function ProductBrowser({
  onOpen, // function(product): 행을 눌렀을 때
  defaultStatus = 'all', // string?: 처음 필터 (PRICING_STATUS_FILTERS 키)
  emptyText = '아직 제품이 없어요', // string?: 제품이 하나도 없을 때
}) {
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [sources, setSources] = useState(null) // 구매 국가·플랫폼 코드 → 이름 (필터 선택지)
  const listRef = useRef(null)
  const pageSize = useFitRows(listRef, { fallback: 49 })

  const q = params.get('q') || ''
  const status = params.get('status') || defaultStatus
  const sort = params.get('sort') || 'recent'
  const country = params.get('country') || '' // 구매 국가 필터 (빈 값 = 전체)
  const platform = params.get('platform') || '' // 구매 플랫폼 필터
  const page = Number(params.get('page')) || 1

  useEffect(() => {
    getProducts()
      .then(setItems)
      .catch((err) => setError(err.message))
    getProductSources()
      .then(setSources)
      .catch(() => {})
  }, [])

  const set = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries({ page: 1, ...patch }).forEach(([k, v]) =>
      v === '' || v == null || (k === 'page' && v === 1) ? next.delete(k) : next.set(k, v),
    )
    setParams(next, { replace: true })
  }

  const filtered = useMemo(() => {
    const word = q.trim().toLowerCase()
    const list = (items || []).filter(
      (p) =>
        matchStatus(p, status) &&
        (!country || p.sourceCountry === country) &&
        (!platform || p.sourcePlatform === platform) &&
        (!word || [p.code, p.titleKo, p.titleCn].some((v) => v.toLowerCase().includes(word))),
    )
    return sort === 'price' ? [...list].sort((a, b) => minPrice(a) - minPrice(b)) : list
  }, [items, q, status, sort, country, platform])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const current = Math.min(page, pageCount)
  const rows = filtered.slice((current - 1) * pageSize, current * pageSize)

  const badge = (p) => (
    <>
      <Badge tone={PRICING_STATUS[p.pricingStatus].tone}>
        {PRICING_STATUS[p.pricingStatus].label}
      </Badge>
      {p.bundleUnpriced > 0 && (
        <span className={styles.bundleTodo}>묶음 판매가 {p.bundleUnpriced}칸</span>
      )}
    </>
  )

  return (
    <>
      <Section name="검색·필터" id="filters" title={false}>
        <div className={styles.filters}>
          <label className={styles.search}>
            <Icon name="search" size={16} />
            <input
              value={q}
              onChange={(e) => set({ q: e.target.value })}
              placeholder="이름·코드 검색 (현지어 가능)"
            />
          </label>
          <select
            className={`form-input ${styles.select}`}
            value={status}
            onChange={(e) =>
              set({ status: e.target.value === defaultStatus ? '' : e.target.value })
            }
          >
            {PRICING_STATUS_FILTERS.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
          {sources && (
            <>
              <select
                className={`form-input ${styles.select}`}
                aria-label="구매 국가"
                value={country}
                onChange={(e) => set({ country: e.target.value })}
              >
                <option value="">구매 국가: 전체</option>
                {Object.entries(sources.countries).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                className={`form-input ${styles.select}`}
                aria-label="구매 플랫폼"
                value={platform}
                onChange={(e) => set({ platform: e.target.value })}
              >
                <option value="">구매 플랫폼: 전체</option>
                {Object.entries(sources.platforms).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </>
          )}
          <select
            className={`form-input ${styles.select}`}
            value={sort}
            onChange={(e) => set({ sort: e.target.value === 'recent' ? '' : e.target.value })}
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </Section>

      <Section
        name="제품 목록"
        id="list"
        sub={items && `${filtered.length}개`}
        flush
        fill
        bodyRef={listRef}
        footer={
          <Pager
            page={current}
            pageCount={pageCount}
            total={items ? filtered.length : null}
            onChange={(n) => set({ page: n })}
          />
        }
      >
        {error && <p className={`form-error ${styles.msg}`}>{error}</p>}
        {items && filtered.length === 0 && (
          <p className={styles.empty}>
            {items.length === 0 ? emptyText : '조건에 맞는 제품이 없어요'}
          </p>
        )}

        {rows.length > 0 && (
          <>
            {/* 데스크탑 — 표 */}
            <table className={styles.table}>
              <thead data-fit-head>
                <tr>
                  <th>제품</th>
                  <th>코드</th>
                  <th className={styles.r}>옵션</th>
                  <th className={styles.r}>최저가</th>
                  <th>가격 책정</th>
                  <th>추가일</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} data-fit-row onClick={() => onOpen(p)}>
                    <td>
                      <div className={styles.product}>
                        <Thumb src={p.photoUrl} size={36} />
                        <div className={styles.names}>
                          <div className={styles.title}>{p.titleKo || p.titleCn || '-'}</div>
                          <div className={styles.cn}>{p.titleCn}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={styles.code}>{p.code}</span>
                    </td>
                    <td className={styles.r}>
                      {p.latestSurvey ? `${p.latestSurvey.optionCount}종류` : '-'}
                    </td>
                    <td className={styles.r}>
                      {p.sourceCountry === 'US'
                        ? p.latestSurvey?.minPriceUsd
                          ? `$${p.latestSurvey.minPriceUsd}`
                          : '-'
                        : formatCny(p.latestSurvey?.minPriceCny)}
                    </td>
                    <td>{badge(p)}</td>
                    <td className={styles.date}>{p.addedAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* 모바일 — 행 목록 */}
            <div className={styles.mobileList} data-fit-list>
              {rows.map((p) => (
                <ListItem
                  key={p.id}
                  left={<Thumb src={p.photoUrl} />}
                  onClick={() => onOpen(p)}
                  title={p.titleKo || p.titleCn || '-'}
                  sub={[
                    p.code,
                    p.latestSurvey && `옵션 ${p.latestSurvey.optionCount}`,
                    p.sourceCountry === 'US'
                      ? p.latestSurvey?.minPriceUsd && `$${p.latestSurvey.minPriceUsd}~`
                      : p.latestSurvey?.minPriceCny && `${formatCny(p.latestSurvey.minPriceCny)}~`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  right={badge(p)}
                />
              ))}
            </div>
          </>
        )}
      </Section>
    </>
  )
}
