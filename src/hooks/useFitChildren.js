import { useLayoutEffect } from 'react'

// 목록의 자식(행) 중 섹션 본문 바닥까지 잘리지 않고 들어가는 것만 보이게 한다 — 행 높이가 제각각일 때.
// 넘치는 행은 display:none (스크롤 없음). 섹션 크기가 바뀌면 다시 잰다.
//   const listRef = useRef(null)
//   useFitChildren(listRef, [events])
export function useFitChildren(listRef, deps = []) {
  useLayoutEffect(() => {
    const list = listRef.current
    const section = list?.closest('section')
    if (!list || !section) return undefined
    const fit = () => {
      const rows = [...list.children]
      rows.forEach((r) => (r.style.display = ''))
      // 섹션 아래 끝에서 본문 아래 여백 · 본문 뒤 칸(footer)을 뺀 곳이 한계
      let limit = section.getBoundingClientRect().bottom
      let body = list.parentElement
      while (body && body.parentElement !== section) body = body.parentElement
      if (body) {
        limit -= parseFloat(getComputedStyle(body).paddingBottom) || 0
        let after = false
        for (const c of section.children) {
          if (c === body) after = true
          else if (after) limit -= c.getBoundingClientRect().height
        }
      }
      let over = false
      rows.forEach((r) => {
        if (!over && r.getBoundingClientRect().bottom > limit + 0.5) over = true
        if (over) r.style.display = 'none'
      })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(section)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
