import { useEffect, useState } from 'react'

import PageHeader from '@/components/common/PageHeader'

const BASE_URL = import.meta.env.VITE_API_URL || '/api'

// 설정 › 투자 설명 — 투자 설명 HTML 발표 자료 (2026-12-05). 로그인한 사용자만 BE(/invest-deck)에서 받아 화면 안에 띄움
export default function InvestDeckPage() {
  const [html, setHtml] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    fetch(`${BASE_URL}/invest-deck`, { credentials: 'include' })
      .then((r) => {
        if (r.status === 401) window.location.href = '/login'
        if (!r.ok) throw new Error('투자 설명 자료 불러오기 실패')
        return r.text()
      })
      .then(setHtml)
      .catch((e) => setError(e.message))
  }, [])
  const full = () => {
    const w = window.open('', '_blank')
    if (w) {
      w.document.write(html)
      w.document.close()
    }
  }
  return (
    <main className="page-flat">
      <PageHeader title="투자 설명" sub="발표 자료 · 화면 클릭 후 방향키로 넘김" action={html ? <button type="button" className="btn btn-secondary" onClick={full}>전체 화면</button> : null} />
      {error && <p style={{ padding: 16 }}>{error}</p>}
      {html && (
        <iframe
          title="투자 설명"
          srcDoc={html}
          style={{ display: 'block', width: '100%', height: 'calc(100dvh - 140px)', border: 0, background: '#0e0e0d' }}
        />
      )}
    </main>
  )
}
