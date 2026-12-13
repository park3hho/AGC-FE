import { useEffect, useRef, useState } from 'react'

import { useFitRows } from './useFitRows'

// 목록 페이지 넘김 — 섹션 본문 높이에 맞는 줄 수만 보여 주고 나머지는 Pager (DESIGN.md §4.4 · 스크롤 없음, 2026-12-13 전 화면 개편)
//   const pg = usePagedRows(rows, { fallback: 52, reset: [status, q] })
//   <Section fill="stretch" bodyRef={pg.ref} footer={<Pager {...pg.pager} unit="건" />}>
//     <div data-fit-head>머리</div>
//     {pg.visible.map((r) => <div data-fit-row …/>)}
//   </Section>
// fallback: 줄 높이를 아직 못 쟀을 때(px) · reset: 바뀌면 1쪽으로 (필터 · 검색어)
export function usePagedRows(items, { fallback = 52, reset = [], min = 1 } = {}) {
  const ref = useRef(null)
  const size = useFitRows(ref, { fallback, min })
  const [page, setPage] = useState(1)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setPage(1), reset)
  const list = items || []
  const total = list.length
  const pageCount = Math.max(1, Math.ceil(total / size))
  const cur = Math.min(page, pageCount)
  return {
    ref,
    size,
    visible: list.slice((cur - 1) * size, cur * size),
    pager: { page: cur, pageCount, total, onChange: setPage },
  }
}
