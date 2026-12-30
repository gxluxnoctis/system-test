// 서버와 같은 한국 날짜 'YYYY-MM-DD'
export function koreaDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(date)
}

// 이번 달 1일(또는 그 뒤의 가입일)부터 어제까지, 최근 날짜가 먼저
export function pastDaysOfMonth(today, joinedOn) {
  const month = today.slice(0, 8)
  const days = []
  for (let d = Number(today.slice(8)) - 1; d >= 1; d--) {
    const day = month + String(d).padStart(2, '0')
    if (day < joinedOn) break
    days.push(day)
  }
  return days
}

// '12월 30일 수요일'
export function dayLabel(day) {
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long', day: 'numeric', weekday: 'long', timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`))
}
