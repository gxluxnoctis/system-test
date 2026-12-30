// 기본 상품은 public/ 안의 경로, 관리자가 추가한 상품은 전체 주소를 쓴다
export function imageUrl(path) {
  return /^https?:/.test(path) ? path : `./${path}`
}
