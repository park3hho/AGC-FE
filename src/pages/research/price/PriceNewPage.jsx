import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { createPriceResearch, getNextResearchCode } from '@/api/priceResearch'
import { getProducts } from '@/api/product'
import PageHeader from '@/components/common/PageHeader'
import Section from '@/components/common/Section'
import SectionTabs, { useSectionTabs } from '@/components/common/SectionTabs'
import Thumb from '@/components/Thumb'
import { todayKst } from '@/utils/date'
import styles from '../Research.module.css'
import own from './PriceNew.module.css'

const EMPTY_OPTION = { option1: '', option2: '', priceCny: '', priceUsd: '', shipUsd: '' }

// 모바일 탭 글자는 짧게 (한 줄에 들어가게) — 섹션 이름(부르는 법)은 Section name 그대로
const TABS = [
  { id: 'info', name: '기본' },
  { id: 'taobao', name: '타오바오' },
  { id: 'options', name: '옵션' },
  { id: 'domestic', name: '최저가' },
]

// 가격조사 추가 — 섹션: 기본 정보 · 타오바오 링크 · 옵션 · 국내 최저가 (DESIGN.md §4.6)
// 화면 맞춤 (§4.4): 데스크탑 2단 — 왼쪽 기본 정보 · 타오바오 링크 / 오른쪽 옵션(남은 높이, 넘치면 그 안에서만 스크롤) · 국내 최저가.
// 모바일은 섹션 탭으로 하나씩. 저장 버튼은 아래 고정.
export default function PriceNewPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [products, setProducts] = useState([])
  const [form, setForm] = useState({
    productCode: searchParams.get('product') || '', // 제품 상세에서 넘어오면 미리 선택
    researchedAt: todayKst(),
    taobaoUrl: '',
    priority: searchParams.get('priority') || '1', // 데이터베이스에서 '2순위로 등록'으로 넘어오면 2
    shopName: '',
    coupangMinPrice: '',
    coupangUrl: '',
    naverMinPrice: '',
    naverUrl: '',
  })
  const [options, setOptions] = useState([EMPTY_OPTION])
  const [nextCode, setNextCode] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const tabs = useSectionTabs(TABS)
  const fillOf = (sectionId, desktop) => (tabs.mobile ? tabs.active(sectionId) : desktop)

  useEffect(() => {
    getProducts()
      .then(setProducts)
      .catch((err) => setError(err.message))
  }, [])

  useEffect(() => {
    if (!form.researchedAt) return setNextCode('')
    getNextResearchCode(form.researchedAt)
      .then(setNextCode)
      .catch(() => setNextCode(''))
  }, [form.researchedAt])

  const product = products.find((p) => p.code === form.productCode)
  const us = product?.sourceCountry === 'US' // 미국(아마존) 상품 — 위안 대신 달러 · 한국행 배송비(달러)

  const set = (key) => (e) => {
    setForm({ ...form, [key]: e.target.value })
    setError('')
  }

  const setOption = (index, key) => (e) => {
    setOptions(options.map((o, i) => (i === index ? { ...o, [key]: e.target.value } : o)))
    setError('')
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.productCode) return setError('어떤 제품인지 골라주세요')
    if (!form.researchedAt) return setError('조사일을 알려주세요')
    if (!form.taobaoUrl.trim())
      return setError(us ? '구매할 아마존 링크를 넣어주세요' : '구매할 타오바오 링크를 넣어주세요')
    if (options.length === 0) return setError('옵션을 하나 이상 넣어주세요')
    if (options.some((o) => !o.option1.trim())) return setError('옵션마다 옵션1을 넣어주세요')
    if (us) {
      if (options.some((o) => !(Number(o.priceUsd) > 0)))
        return setError('옵션마다 가격(달러)을 넣어주세요')
      if (options.some((o) => o.shipUsd.trim() !== '' && !(Number(o.shipUsd) >= 0)))
        return setError('배송비(달러)는 0 이상 숫자로 넣어주세요')
    } else if (options.some((o) => !(Number(o.priceCny) > 0)))
      return setError('옵션마다 가격(위안)을 넣어주세요')

    const won = (v) => (v.trim() === '' ? null : Number(v.replaceAll(',', '')))
    setSaving(true)
    try {
      await createPriceResearch({
        productCode: form.productCode,
        researchedAt: form.researchedAt,
        photoPath: product?.photoPath, // 연결된 제품 사진
        taobaoUrl: form.taobaoUrl.trim(),
        priority: form.priority,
        shopName: form.shopName.trim(),
        coupangMinPrice: won(form.coupangMinPrice),
        coupangUrl: form.coupangUrl.trim(),
        naverMinPrice: won(form.naverMinPrice),
        naverUrl: form.naverUrl.trim(),
        options: options.map((o) => ({
          option1: o.option1.trim(),
          option2: o.option2.trim(),
          priceCny: o.priceCny.trim(),
          priceUsd: us ? o.priceUsd.trim() : '',
          shipUsd: us ? o.shipUsd.trim() : '',
        })),
      })
      navigate('/research/prices', { replace: true })
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <form className={`page-flat ${own.page}`} onSubmit={submit}>
      <PageHeader title="가격을 조사해요" back />

      <SectionTabs {...tabs} />

      <div className={`fit-row ${own.layout}`}>
        {/* 왼쪽 — 기본 정보 · 타오바오 링크 */}
        <div className={`fit-col ${own.col}`}>
          <Section
            name="기본 정보"
            id="info"
            fill={fillOf('info', false)}
            className={tabs.hide('info')}
          >
            <div className="form-group">
              <label className="form-label" htmlFor="productCode">
                제품 코드
              </label>
              <select
                id="productCode"
                className="form-input"
                value={form.productCode}
                onChange={set('productCode')}
              >
                <option value="">제품을 골라주세요</option>
                {products.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} · {p.titleKo || p.titleCn}
                  </option>
                ))}
              </select>
            </div>

            {product && (
              <div className={`${styles.linked} ${own.linked}`}>
                <Thumb src={product.photoUrl} size={40} />
                <div className={own.linkedText}>
                  <div className={styles.linkedTitle}>{product.titleKo || product.titleCn}</div>
                  <div className={styles.hint}>
                    {product.photoUrl ? '제품 사진이 연결됐어요' : '이 제품엔 아직 사진이 없어요'}
                  </div>
                </div>
              </div>
            )}

            <div className={styles.grid2Keep}>
              <div className="form-group">
                <label className="form-label" htmlFor="researchedAt">
                  조사일
                </label>
                <input
                  id="researchedAt"
                  className="form-input"
                  type="date"
                  value={form.researchedAt}
                  onChange={set('researchedAt')}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="code">
                  조사 코드번호
                </label>
                <input
                  id="code"
                  className={`form-input ${styles.readonly}`}
                  value={nextCode}
                  readOnly
                />
              </div>
            </div>
          </Section>

          <Section
            name={us ? '구매 링크' : '타오바오 링크'}
            id="taobao"
            title={false}
            fill={fillOf('taobao', false)}
            className={tabs.hide('taobao')}
          >
            <div className="form-group">
              <label className="form-label" htmlFor="taobaoUrl">
                {us ? '구매할 아마존 링크' : '구매할 타오바오 링크 (공식몰 위주)'}
              </label>
              <input
                id="taobaoUrl"
                className="form-input"
                type="url"
                value={form.taobaoUrl}
                onChange={set('taobaoUrl')}
                placeholder={us ? 'https://www.amazon.com/dp/...' : 'https://item.taobao.com/...'}
              />
            </div>
            {/* 매입 링크 우선순위 (2026-12-18) — 차순위(2·3)는 현재 원가와 구매 흐름을 바꾸지 않는다 */}
            <div className="form-group">
              <label className="form-label" htmlFor="priority">
                우선순위 · 판매자
              </label>
              <div className={own.pair}>
                <select
                  id="priority"
                  className="form-input"
                  value={form.priority}
                  onChange={set('priority')}
                >
                  <option value="1">1순위 (지금 사는 곳)</option>
                  <option value="2">2순위 (차순위)</option>
                  <option value="3">3순위</option>
                </select>
                <input
                  className="form-input"
                  value={form.shopName}
                  onChange={set('shopName')}
                  placeholder="판매자 (상점 이름)"
                  aria-label="판매자"
                />
              </div>
              {form.priority !== '1' && (
                <p className={own.hint}>
                  차순위 링크는 현재 원가를 바꾸지 않아요. 옵션 이름은 1순위와 같게 적어 주세요
                </p>
              )}
            </div>{' '}
          </Section>
        </div>

        {/* 오른쪽 — 옵션 · 국내 최저가 */}
        <div className={`fit-col ${own.col}`}>
          <Section
            name="옵션"
            id="options"
            sub={`총 ${options.length}종류`}
            fill={fillOf('options', true)}
            className={tabs.hide('options')}
            action={
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setOptions((list) => [...list, EMPTY_OPTION])}
              >
                옵션 추가
              </button>
            }
          >
            <div className={`${styles.optionRow} ${us ? own.optionRowUsd : ''}`}>
              <span className={styles.hint}>옵션1</span>
              <span className={styles.hint}>옵션2</span>
              {us ? (
                <>
                  <span className={styles.hint}>상품가 (달러)</span>
                  <span className={styles.hint}>배송비 (달러, 1개)</span>
                </>
              ) : (
                <span className={styles.hint}>가격 (위안)</span>
              )}
              <span />
            </div>
            {options.map((o, i) => (
              <div key={i} className={`${styles.optionRow} ${us ? own.optionRowUsd : ''}`}>
                <input
                  className="form-input"
                  aria-label={`옵션${i + 1} 옵션1`}
                  value={o.option1}
                  onChange={setOption(i, 'option1')}
                  placeholder="블랙"
                />
                <input
                  className="form-input"
                  aria-label={`옵션${i + 1} 옵션2`}
                  value={o.option2}
                  onChange={setOption(i, 'option2')}
                  placeholder="L"
                />
                {us ? (
                  <>
                    <input
                      className="form-input"
                      aria-label={`옵션${i + 1} 상품가 달러`}
                      inputMode="decimal"
                      value={o.priceUsd}
                      onChange={setOption(i, 'priceUsd')}
                      placeholder="26.5"
                    />
                    <input
                      className="form-input"
                      aria-label={`옵션${i + 1} 배송비 달러`}
                      inputMode="decimal"
                      value={o.shipUsd}
                      onChange={setOption(i, 'shipUsd')}
                      placeholder="18.7"
                    />
                  </>
                ) : (
                  <input
                    className="form-input"
                    aria-label={`옵션${i + 1} 가격`}
                    inputMode="decimal"
                    value={o.priceCny}
                    onChange={setOption(i, 'priceCny')}
                    placeholder="58"
                  />
                )}
                <button
                  type="button"
                  className="btn-ghost btn-md"
                  aria-label={`옵션${i + 1} 삭제`}
                  onClick={() => setOptions(options.filter((_, j) => j !== i))}
                >
                  ✕
                </button>
              </div>
            ))}
          </Section>

          <Section
            name="국내 최저가"
            id="domestic"
            title="쿠팡·네이버 최저가"
            sub="없어도 돼요"
            fill={fillOf('domestic', false)}
            className={tabs.hide('domestic')}
          >
            <div className={own.domestic}>
              <div className="form-group">
                <label className="form-label" htmlFor="coupangMinPrice">
                  쿠팡 최저가 (원)
                </label>
                <input
                  id="coupangMinPrice"
                  className="form-input"
                  inputMode="numeric"
                  value={form.coupangMinPrice}
                  onChange={set('coupangMinPrice')}
                  placeholder="39900"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="coupangUrl">
                  쿠팡 링크
                </label>
                <input
                  id="coupangUrl"
                  className="form-input"
                  type="url"
                  value={form.coupangUrl}
                  onChange={set('coupangUrl')}
                  placeholder="https://www.coupang.com/..."
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="naverMinPrice">
                  네이버 최저가 (원)
                </label>
                <input
                  id="naverMinPrice"
                  className="form-input"
                  inputMode="numeric"
                  value={form.naverMinPrice}
                  onChange={set('naverMinPrice')}
                  placeholder="39900"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="naverUrl">
                  네이버 링크
                </label>
                <input
                  id="naverUrl"
                  className="form-input"
                  type="url"
                  value={form.naverUrl}
                  onChange={set('naverUrl')}
                  placeholder="https://smartstore.naver.com/..."
                />
              </div>
            </div>
          </Section>
        </div>
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="sticky-cta">
        <button className="btn-primary btn-lg btn-full" type="submit" disabled={saving}>
          조사 저장
        </button>
      </div>
    </form>
  )
}
