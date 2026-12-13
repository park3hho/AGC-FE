import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import PageHeader from '@/components/common/PageHeader'
import Pager from '@/components/common/Pager'
import Section from '@/components/common/Section'
import { useMobile } from '@/hooks/useMobile'
import { PLAYBOOKS } from '@/playbooks'
import { renderMarkdown } from '@/utils/markdown'
import styles from './Playbooks.module.css'

const GAP = 48 // 쪽 사이 간격(px)

// 문서 본문 쪽 넘김 — 본문 높이에 맞춰 CSS 다단으로 쪼개고 한 쪽씩 보여 줌 (스크롤 없음, 2026-12-13)
//   목차(## 제목)로 그 쪽으로 바로 이동
function usePagedDoc(html) {
  const bodyRef = useRef(null)
  const artRef = useRef(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [count, setCount] = useState(1)
  const [heads, setHeads] = useState([])
  const [page, setPage] = useState(1)

  useEffect(() => {
    const el = bodyRef.current
    if (!el) return undefined
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => setPage(1), [html])
  useLayoutEffect(() => {
    const art = artRef.current
    if (!art || !box.w) return
    const step = art.clientWidth + GAP
    setCount(Math.max(1, Math.round((art.scrollWidth + GAP) / step)))
    setHeads(
      [...art.querySelectorAll('h2')].map((h) => ({
        text: h.textContent,
        page: Math.floor(h.offsetLeft / step) + 1,
      })),
    )
  }, [html, box])
  const cur = Math.min(page, count)
  return { bodyRef, artRef, box, count, heads, page: cur, setPage }
}

// 설정 › 플레이북 — 섹션: 목록 · 본문. 앞으로 반복할 작업 방식(디자인 규칙 · 법 체크 등)을 문서로 모아 둔다.
//   문서는 src/playbooks/*.md (코드와 같이 커밋). 메뉴는 개발자 모드에서만 보인다 (menuConst dev: true)
export default function PlaybooksPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const mobile = useMobile()
  const picked = PLAYBOOKS.find((p) => p.key === params.get('doc'))
  const current = picked || PLAYBOOKS[0]
  const html = useMemo(() => (current ? renderMarkdown(current.text) : ''), [current])
  const doc = usePagedDoc(html)
  // 지금 쪽의 목차 = 이 쪽 이전에 시작한 마지막 ## 제목
  const headNow = [...doc.heads].reverse().find((h) => h.page <= doc.page)
  // 모바일 — 목록 화면 / 본문 화면을 나눈다 (?doc 있으면 본문, 뒤로가면 목록. 2026-10-30 모바일 설계 §4.15)
  const showList = !mobile || !picked
  const showBody = !mobile || !!picked

  return (
    <main className="page-flat">
      {mobile && picked ? (
        <PageHeader title={picked.title} back />
      ) : (
        <PageHeader title="플레이북" sub="앞으로 같은 방식으로 일하기 위한 문서 · 개발자 전용" />
      )}
      <div className={`fit-row ${styles.layout}`}>
        {showList && (
          <Section name="목록" id="playbook-list" sub={`${PLAYBOOKS.length}개`} flush fill>
            <ul className={styles.list}>
              {PLAYBOOKS.map((p) => (
                <li key={p.key}>
                  <button
                    type="button"
                    className={p.key === current?.key ? styles.on : undefined}
                    onClick={() => (mobile ? navigate(`?doc=${p.key}`) : setParams({ doc: p.key }))}
                  >
                    <b>{p.title}</b>
                    <span>{p.key}.md</span>
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {showBody && (
          <Section
            name="본문"
            id="playbook-body"
            title={mobile ? false : current?.title || '본문'}
            fill="stretch"
            flush
            bodyRef={doc.bodyRef}
            action={
              doc.heads.length > 1 && (
                <select
                  className={`form-input ${styles.toc}`}
                  aria-label="목차"
                  value={headNow ? headNow.page + '|' + headNow.text : ''}
                  onChange={(e) => doc.setPage(Number(e.target.value.split('|')[0]))}
                >
                  {!headNow && <option value="">목차</option>}
                  {doc.heads.map((h) => (
                    <option key={h.page + h.text} value={h.page + '|' + h.text}>
                      {h.text}
                    </option>
                  ))}
                </select>
              )
            }
            footer={
              current && (
                <Pager page={doc.page} pageCount={doc.count} onChange={doc.setPage} unit="쪽" />
              )
            }
          >
            {current ? (
              <div className={styles.pageBox} style={{ height: doc.box.h || 0 }}>
                <article
                  ref={doc.artRef}
                  className={`${styles.doc} ${styles.paged}`}
                  style={{
                    height: doc.box.h || 0,
                    columnWidth: doc.box.w ? `${doc.box.w - 2 * 16}px` : undefined,
                    columnGap: `${GAP}px`,
                    transform: `translateX(-${(doc.page - 1) * (doc.box.w - 2 * 16 + GAP)}px)`,
                  }}
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              </div>
            ) : (
              <p className={styles.empty}>문서 없음. src/playbooks 에 .md 를 넣으면 여기에 표시.</p>
            )}
          </Section>
        )}
      </div>
    </main>
  )
}
