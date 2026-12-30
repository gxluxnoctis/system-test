// DB 함수와 Supabase Auth의 오류를 사용자에게 보여줄 문장으로 바꾼다
const MESSAGES = {
  ALREADY_CHECKED_IN: '오늘은 이미 출석했어요.',
  NOT_ADMIN: '관리자만 할 수 있어요.',
  INVALID_ITEM: '이미지, 이름, 가격을 다시 확인해 주세요.',
  NOT_SIGNED_IN: '로그인이 만료됐어요. 다시 로그인해 주세요.',
  NOT_ENOUGH_POINTS: '포인트가 부족해요.',
  NO_DRAW_ITEMS: '지금은 뽑을 수 있는 상품이 없어요.',
  ITEM_NOT_FOUND: '지금은 살 수 없는 상품이에요.',
  INVALID_QUANTITY: '수량은 1개부터 99개까지 고를 수 있어요.',
  PGRST202: '필요한 DB 함수가 없어요. README의 설정 순서를 확인해 주세요.',
  invalid_credentials: '아이디나 비밀번호가 맞지 않아요.',
  // 아이디 가입은 Supabase의 Confirm email 설정을 꺼야 동작한다 (README 참고)
  email_not_confirmed: '지금은 가입할 수 없어요. 관리자가 가입 설정을 확인해야 해요.',
  email_address_invalid: '지금은 가입할 수 없어요. 관리자가 가입 설정을 확인해야 해요.',
  user_already_exists: '이미 쓰고 있는 아이디예요.',
  email_exists: '이미 쓰고 있는 아이디예요.',
  weak_password: '비밀번호는 6자 이상이어야 해요.',
  over_email_send_rate_limit: '지금은 가입할 수 없어요. 관리자가 가입 설정을 확인해야 해요.',
  signup_disabled: '지금은 가입을 받지 않아요.',
  over_request_rate_limit: '시도가 너무 많았어요. 잠시 후 다시 시도해 주세요.',
}

export function errorMessage(error) {
  return (
    MESSAGES[error.code] ??
    MESSAGES[error.message] ??
    '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.'
  )
}
