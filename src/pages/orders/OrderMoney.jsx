import { useRef, useState } from 'react'

import Section from '@/components/common/Section'
import { MARKETS } from '@/constants/orderConst'
import { autoDecideText } from '@/utils/nextAction'
import { formatWon } from '@/utils/pricing'
import styles from './Orders.module.css'

// 판매 › 주문 접수 › 금액 — 들어온 돈(판매가 · 할인 · 고객 결제 · 수수료 · 정산)과 나간 돈(구매 · 운임비) · 이익 (2026-10-29)
//   나간 돈은 구매처와 상관없이 구매 · 운임비 두 줄 (2026-12-19). 타오바오는 구매(타오바오 결제)와 운임비(집운 결제) 시점이 달라 따로 채워지고,
//   미국 아마존은 한 번에 결제하므로 us_purchase 기록의 상품값(+세금) · 배송비 달러를 바로 원화로 (달러 × 오늘 환율 × 1.015 카드 보정, 추정)
//   빠진 돈 줄(할인 · 수수료 · 구매 · 운임비)을 누르면 아래에 증빙이 펼쳐진다 — 파일은 새 탭에서 열림, 그 자리에서 올리기
//   원화가 확정되지 않은 비용은 위안 × 오늘 환율로 추정하고 '(추정)' 을 붙인다

const won = (n) => (n == null ? '-' : n.toLocaleString('ko-KR'))
const minus = (n) => (n == null ? '-' : `−${won(n)}`)

// 마켓 정산 화면 — 수수료 증빙을 아직 파일로 못 받았을 때 바로 가 보는 곳
const SETTLE_LINKS = {
  coupang: {
    label: '쿠팡 Wing 정산 현황',
    url: 'https://wing.coupang.com/tenants/msf/wing/view/payment-report-view',
  },
  naver: {
    label: '스마트스토어 정산 내역',
    url: 'https://sell.smartstore.naver.com/#/naverpay/settlemgt/settlement',
  },
}

const CHARGED = { approved: '승인 금액', settled: '청구 확정' }

// 비용 1건의 원화 — 실제 청구 원화 > 원화 결제창 금액 > 위안 × 환율(추정)
export function costKrw(cny, { chargedKrw, chargedStatus, payCurrency, payAmount }, fx) {
  if (chargedKrw !== '' && chargedKrw != null)
    return {
      krw: Number(chargedKrw),
      est: chargedStatus === 'none',
      how: CHARGED[chargedStatus] || '청구 원화',
    }
  if (payCurrency === 'KRW' && payAmount)
    return { krw: Math.round(Number(payAmount)), est: false, how: '원화 결제' }
  if (cny && fx)
    return {
      krw: Math.round(Number(cny) * Number(fx)),
      est: true,
      how: `¥${cny} × ${Number(fx).toFixed(2)}`,
    }
  return { krw: null, est: true, how: '금액 없음' }
}

// 환불 뒤 남은 구매 비용 — 전액 환불(환불 위안이 비면 전액)은 null, 부분 환불은 못 돌려받은 비율만 (BE sales_service._cost_left 와 같은 규칙, 2026-12-31)
export function purchaseCost(p, fx) {
  const c = costKrw(p.paidCny, p, fx)
  if (p.refundStatus !== 'success' && !(p.memo || '').includes('退款成功')) return c
  const paid = Number(p.paidCny)
  const back = p.refundCny === '' || p.refundCny == null ? paid : Number(p.refundCny)
  if (!(paid > 0) || back >= paid) return null
  return {
    ...c,
    krw: c.krw == null ? null : Math.round((c.krw * (paid - back)) / paid),
    how: `${c.how} · ¥${p.refundCny} 환불 제외`,
  }
}

// 미국(아마존) 달러 1건의 원화 — 카드 청구 확정 전이라 달러 × 오늘 환율 × 1.015 (playbooks/us-order-fulfillment.md 4절)
const CARD_FX = 1.015
const usd = (n) => `$${Number(n).toFixed(2)}`
export function usdKrw(amount, fxUsd) {
  if (amount == null) return { krw: null, est: true, how: '금액 없음' }
  if (!fxUsd) return { krw: null, est: true, how: `${usd(amount)} · 환율 없음` }
  return {
    krw: Math.round(Number(amount) * Number(fxUsd) * CARD_FX),
    est: true,
    how: `${usd(amount)} × ${Number(fxUsd).toFixed(1)} × ${CARD_FX}`,
  }
}
// 아마존 주문 1건 → 구매(상품값 + 세금) · 운임비(배송비) 달러. 상품값이 비었으면 합계 − 배송비
function usSplit(u) {
  const ship = u.shipUsd ?? null
  const item = u.itemUsd != null ? u.itemUsd : u.totalUsd != null ? u.totalUsd - (ship || 0) : null
  const buy = item == null ? null : Math.round((item + (u.taxUsd || 0)) * 100) / 100
  return { buy, ship }
}

function Docs({ docs }) {
  if (!docs.length) return <p className={styles.evNone}>올린 증빙이 없어요.</p>
  return (
    <ul className={styles.evList}>
      {docs.map((d) => (
        <li key={d.id}>
          <a href={d.url} target="_blank" rel="noreferrer">
            {d.contentType === 'application/pdf' ? 'PDF' : '사진'} · {d.name} ↗
          </a>
          {d.memo && <small>{d.memo}</small>}
        </li>
      ))}
    </ul>
  )
}

function UploadButton({ onFile, busy }) {
  const ref = useRef(null)
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onFile(f)
        }}
      />
      <button
        type="button"
        className="btn-secondary btn-sm"
        disabled={busy}
        onClick={() => ref.current?.click()}
      >
        {busy ? '올리는 중…' : '증빙 올리기'}
      </button>
    </>
  )
}

// 빠진 돈 한 줄 — 누르면 증빙 칸이 펼쳐진다
function CutRow({ k, open, onToggle, label, value, note, children }) {
  return (
    <>
      <button
        type="button"
        className={`${styles.mRow} ${styles.mCut} ${open ? styles.mOpen : ''}`}
        onClick={() => onToggle(open ? null : k)}
        aria-expanded={open}
        title="눌러서 증빙 보기"
      >
        <span className={styles.mLabel}>
          {label} <i className={styles.mCaret}>{open ? '▾' : '▸'} 증빙</i>
        </span>
        <span className={styles.mVal}>
          {value}
          {note && <small>{note}</small>}
        </span>
      </button>
      {open && <div className={styles.evBox}>{children}</div>}
    </>
  )
}

export default function OrderMoney({
  order: o, // 고른 주문 (화면 모양)
  purchases, // 이 주문의 타오바오 구매 [] | null(불러오는 중)
  jiyuns, // 이 주문의 집운 기록 [] | null
  docs, // 이 주문의 증빙 []
  fx, // string|number: 오늘 1위안 원화 (추정용)
  fxUsd, // string|number: 오늘 1달러 원화 (미국 구매 환산)
  usPurchases, // 이 주문의 미국 구매(아마존) [] | null(불러오는 중)
  us, // boolean: 미국(아마존) 직배송 주문 — 구매 · 운임비를 아마존 기록 한 건에서
  onUpload, // async (file, { kind, purchaseId?, jiyunId? }) => void
  onShowRaw, // () => void: 마켓 원본 보기
  onPurchase, // (id?) => void: 구매기록 열기
  onJiyun, // (id?) => void: 집운 기록 열기
  bare, // boolean?: 섹션 없이 내용만 (주문 상세 › 금액 탭 안, 2026-12-13)
}) {
  const [open, setOpen] = useState(null)
  const [busy, setBusy] = useState(null)
  const a = o.amount
  const m = MARKETS[o.market]?.label || o.market
  const cancelled = o.stage === 'cancelled'

  const up = (key, meta) => async (file) => {
    setBusy(key)
    try {
      await onUpload(file, meta)
    } finally {
      setBusy(null)
    }
  }
  const docsOf = (pred) => (docs || []).filter(pred)

  // 환불 성공한 구매(중복 구매 등)는 나간 돈에서 뺀다 (2026-11-30)
  const pList = (purchases || [])
    .map((p) => ({ p, c: purchaseCost(p, fx) }))
    .filter((x) => x.c)
  const jList = (jiyuns || []).map((j) => ({ j, c: costKrw(j.feeCny, j, fx) }))
  // 미국(아마존) — 한 번 결제에 상품값 · 배송비가 같이 있다
  const uList = (usPurchases || [])
    .filter((u) => u.status !== 'cancelled')
    .map((u) => {
      const s = usSplit(u)
      return { u, s, buy: usdKrw(s.buy, fxUsd), ship: usdKrw(s.ship, fxUsd) }
    })
  const sum = (list, f = (x) => x.c) => list.reduce((t, x) => t + (f(x).krw || 0), 0)
  const buyList = us ? uList.filter((x) => x.s.buy != null) : pList
  const shipList = us ? uList.filter((x) => x.s.ship != null) : jList
  const pKrw = !buyList.length ? null : us ? sum(buyList, (x) => x.buy) : sum(pList)
  const jKrw = !shipList.length ? null : us ? sum(shipList, (x) => x.ship) : sum(jList)
  const pEst = us ? buyList.length > 0 : pList.some((x) => x.c.est)
  const jEst = us ? shipList.length > 0 : jList.some((x) => x.c.est)
  const buyNote = us
    ? buyList.map((x) => x.buy.how).join(' · ')
    : pList.map((x) => x.c.how).join(' · ')
  const shipNote = us
    ? shipList.map((x) => x.ship.how).join(' · ')
    : jList.length
      ? jList.map((x) => x.c.how).join(' · ')
      : '집운 창고 입고 뒤 결제'
  const pLoading = us ? usPurchases == null : purchases == null
  const jLoading = us ? usPurchases == null : jiyuns == null
  const where = us ? '아마존' : '타오바오'
  const settle = a ? a.settlement : (o.totalPrice ?? null)
  const profit = cancelled || settle == null ? null : settle - (pKrw || 0) - (jKrw || 0)
  const profitEst = a?.estimated || pEst || jEst || jKrw == null
  const missing = [pKrw == null && '구매', jKrw == null && '운임비'].filter(Boolean)

  return (
    <MoneyWrap
      bare={bare}
      sub={
        profit == null
          ? cancelled
            ? '취소·반품'
            : null
          : `이익 ${profit >= 0 ? '+' : '−'}${won(Math.abs(profit))}원${profitEst ? ' (추정)' : ''}`
      }
    >
      <div className={styles.money}>
        <div className={styles.mHead}>들어온 돈</div>
        <div className={styles.mRow}>
          <span className={styles.mLabel}>판매가(총액)</span>
          <span className={styles.mVal}>{formatWon(a ? a.total : o.totalPrice)}</span>
        </div>
        {a?.discount > 0 && (
          <CutRow
            k="discount"
            open={open === 'discount'}
            onToggle={setOpen}
            label="할인"
            value={minus(a.discount)}
          >
            <p>
              고객이 받은 할인 금액. 이익은 정산 금액 기준이라 할인을 따로 빼지 않음.
            </p>
            <div className={styles.evActs}>
              <button type="button" className="btn-secondary btn-sm" onClick={onShowRaw}>
                마켓 원본 보기
              </button>
            </div>
          </CutRow>
        )}
        <div className={styles.mRow}>
          <span className={styles.mLabel}>고객 결제</span>
          <span className={styles.mVal}>{formatWon(a ? a.paid : o.totalPrice)}</span>
        </div>
        {a && (
          <CutRow
            k="fee"
            open={open === 'fee'}
            onToggle={setOpen}
            label={`${m} 수수료${a.estimated && a.feeRate != null ? '(추정)' : ''}`}
            value={minus(a.fee)}
            note={
              a.feeDetail.length
                ? a.feeDetail.map((f) => `${f.label} ${won(f.amount)}`).join(' · ')
                : a.feeRate != null
                  ? `${a.feeRate}%`
                  : ''
            }
          >
            <Docs docs={docsOf((d) => d.kind === 'market')} />
            <div className={styles.evActs}>
              {SETTLE_LINKS[o.market] && (
                <a href={SETTLE_LINKS[o.market].url} target="_blank" rel="noreferrer">
                  {SETTLE_LINKS[o.market].label} ↗
                </a>
              )}
              <UploadButton busy={busy === 'fee'} onFile={up('fee', { kind: 'market' })} />
            </div>
          </CutRow>
        )}
        <div className={`${styles.mRow} ${styles.mTotal}`}>
          <span className={styles.mLabel}>
            {cancelled
              ? '정산'
              : a?.actual
                ? '정산 확정'
                : a?.estimated
                  ? '정산 예정(추정)'
                  : '정산 예정'}
          </span>
          <span className={styles.mVal}>
            {cancelled ? '없음 (취소·반품)' : settle == null ? '-' : formatWon(settle)}
            {a?.actual && o.settlementDate && <small>{o.settlementDate}</small>}
            {/* 자동 구매확정 예정일 (2026-11-16) */}
            {!cancelled &&
              o.autoDecide &&
              (() => {
                const ad = autoDecideText(o.autoDecide)
                return (
                  <small className={`${styles.adLine} ${styles['ad_' + ad.tone]}`} title={ad.title}>
                    <i className={styles.adDot} />
                    {ad.text}
                  </small>
                )
              })()}
          </span>
        </div>
        {/* 쿠팡 빠른정산 90% (예상, 2026-12-12) — 구매확정 다음 날 90% 입금 예상 · 잔액 10% 따로. 쿠팡 API 에 선지급 정보가 없어 계산값(입금 확인 아님) */}
        {!cancelled && o.settle?.fast90 && (
          <>
            <div className={styles.mRow}>
              <span className={styles.mLabel}>정산 90% (예상)</span>
              <span className={styles.mVal}>
                {formatWon(o.settle.fast90.amount)}
                <small
                  className={`${styles.adLine} ${styles[o.settle.fast90.state === 'scheduled' ? 'ad_info' : 'ad_success']}`}
                  title="쿠팡 API 에 선지급 내역이 없어 구매확정 다음 날 기준으로 계산했어요. 실제 입금액·일자는 광고비 공제·영업일에 따라 달라질 수 있어요."
                >
                  <i className={styles.adDot} />
                  {o.settle.fast90.state === 'settled'
                    ? '정산 완료'
                    : `90% 입금 예상 ${o.settle.fast90.expectedOn.slice(5)}`}
                </small>
              </span>
            </div>
            <div className={styles.mRow}>
              <span className={styles.mLabel}>잔액 10%</span>
              <span className={styles.mVal}>
                {formatWon(o.settle.fast90.balance)}
                <small
                  className={`${styles.adLine} ${styles[o.settle.fast90.state === 'settled' ? 'ad_success' : 'ad_weak']}`}
                >
                  <i className={styles.adDot} />
                  {o.settle.fast90.state === 'settled'
                    ? '정산 완료'
                    : o.settle.fast90.balanceDueOn
                      ? `${o.settle.fast90.balanceDueOn.slice(5)} 정산 예정`
                      : '대기'}
                </small>
              </span>
            </div>
          </>
        )}

        <div className={styles.mHead}>나간 돈 (원가)</div>
        <CutRow
          k="purchase"
          open={open === 'purchase'}
          onToggle={setOpen}
          label={`구매${pEst ? '(추정)' : ''}`}
          value={pLoading ? '…' : pKrw != null ? minus(pKrw) : '아직 없음'}
          note={buyNote ? `${where} · ${buyNote}` : where}
        >
          {us ? (
            <>
              {!uList.length && <p className={styles.evNone}>아직 아마존 구매 기록 없음.</p>}
              {uList.map(({ u, s, buy }) => (
                <div key={u.id} className={styles.evItem}>
                  <div className={styles.evMeta}>
                    <b>{u.platformOrderNo}</b>
                    <span>
                      {u.itemUsd != null ? `상품 ${usd(u.itemUsd)}` : ''}
                      {u.taxUsd ? ` · 세금 ${usd(u.taxUsd)}` : ''}
                      {u.totalUsd != null ? ` · 결제 합계 ${usd(u.totalUsd)}` : ''}
                      {s.buy != null &&
                        ` · ${buy.krw == null ? '-' : won(buy.krw) + '원'} (${buy.how})`}
                      {u.eta ? ` · 도착 예정 ${u.eta}` : ''}
                    </span>
                  </div>
                </div>
              ))}
              <Docs docs={docsOf((d) => d.kind === 'card' && !d.purchaseId && !d.jiyunId)} />
              <div className={styles.evActs}>
                <UploadButton busy={busy === 'us'} onFile={up('us', { kind: 'card' })} />
              </div>
            </>
          ) : (
            <>
              {!pList.length && <p className={styles.evNone}>아직 타오바오 구매기록 없음.</p>}
              {pList.map(({ p, c }) => (
                <div key={p.id} className={styles.evItem}>
                  <div className={styles.evMeta}>
                    <b>{p.taobaoOrderNo}</b>
                    <span>
                      {p.paidCny ? `실결제 ¥${p.paidCny}` : ''}
                      {p.payAmount ? ` · 결제창 ${p.payCurrency} ${p.payAmount}` : ''}
                      {` · ${c.krw == null ? '-' : won(c.krw) + '원'} (${c.how})`}
                    </span>
                  </div>
                  <Docs
                    docs={docsOf((d) => d.purchaseId === p.id || (d.kind === 'card' && !d.jiyunId))}
                  />
                  <div className={styles.evActs}>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => onPurchase(p.id)}
                    >
                      구매기록 보기
                    </button>
                    <UploadButton
                      busy={busy === `p${p.id}`}
                      onFile={up(`p${p.id}`, { kind: 'purchase', purchaseId: p.id })}
                    />
                  </div>
                </div>
              ))}
            </>
          )}
        </CutRow>
        <CutRow
          k="jiyun"
          open={open === 'jiyun'}
          onToggle={setOpen}
          label={`운임비${jEst ? '(추정)' : ''}`}
          value={jLoading ? '…' : jKrw != null ? minus(jKrw) : '아직 없음'}
          note={us ? `아마존 배송비${shipNote ? ` · ${shipNote}` : ''}` : `집운 · ${shipNote}`}
        >
          {us ? (
            <>
              {!shipList.length && <p className={styles.evNone}>아마존 배송비 기록 없음.</p>}
              {shipList.map(({ u, s, ship }) => (
                <div key={u.id} className={styles.evItem}>
                  <div className={styles.evMeta}>
                    <b>{u.platformOrderNo}</b>
                    <span>
                      {`한국행 배송비 ${usd(s.ship)} · ${ship.krw == null ? '-' : won(ship.krw) + '원'} (${ship.how})`}
                    </span>
                  </div>
                </div>
              ))}
              <p className={styles.evNone}>구매와 같은 아마존 결제 한 건. 증빙은 구매 줄에.</p>
            </>
          ) : (
            <>
              {!jList.length && (
                <p className={styles.evNone}>아직 집운 결제 기록 없음 (창고 입고 뒤 결제).</p>
              )}
              {jList.map(({ j, c }) => (
                <div key={j.id} className={styles.evItem}>
                  <div className={styles.evMeta}>
                    <b>{j.jiyunNo}</b>
                    <span>
                      {j.weightKg ? `${j.weightKg}kg · ` : ''}
                      {j.feeCny ? `¥${j.feeCny}` : ''}
                      {` · ${c.krw == null ? '-' : won(c.krw) + '원'} (${c.how})`}
                    </span>
                  </div>
                  <Docs docs={docsOf((d) => d.jiyunId === j.id)} />
                  <div className={styles.evActs}>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => onJiyun(j.id)}
                    >
                      집운 기록 보기
                    </button>
                    <UploadButton
                      busy={busy === `j${j.id}`}
                      onFile={up(`j${j.id}`, { kind: 'jiyun', jiyunId: j.id })}
                    />
                  </div>
                </div>
              ))}
            </>
          )}
        </CutRow>
        <div
          className={`${styles.mRow} ${styles.mTotal} ${profit != null && profit < 0 ? styles.mLoss : ''}`}
        >
          <span className={styles.mLabel}>이익{profitEst && profit != null ? '(추정)' : ''}</span>
          <span className={styles.mVal}>
            {profit == null ? '-' : `${profit < 0 ? '−' : ''}${won(Math.abs(profit))}원`}
            {profit != null && missing.length > 0 && <small>{missing.join(' · ')} 빠짐</small>}
          </span>
        </div>
      </div>
    </MoneyWrap>
  )
}

function MoneyWrap({ bare, sub, children }) {
  if (bare) return children
  return (
    <Section name="금액" id="money" sub={sub}>
      {children}
    </Section>
  )
}
