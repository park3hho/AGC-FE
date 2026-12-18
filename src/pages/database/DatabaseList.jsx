import { useRef } from 'react'

import Pager from '@/components/common/Pager'
import Section from '@/components/common/Section'
import { useFitRows } from '@/hooks/useFitRows'
import styles from './Database.module.css'

// 데이터베이스 오른쪽 목록 섹션 — 한 화면에 들어가는 만큼 행을 그리고 페이지로 넘긴다 (DESIGN.md §4.4)
export default function DatabaseList({
  name, // string: 섹션 이름
  id, // string: 섹션 id
  title, // string: 머리 제목
  sub, // ReactNode?: 제목 옆 (건수)
  action, // ReactNode?: 머리 오른쪽 (판매중만 / 전체)
  note, // ReactNode?: 목록 위 한 줄 설명 · 뒤로 가기
  rows, // any[]: 전체 행
  renderRow, // function(row): 행 하나
  unit = '개', // string: 건수 단위
  page, // number: 지금 페이지
  onPage, // function(page)
  empty = '해당 제품 없음', // string: 행이 없을 때
  className,
}) {
  const bodyRef = useRef(null)
  const size = useFitRows(bodyRef, { fallback: 41 })
  const pageCount = Math.max(1, Math.ceil(rows.length / size))
  const current = Math.min(page, pageCount)
  return (
    <Section
      name={name}
      id={id}
      title={title}
      sub={sub}
      action={action}
      flush
      fill="stretch"
      bodyRef={bodyRef}
      className={className}
      footer={
        <Pager
          page={current}
          pageCount={pageCount}
          total={rows.length}
          unit={unit}
          onChange={onPage}
        />
      }
    >
      {note && (
        <div className={styles.note} data-fit-head>
          {note}
        </div>
      )}
      {rows.length === 0 && <p className={styles.empty}>{empty}</p>}
      {rows.slice((current - 1) * size, current * size).map(renderRow)}
    </Section>
  )
}
