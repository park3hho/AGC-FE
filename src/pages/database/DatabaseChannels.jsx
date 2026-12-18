import { useMemo } from 'react'

import Section from '@/components/common/Section'
import { STATE_ORDER, STATE_TONE } from '@/constants/productDbConst'
import { channelFilter, channelStats } from '@/utils/productDb'
import DatabaseList from './DatabaseList'
import DatabaseRow from './DatabaseRow'
import styles from './Database.module.css'

const pct = (n, total) => (total ? (n / total) * 100 : 0)

// 데이터베이스 › 판매처 탭 — 섹션: 판매처 현황 · 상태·사유 · 제품 목록
//   판매처를 고르면 상태 · 막힌 사유 순위, 상태나 사유를 고르면 그 제품 목록 (주소: ch · f · page)
export default function DatabaseChannels({
  data, // getProductDb 결과
  items, // 검색어로 거른 제품
  ch, // 고른 판매처 key
  f, // 목록 필터 — 's:상태' · 'r:사유' (빈 값이면 막힘 → 판매중)
  page, // number
  selectedId, // 열린 제품 id
  set, // function(patch): 주소 바꾸기
  hidden, // boolean: 모바일에서 제품 자료를 볼 때 숨김
}) {
  const channels = data.channels
  const label = Object.fromEntries((data.states || []).map((s) => [s.key, s.label]))
  const all = useMemo(
    () => Object.fromEntries(channels.map((c) => [c.key, channelStats(data.items, c.key)])),
    [data, channels],
  )
  const cur = channels.find((c) => c.key === ch) || channels[0]
  const stats = useMemo(() => channelStats(items, cur.key), [items, cur.key])
  const filter = f || (stats.states.blocked ? 's:blocked' : 's:selling')
  const rows = useMemo(() => items.filter(channelFilter(cur.key, filter)), [items, cur.key, filter])
  const target = data.items.length - (all[cur.key].states.na || 0)
  const maxReason = stats.reasons[0]?.[1] || 1
  const reasonCount = new Map(stats.reasons)
  const hide = hidden ? 'mobile-hidden' : ''

  const row = (key, text, n, extra) => (
    <button
      type="button"
      key={key}
      className={`${styles.stRow} ${filter === key ? styles.on : ''} ${extra || ''}`}
      onClick={() => set({ f: key })}
    >
      {text}
      <span className={styles.count}>{n.toLocaleString()}</span>
    </button>
  )

  return (
    <>
      <div className={`fit-col ${hide}`}>
        <Section name="판매처 현황" id="channels" sub="숫자 = 판매중" flush>
          {channels.map((c) => {
            const s = all[c.key].states
            const total = data.items.length - (s.na || 0)
            return (
              <button
                type="button"
                key={c.key}
                className={`${styles.chRow} ${c.key === cur.key ? styles.on : ''}`}
                onClick={() => set({ ch: c.key, f: '' })}
              >
                <b>{c.label}</b>
                <span className={styles.bar}>
                  {STATE_ORDER.filter((k) => s[k]).map((k) => (
                    <i
                      key={k}
                      className={styles[`dot_${STATE_TONE[k]}`]}
                      style={{ width: `${pct(s[k], total)}%` }}
                      title={`${label[k]} ${s[k].toLocaleString()}`}
                    />
                  ))}
                </span>
                <span className={styles.count}>{(s.selling || 0).toLocaleString()}</span>
              </button>
            )
          })}
        </Section>

        <Section name="등록 요건" id="requirements" sub={cur.label} flush>
          <div className={styles.reqList}>
            {(cur.needs || []).map((r) => {
              const n = reasonCount.get(r) || 0
              return (
                <span key={r}>
                  <span>{r.replace(/ 없음$| 전$| 밖$/, '')}</span>
                  <span className={n ? styles.lack : styles.weak}>
                    {n ? `빠짐 ${n.toLocaleString()}` : '충족'}
                  </span>
                </span>
              )
            })}
            {(cur.script || []).map((r) => (
              <span
                key={r}
                className={styles.weak}
                title="등록 스크립트가 판정 · 걸린 제품은 아래 막힌 사유에 표시"
              >
                <span>{r}</span>
                <span>스크립트</span>
              </span>
            ))}
            {(cur.soft || []).map((r) => (
              <span key={r} className={styles.weak}>
                <span>{r}</span>
                <span>알림</span>
              </span>
            ))}
          </div>
        </Section>

        <Section
          name="상태·사유"
          id="reasons"
          title={cur.label}
          sub={`대상 ${target.toLocaleString()}`}
          flush
          fill
        >
          {STATE_ORDER.filter((k) => stats.states[k]).map((k) => (
            <div key={k}>
              {row(
                `s:${k}`,
                <span className={styles.stName}>
                  <i className={`${styles.dot} ${styles[`dot_${STATE_TONE[k]}`]}`} />
                  {label[k]}
                </span>,
                stats.states[k],
              )}
              {k === 'blocked' &&
                stats.reasons.map(([r, n]) =>
                  row(
                    `r:${r}`,
                    <span className={styles.reasonName}>
                      <span>{r}</span>
                      <span className={styles.rBar}>
                        <i style={{ width: `${pct(n, maxReason)}%` }} />
                      </span>
                    </span>,
                    n,
                    styles.sub2,
                  ),
                )}
            </div>
          ))}
        </Section>
      </div>

      <DatabaseList
        name="제품 목록"
        id="list"
        title={`${cur.label} · ${filter.startsWith('r:') ? filter.slice(2) : label[filter.slice(2)]}`}
        rows={rows}
        page={page}
        onPage={(n) => set({ page: n }, false)}
        className={hide}
        renderRow={(it) => {
          const c = it.channels[cur.key]
          const info =
            c.state === 'blocked'
              ? c.reasons.join(' · ')
              : c.listed
                ? `상품 ${c.listed}개${c.notes.length ? ` · ${c.notes[0]}` : ''}`
                : c.notes[0] || ''
          return (
            <DatabaseRow
              key={it.id}
              item={it}
              info={info}
              channels={channels}
              selected={it.id === selectedId}
              onSelect={() => set({ id: it.id === selectedId ? '' : it.id }, false)}
            />
          )
        }}
      />
    </>
  )
}
