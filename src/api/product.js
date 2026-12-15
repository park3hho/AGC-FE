import { fileUrl, request, requestAll, upload } from '@/api/client'
import { getPriceResearch, toResearchSummary } from '@/api/priceResearch'
import { toKstDate } from '@/utils/date'
import { pricingStatusOf } from '@/utils/pricing'

// BE 응답(snake_case) → 화면에서 쓰는 모양(camelCase). 스펙: docs/api-contract.md
const toProduct = (p) => ({
  id: p.id,
  code: p.code,
  titleCn: p.title_cn || '',
  titleKo: p.title_ko || '',
  photoPath: p.photo_url || '', // BE 에 저장된 값 그대로 — 가격조사에 연결할 때 보낸다
  photoUrl: fileUrl(p.photo_url), // 화면에 띄울 주소
  hoverPhotoPath: p.photo_hover_url || '', // 대표이미지(전환용) — 자사몰 카드 마우스오버 연출컷 (BE 값 그대로)
  hoverPhotoUrl: fileUrl(p.photo_hover_url), // 대표이미지(전환용) — 화면에 띄울 주소
  photoPaths: p.photos || [], // 추가 사진(갤러리) — BE 에 저장된 값 그대로, 순서대로
  photos: (p.photos || []).map(fileUrl), // 추가 사진 — 화면에 띄울 주소
  // 제품 정보 — 리서치 때 함께 찾아 저장, 상세페이지 '제품 정보' 표가 쓴다
  manufacturer: p.manufacturer || '',
  ingredients: p.ingredients || '',
  allergens: p.allergens || '',
  shelfLife: p.shelf_life || '',
  storage: p.storage || '',
  // 수입신고용 성분 자료 — 신고 때 있으면 쓰고, 없으면 찾아서 여기 저장 (2026-11-14)
  labelPaths: p.label_images || [], // 성분표·영양성분표 이미지 — BE 값 그대로
  labelImages: (p.label_images || []).map(fileUrl), // 화면에 띄울 주소
  nutrition: p.nutrition || '',
  // 분류 — 자사몰 메뉴가 이 값으로 거른다 (코드 목록: getProductCategories)
  category: p.category || 'beverage',
  subcategory: p.subcategory || '',
  teaForm: p.tea_form || '',
  // 구매처 — 어느 나라 어느 플랫폼에서 사 오는 제품인가 (코드 목록: getProductSources). 기본 CN · taobao
  sourceCountry: p.source_country || 'CN',
  sourcePlatform: p.source_platform || 'taobao',
  addedAt: toKstDate(p.created_at), // 제품 코드 추가일
  createdAt: p.created_at, // 제품 추가 시각 (ISO) — 리서치 시작
  surveyCount: p.survey_count ?? 0,
  // 목록에서만 오는 값 (상세 응답엔 없음)
  latestSurvey: p.latest_survey
    ? {
        id: p.latest_survey.id,
        code: p.latest_survey.code,
        surveyDate: p.latest_survey.survey_date,
        optionCount: p.latest_survey.option_count,
        minPriceCny: p.latest_survey.min_price_cny, // 문자열 "39.90" · 옵션이 없으면 null
        minPriceUsd: p.latest_survey.min_price_usd ?? null, // 미국 상품 — 달러 최저가
      }
    : null,
  pricedPlatforms: p.priced_platforms || [], // 판매가를 저장한 판매처 키
  requiredPlatforms: p.required_platforms, // 완료 필수 판매처 키 (구매 국가별 판매처 설정)
  bundleUnpriced: p.bundle_unpriced || 0, // 채택한 묶음 중 판매가가 빈 칸 수 (판매처 × 묶음)
  shippingUnknown: p.shipping_unknown || 0, // 최근 조사에서 용량을 못 읽어 배송비를 모르는 옵션 수
  // 미국 상품도 쿠팡·네이버 가격 책정 (2026-12-14 — BE 가 달러 원가를 위안 환산값으로 내줌)
  pricingStatus: pricingStatusOf(
    p.priced_platforms || [],
    !!p.latest_survey || p.survey_count > 0,
    p.shipping_unknown || 0,
    p.required_platforms,
  ),
})

// 제품 전부 (BE 는 100개씩 → 페이지를 다 받아 합친다)
export const getProducts = async () => {
  const items = await requestAll('/products', { errorMsg: '제품 목록을 불러오지 못했어요' })
  return items.map(toProduct)
}

// 제품 상세 + 그 제품의 가격 조사 요약 (조사일 최근 순)
export const getProduct = async (id) => {
  const data = await request(`/products/${id}`, { errorMsg: '제품을 불러오지 못했어요' })
  return { product: toProduct(data.product), surveys: data.price_surveys.map(toResearchSummary) }
}

// 제품에 모인 사진 전부 — 대표 사진 + 추가 사진(갤러리) + 가격 조사들의 옵션(맛)별 사진. 같은 파일은 한 번만.
// 반환: [{ url, label }] (label: '대표' 또는 '옵션1 · 옵션2')
// 조사 하나를 못 불러와도 나머지 사진은 보여준다.
export const getProductPhotos = async (product, surveys) => {
  const details = await Promise.all(surveys.map((s) => getPriceResearch(s.id).catch(() => null)))
  const photos = []
  const seen = new Set()
  const add = (url, label) => {
    if (!url || seen.has(url)) return
    seen.add(url)
    photos.push({ url, label })
  }
  add(product.photoUrl, '대표이미지')
  add(product.hoverPhotoUrl, '대표이미지(전환용)')
  const extra = product.photos || []
  extra.forEach((u, i) => add(u, `추가 ${i + 1}`))
  details.forEach((d) => {
    if (!d) return
    add(d.photoUrl, '대표')
    d.options.forEach((o) => add(o.photoUrl, [o.option1, o.option2].filter(Boolean).join(' · ')))
  })
  return photos
}

// 분류 코드와 이름 — { beverage: { label, sub: { soda: '탄산', … } }, tea: { label, sub, forms } }. 한 번 받아 둔다 (BE utils/category.py)
let categoriesPromise = null
export const getProductCategories = () => {
  categoriesPromise ||= request('/products/categories', { errorMsg: '분류를 불러오지 못했어요' })
    .then((d) => d.categories)
    .catch((e) => {
      categoriesPromise = null
      throw e
    })
  return categoriesPromise
}

// 구매 국가·플랫폼 코드와 이름 — { countries: { CN: '중국', … }, platforms: { taobao: '타오바오', … } }. 한 번 받아 둔다 (BE core/source_config.py)
let sourcesPromise = null
export const getProductSources = () => {
  sourcesPromise ||= request('/products/sources', { errorMsg: '구매처 목록을 불러오지 못했어요' })
    .then((d) => ({ countries: d.countries, platforms: d.platforms, inUse: d.in_use || ['CN'] })) // inUse — 제품이 쓰는 구매 국가
    .catch((e) => {
      sourcesPromise = null
      throw e
    })
  return sourcesPromise
}

// 분류 이름 — '음료 › 차음료'. 목록을 아직 못 받았으면 코드 그대로
export const categoryLabel = (cats, p) => {
  const c = cats?.[p.category]
  if (!c) return [p.category, p.subcategory].filter(Boolean).join(' › ')
  return [
    c.label,
    c.sub[p.subcategory] || (p.subcategory ? p.subcategory : '소분류 없음'),
    c.forms?.[p.teaForm],
  ]
    .filter(Boolean)
    .join(' › ')
}

// 다음 제품 코드 미리보기 — 실제 코드는 등록 응답의 code
export const getNextProductCode = async () => {
  const data = await request('/products/next-code')
  return data.code
}

export const uploadPhoto = async (file) => {
  const data = await upload('/uploads/photos', file, { errorMsg: '사진을 올리지 못했어요' })
  return data.url
}

// 제품 정보 저장 — 빈 칸은 null 로 보내 비운다
export const updateProductInfo = async (id, info) => {
  const v = (s) => (s && s.trim() ? s.trim() : null)
  const data = await request(`/products/${id}`, {
    method: 'PATCH',
    body: {
      manufacturer: v(info.manufacturer),
      ingredients: v(info.ingredients),
      allergens: v(info.allergens),
      shelf_life: v(info.shelfLife),
      storage: v(info.storage),
      category: info.category || 'beverage',
      subcategory: info.subcategory || null,
      tea_form: info.category === 'tea' ? info.teaForm || null : null,
      ...(info.sourceCountry ? { source_country: info.sourceCountry } : {}),
      ...(info.sourcePlatform ? { source_platform: info.sourcePlatform } : {}),
    },
    errorMsg: '제품 정보를 저장하지 못했어요',
  })
  return toProduct(data.product)
}

// 성분표 이미지·영양성분 저장 — 보낸 것만 바뀜다 (이미지는 목록 전체 교체)
export const updateProductLabels = async (id, { labelPaths, nutrition }) => {
  const body = {}
  if (labelPaths !== undefined) body.label_images = labelPaths
  if (nutrition !== undefined)
    body.nutrition = nutrition && nutrition.trim() ? nutrition.trim() : null
  const data = await request(`/products/${id}`, {
    method: 'PATCH',
    body,
    errorMsg: '성분 자료를 저장하지 못했어요',
  })
  return toProduct(data.product)
}

// 대표이미지 두 장 지정 — 보낸 것만 바꾼다. 값은 BE 경로(/files/...), null 이면 비움
// 화면 주소 → BE 경로 (fileUrl 되돌리기)
const FILES_PREFIX = fileUrl('/files/').slice(0, -'/files/'.length)
export const photoPathOf = (url) =>
  url && FILES_PREFIX && url.startsWith(`${FILES_PREFIX}/files/`)
    ? url.slice(FILES_PREFIX.length)
    : url || ''

// 보고 있던 사진을 대표이미지 / 대표이미지(전환용)으로 지정.
// 대표를 바꾸면 기존 대표는 추가 사진 맨 앞으로 옮긴다 (지우지 않음, 최대 10장).
export const setMainPhoto = async (product, url, which) => {
  const path = photoPathOf(url)
  if (which === 'hover') return updateProductMainPhotos(product.id, { hoverPhotoPath: path })
  const rest = product.photoPaths.filter((p) => p !== path && p !== product.photoPath)
  const photos = [product.photoPath, ...rest].filter(Boolean).slice(0, 10)
  const data = await request(`/products/${product.id}`, {
    method: 'PATCH',
    body: {
      photo_url: path,
      photos,
      ...(product.hoverPhotoPath === path ? { photo_hover_url: null } : {}),
    },
    errorMsg: '대표이미지를 저장하지 못했어요',
  })
  return toProduct(data.product)
}

export const updateProductMainPhotos = async (id, { photoPath, hoverPhotoPath }) => {
  const body = {}
  if (photoPath !== undefined) body.photo_url = photoPath || null
  if (hoverPhotoPath !== undefined) body.photo_hover_url = hoverPhotoPath || null
  const data = await request(`/products/${id}`, {
    method: 'PATCH',
    body,
    errorMsg: '대표이미지를 저장하지 못했어요',
  })
  return toProduct(data.product)
}

// photoFile: File? — 있으면 먼저 올리고 받은 주소로 등록한다
export const createProduct = async ({
  titleCn,
  titleKo,
  photoFile,
  sourceCountry,
  sourcePlatform,
}) => {
  const photoUrl = photoFile ? await uploadPhoto(photoFile) : null
  const data = await request('/products', {
    method: 'POST',
    body: {
      title_cn: titleCn,
      title_ko: titleKo || null,
      photo_url: photoUrl,
      ...(sourceCountry ? { source_country: sourceCountry } : {}),
      ...(sourcePlatform ? { source_platform: sourcePlatform } : {}),
    },
    errorMsg: '제품을 등록하지 못했어요',
  })
  return toProduct(data.product)
}
