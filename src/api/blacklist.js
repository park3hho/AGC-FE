import { request } from '@/api/client'

// 블랙리스트 (2026-12-01) — 고객 귀책 취소·반품 반복 고객. status: active(등록) · released(해제)
export const getBlacklist = ({ status, page = 1, size = 30 } = {}) => {
  const q = new URLSearchParams({ page, size })
  if (status) q.set('status', status)
  return request(`/blacklist?${q}`, { errorMsg: '블랙리스트를 불러오지 못했어요' })
}

export const patchBlacklist = (id, body) =>
  request(`/blacklist/${id}`, { method: 'PATCH', body, errorMsg: '블랙리스트를 저장하지 못했어요' })

export const addBlacklist = (order_code, reason) =>
  request('/blacklist', { method: 'POST', body: { order_code, reason }, errorMsg: '블랙리스트에 올리지 못했어요' })
