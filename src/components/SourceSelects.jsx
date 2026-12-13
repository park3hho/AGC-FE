import { useEffect, useState } from 'react'

import { getProductSources } from '@/api/product'
import styles from './SourceSelects.module.css'

// 구매 국가 · 구매 플랫폼 선택 — 값 목록은 BE core/source_config.py (GET /products/sources)
// 목록을 못 받으면 지금 고른 코드만 보여준다 (저장은 BE 가 허용 값만 받는다)
export default function SourceSelects({
  country, // string: CN · US · JP
  platform, // string: taobao · amazon · rakuten · other
  onChange, // ({ sourceCountry, sourcePlatform }) => void
  idPrefix = 'source',
  disabled, // boolean?
}) {
  const [sources, setSources] = useState(null)
  useEffect(() => {
    getProductSources()
      .then(setSources)
      .catch(() => {})
  }, [])

  const options = (map, current) =>
    Object.entries(map || { [current]: current }).map(([k, label]) => (
      <option key={k} value={k}>
        {label}
      </option>
    ))

  return (
    <div className={styles.row}>
      <div className="form-group">
        <label className="form-label" htmlFor={`${idPrefix}-country`}>
          구매 국가
        </label>
        <select
          id={`${idPrefix}-country`}
          className="form-input"
          value={country}
          disabled={disabled}
          onChange={(e) => onChange({ sourceCountry: e.target.value, sourcePlatform: platform })}
        >
          {options(sources?.countries, country)}
        </select>
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor={`${idPrefix}-platform`}>
          구매 플랫폼
        </label>
        <select
          id={`${idPrefix}-platform`}
          className="form-input"
          value={platform}
          disabled={disabled}
          onChange={(e) => onChange({ sourceCountry: country, sourcePlatform: e.target.value })}
        >
          {options(sources?.platforms, platform)}
        </select>
      </div>
    </div>
  )
}
