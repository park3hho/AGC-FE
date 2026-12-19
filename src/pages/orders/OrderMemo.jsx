import { useEffect, useState } from 'react'

import { saveOrderMemo } from '@/api/order'

import styles from './Orders.module.css'

// 비고 — 자동 기입(서버·루틴, 읽기 전용)과 직접 기입(사람)을 나눠 보여 준다 (2026-12-19)
export default function OrderMemo({ order, onSaved }) {
  const [text, setText] = useState(order.memoManual || '')
  const [busy, setBusy] = useState(false)
  useEffect(() => setText(order.memoManual || ''), [order.id, order.memoManual])
  const auto = order.memoAuto || []
  const dirty = text.trim() !== (order.memoManual || '').trim()

  const save = async () => {
    if (!dirty || busy) return
    setBusy(true)
    try {
      onSaved(await saveOrderMemo(order.id, text))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.memo}>
      <div className={styles.memoHead}>
        <b>비고</b>
        <span className={styles.weak}>자동 {auto.length} · 직접 {order.memoManual ? 1 : 0}</span>
      </div>
      {auto.map((m) => (
        <div key={m.key} className={styles.memoAuto}>
          <span className={styles.memoTag}>자동</span>
          <span>{m.text}</span>
          <span className={styles.weak}> · {(m.at || '').slice(5, 16).replace('T', ' ')}</span>
        </div>
      ))}
      <div className={styles.memoManual}>
        <span className={styles.memoTag}>직접</span>
        <textarea
          value={text}
          rows={2}
          placeholder="직접 적는 메모 (저장은 칸 밖을 누를 때)"
          onChange={(e) => setText(e.target.value)}
          onBlur={save}
          disabled={busy}
        />
      </div>
    </div>
  )
}
