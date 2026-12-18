import { useMemo } from 'react'

import Section from '@/components/common/Section'
import {
  CURRENCY_SIGN,
  DETAIL_STATUS_LABEL,
  MATERIAL_GROUPS,
  MATERIAL_INFO,
  SOURCE_PLATFORM_LABEL,
} from '@/constants/productDbConst'
import { brandGroups, costOff, lacks, onMarket } from '@/utils/productDb'
import DatabaseList from './DatabaseList'
import DatabaseRow from './DatabaseRow'
import styles from './Database.module.css'

const money = (p) =>
  p ? `${CURRENCY_SIGN[p.currency] || ''}${p.min === p.max ? p.min : `${p.min}~${p.max}`}` : '-'

// 자료마다 목록 한 줄에 보여 줄 값
function infoOf(mat, it) {
  switch (mat) {
    case 'cost':
      return costOff(it) ? (
        <>
          기록 {money(it.price)} · <span className={styles.lack}>차이 {it.costDiffPct}%</span>
        </>
      ) : (
        `기록 ${money(it.price)} · 구매 전`
      )
    case 'link1':
    case 'link2':
      return it.link
        ? `1순위 ${SOURCE_PLATFORM_LABEL[it.link.platform] || it.link.platform || '-'}`
        : '링크 없음'
    case 'price':
      return `옵션 ${it.priced}/${it.options}`
    case 'barcode':
      return `옵션 ${it.barcodes}/${it.options}`
    case 'notice':
      return `${it.noticeMissing.join(' · ')} 없음`
    case 'detail':
      return DETAIL_STATUS_LABEL[it.detail] || '없음'
    case 'measure':
      return `옵션 ${it.options} · 실측 ${it.measured}`
    case 'brand':
      return it.brand?.text || '표기 없음'
    case 'tm':
      return [it.brand?.name, it.brand?.tmStatus].filter(Boolean).join(' · ')
    default:
      return ''
  }
}

// 채우는 화면 링크
function actionOf(mat, it) {
  const go = MATERIAL_INFO[mat]?.go
  const label = MATERIAL_INFO[mat]?.act
  if (go === 'survey' && it.link?.surveyId)
    return { to: `/research/prices/${it.link.surveyId}`, label }
  if (go === 'survey2') return { to: `/research/prices/new?product=${it.code}&priority=2`, label }
  if (go === 'design') return { to: `/design/${it.id}`, label }
  return null
}

// 데이터베이스 › 자료 탭 — 섹션: 자료 현황 · 자료 목록
//   왼쪽 자료 10칸(있음/없음 막대), 오른쪽은 고른 자료가 없는 제품. 상표는 브랜드로 묶는다 (주소: m · g · all · page)
export default function DatabaseMaterials({
  data, // getProductDb 결과
  items, // 검색어로 거른 제품
  m, // 고른 자료 코드
  g, // 고른 브랜드 묶음 (상표 연결 · 상표번호)
  all, // boolean: 판매중 아닌 제품까지
  page,
  selectedId,
  set, // function(patch, resetPage?)
  hidden, // boolean: 모바일에서 제품 자료를 볼 때 숨김
}) {
  const total = data.items.length
  const mats = Object.fromEntries(data.materials.map((x) => [x.key, x.label]))
  const mat = mats[m] ? m : 'brand'
  const info = MATERIAL_INFO[mat] || {}
  const counts = useMemo(
    () =>
      Object.fromEntries(
        data.materials.map((x) => [x.key, data.items.filter((it) => lacks(it, x.key)).length]),
      ),
    [data],
  )
  const missing = useMemo(() => items.filter((it) => lacks(it, mat)), [items, mat])
  const selling = useMemo(() => missing.filter(onMarket), [missing])
  const scope = all || selling.length === 0 ? 'all' : 'selling'
  const base = scope === 'all' ? missing : selling
  const groups = useMemo(() => (info.by ? brandGroups(base, mat) : []), [info.by, base, mat])
  const group = info.by && g ? groups.find((x) => x.key === g) : null
  const offs = useMemo(
    () =>
      mat === 'cost' ? items.filter(costOff).sort((a, b) => b.costDiffPct - a.costDiffPct) : [],
    [items, mat],
  )
  const products = group ? group.items : [...offs, ...base]
  const hide = hidden ? 'mobile-hidden' : ''

  const seg =
    missing.length > 0 && selling.length > 0 && selling.length < missing.length ? (
      <span className={styles.seg}>
        <button
          type="button"
          className={scope === 'selling' ? styles.on : ''}
          onClick={() => set({ all: '', g: '' })}
        >
          판매중 {selling.length.toLocaleString()}
        </button>
        <button
          type="button"
          className={scope === 'all' ? styles.on : ''}
          onClick={() => set({ all: '1', g: '' })}
        >
          전체 {missing.length.toLocaleString()}
        </button>
      </span>
    ) : null

  const productRow = (it) => (
    <DatabaseRow
      key={it.id}
      item={it}
      info={infoOf(mat, it)}
      action={actionOf(mat, it)}
      channels={data.channels}
      selected={it.id === selectedId}
      onSelect={() => set({ id: it.id === selectedId ? '' : it.id }, false)}
    />
  )
  const groupRow = (x) => (
    <button
      type="button"
      key={x.key}
      data-fit-row
      className={styles.groupRow}
      onClick={() => set({ g: x.key })}
    >
      <b>{x.key}</b>
      <span className={styles.info}>
        제품 <b>{x.items.length}</b>
      </span>
      <span className={styles.act}>제품 보기</span>
    </button>
  )

  return (
    <>
      <div className={`fit-col ${hide}`}>
        <Section name="자료 현황" id="materials" sub="회색 있음 · 주황 없음" flush fill>
          {MATERIAL_GROUPS.map((grp) => (
            <div key={grp.label}>
              <div className={styles.grp}>{grp.label}</div>
              {grp.keys.map((k) => {
                const n = counts[k] || 0
                return (
                  <button
                    type="button"
                    key={k}
                    className={`${styles.matRow} ${k === mat ? styles.on : ''} ${n ? '' : styles.full}`}
                    onClick={() => set({ m: k, g: '', all: '' })}
                  >
                    <span className={styles.matName}>{mats[k]}</span>
                    <span className={styles.cov}>
                      <i style={{ width: `${((total - n) / total) * 100}%` }} />
                    </span>
                    <span className={styles.count}>
                      {n ? `없음 ${n.toLocaleString()}` : '다 있음'}
                    </span>
                  </button>
                )
              })}
            </div>
          ))}
        </Section>
      </div>

      <DatabaseList
        name="자료 목록"
        id="list"
        title={`${mats[mat]} 없음`}
        sub={missing.length.toLocaleString()}
        action={seg}
        unit={info.by && !group ? '종' : '개'}
        note={
          group ? (
            <>
              <button type="button" className={styles.back} onClick={() => set({ g: '' })}>
                ← 브랜드 목록
              </button>
              <b>{group.key}</b> 제품 {group.items.length}
            </>
          ) : (
            <>
              {info.sub}
              {mat === 'cost' && offs.length > 0 && ` · 기록가와 차이 ${offs.length}개`}
            </>
          )
        }
        rows={info.by && !group ? groups : products}
        renderRow={info.by && !group ? groupRow : productRow}
        page={page}
        onPage={(n) => set({ page: n }, false)}
        empty={missing.length ? '해당 제품 없음' : '모든 제품에 있음'}
        className={hide}
      />
    </>
  )
}
