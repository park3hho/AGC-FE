import { Link } from 'react-router-dom'

import Thumb from '@/components/Thumb'
import { STATE_SHORT, STATE_TONE } from '@/constants/productDbConst'
import styles from './Database.module.css'

// 데이터베이스 목록 한 줄 — 사진 · 이름 · 코드 · 이 목록에서 볼 값 · 판매처 점 5개 · 채우는 곳 링크
export default function DatabaseRow({
  item, // getProductDb items[] 하나
  info, // ReactNode?: 이 목록에서 볼 값 (사유 · 옵션 수 등)
  action, // { to, label }?: 채우는 화면으로 가기
  channels, // [{ key, label }]: 판매처 열
  selected, // boolean: 오른쪽 제품 자료에 열린 제품
  onSelect, // function: 누르면 제품 자료 열기
}) {
  return (
    <div
      data-fit-row
      role="button"
      tabIndex={0}
      className={`${styles.row} ${selected ? styles.rowOn : ''}`}
      onClick={onSelect}
      onKeyDown={(e) => e.key === 'Enter' && onSelect()}
    >
      <Thumb src={item.photoUrl} size={28} />
      <span className={styles.rowName}>
        <span className={styles.title}>{item.titleKo || item.titleCn || '-'}</span>
        <span className={styles.code}>{item.code}</span>
      </span>
      {info != null && <span className={styles.info}>{info}</span>}
      <span className={styles.dots}>
        {channels.map((c) => (
          <i
            key={c.key}
            title={`${c.label} ${STATE_SHORT[item.channels[c.key].state]}`}
            className={`${styles.dot} ${styles[`dot_${STATE_TONE[item.channels[c.key].state]}`]}`}
          />
        ))}
      </span>
      {action && (
        <Link to={action.to} className={styles.act} onClick={(e) => e.stopPropagation()}>
          {action.label}
        </Link>
      )}
    </div>
  )
}
