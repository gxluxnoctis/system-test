import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { errorMessage } from '../lib/errors.js'
import { dayLabel, koreaDate, pastDaysOfMonth } from '../lib/date.js'

export default function AttendancePage({ profile, reloadProfile }) {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  const load = useCallback(async () => {
    const today = koreaDate()
    const [attendances, settings] = await Promise.all([
      supabase.from('attendances').select('attended_on').gte('attended_on', `${today.slice(0, 8)}01`),
      supabase.from('settings').select('attendance_reward').single(),
    ])
    const error = attendances.error ?? settings.error
    if (error) {
      setMessage({ type: 'error', text: errorMessage(error) })
      return
    }
    setData({
      today,
      reward: settings.data.attendance_reward,
      attended: new Set(attendances.data.map((row) => row.attended_on)),
    })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function checkIn() {
    setBusy(true)
    const { data: result, error } = await supabase.rpc('check_in')
    setMessage(
      error
        ? { type: 'error', text: errorMessage(error) }
        : { type: 'info', text: `출석 완료! ${result.points}포인트를 받았어요.` },
    )
    await Promise.all([load(), reloadProfile()])
    setBusy(false)
  }

  const notice = message && <p className={`message ${message.type}`} role="status">{message.text}</p>
  if (!data) return <div className="notice">{notice ?? '불러오는 중…'}</div>

  const { attended, today } = data
  const done = attended.has(today)
  const pastDays = pastDaysOfMonth(today, koreaDate(new Date(profile.created_at)))
  const points = [
    ['출석', profile.attendance_points],
    ['추가 활동', profile.bonus_points],
    ['사용', profile.spent_points],
  ]

  return (
    <>
      <section className="today" aria-label="오늘 출석">
        <button className="main-button" onClick={checkIn} disabled={busy || done}>
          {done ? '오늘 출석 완료' : `출석하고 ${data.reward}포인트 받기`}
        </button>
        {notice}
      </section>

      <h2 className="list-title">포인트</h2>
      <ul>
        {points.map(([name, value]) => (
          <li key={name} className="row">
            <span className="grow">{name}</span>
            <span className="value">{value.toLocaleString()}P</span>
          </li>
        ))}
      </ul>

      <h2 className="list-title">이번 달 출석 {attended.size}일</h2>
      <ul>
        {[today, ...pastDays].map((day) => (
          <li key={day} className="row">
            <span className="grow">{dayLabel(day)}</span>
            {attended.has(day)
              ? <span className="stamp">출석</span>
              : <span className="muted">{day === today ? '출석 전' : '결석'}</span>}
          </li>
        ))}
      </ul>
    </>
  )
}
