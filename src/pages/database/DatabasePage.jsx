import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { clearRequestCache } from '@/api/client'
import { getProductDb, syncProductDb } from '@/api/productDb'
import Icon from '@/components/Icon'
import PageHeader from '@/components/common/PageHeader'
import PageTabs from '@/components/common/PageTabs'
import { useMobile } from '@/hooks/useMobile'
import DatabaseChannels from './DatabaseChannels'
import DatabaseDetail from './DatabaseDetail'
import DatabaseMaterials from './DatabaseMaterials'
import styles from './Database.module.css'

const TABS = [
  { to: '/database', label: '판매처', end: true },
  { to: '/database/materials', label: '자료' },
]

// 데이터베이스 — 탭: 판매처 (/database) · 자료 (/database/materials) (2026-12-18 사용자 목업 A+B 확정)
//   판매처: 판매처마다 어디까지 올라갔고 왜 막혔는지 · 자료: 업로드 자료가 빠진 제품과 채우는 곳
//   어느 탭이든 제품을 누르면 오른쪽에 제품 자료. 판정은 BE 요건표 하나 (core/listing_requirement_config.py)
//   검색어 · 고른 판매처/자료 · 페이지 · 제품은 주소에 둔다
export default function DatabasePage({
  view = 'channels', // 'channels' | 'materials'
}) {
  const mobile = useMobile()
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState('')
  const q = params.get('q') || ''
  const selectedId = Number(params.get('id')) || null

  const load = () =>
    getProductDb()
      .then(setData)
      .catch((err) => setError(err.message))

  useEffect(() => {
    load()
  }, [])

  // 주소 바꾸기 — 목록 조건이 바뀌면 1페이지로 (resetPage=false: 페이지 · 제품만 바꿀 때)
  const set = (patch, resetPage = true) => {
    const next = new URLSearchParams(params)
    Object.entries(resetPage ? { page: '', ...patch } : patch).forEach(([k, v]) =>
      v === '' || v == null || (k === 'page' && v === 1) ? next.delete(k) : next.set(k, v),
    )
    setParams(next, { replace: true })
  }

  const sync = async () => {
    setSyncing(true)
    setSyncMsg('')
    try {
      await syncProductDb()
      clearRequestCache()
      await load()
      setSyncMsg('맞춤 완료')
    } catch (err) {
      setSyncMsg(err.message)
    } finally {
      setSyncing(false)
    }
  }

  const items = useMemo(() => {
    const word = q.trim().toLowerCase()
    if (!data || !word) return data?.items || []
    return data.items.filter((it) =>
      [it.code, it.titleKo, it.titleCn, it.brand?.name, it.brand?.text].some((v) =>
        (v || '').toLowerCase().includes(word),
      ),
    )
  }, [data, q])

  const page = Number(params.get('page')) || 1
  const common = { data, items, page, selectedId, set, hidden: mobile && !!selectedId }

  return (
    <main className="page-flat">
      <PageHeader
        title="데이터베이스"
        sub={<PageTabs items={TABS} />}
        subKeep
        action={
          <span className={styles.headAction}>
            <label className={styles.search}>
              <Icon name="search" size={14} />
              <input
                value={q}
                onChange={(e) => set({ q: e.target.value, id: '' })}
                placeholder="이름·코드·브랜드"
                aria-label="제품 검색"
              />
            </label>
            {syncMsg && <span className={styles.weak}>{syncMsg}</span>}
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={sync}
              disabled={syncing}
              title="등록 장부 → DB · 상표 연결 · 최근 실매입가 다시 계산 (마켓에는 아무것도 안 보냄)"
            >
              {syncing ? '맞추는 중' : '다시 맞추기'}
            </button>
          </span>
        }
      />

      {error && <p className="form-error">{error}</p>}
      {!data && !error && <p className={styles.weak}>불러오는 중</p>}
      {data && (
        <div className={`fit-row ${styles.layout} ${selectedId ? styles.withDetail : ''}`}>
          {view === 'materials' ? (
            <DatabaseMaterials
              {...common}
              m={params.get('m') || 'brand'}
              g={params.get('g') || ''}
              all={params.get('all') === '1'}
            />
          ) : (
            <DatabaseChannels
              {...common}
              ch={params.get('ch') || 'coupang'}
              f={params.get('f') || ''}
            />
          )}
          {selectedId && (
            <DatabaseDetail
              productId={selectedId}
              channels={data.channels}
              stateLabel={Object.fromEntries(data.states.map((s) => [s.key, s.label]))}
              onClose={() => set({ id: '' }, false)}
            />
          )}
        </div>
      )}
    </main>
  )
}
