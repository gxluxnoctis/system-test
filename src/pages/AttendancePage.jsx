import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { errorMessage } from '../lib/errors.js'

const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
})

export default function AttendancePage({ profile, reloadProfile }) {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  const load = useCallback(async () => {
    const [ranking, settings] = await Promise.all([
      supabase.rpc('attendance_ranking'),
      supabase.from('settings').select('attendance_reward').single(),
    ])
    const error = ranking.error ?? settings.error
    if (error) setMessage({ type: 'error', text: errorMessage(error) })
    else setData({ ranking: ranking.data, reward: settings.data.attendance_reward })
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

  const { ranking, reward } = data
  const done = ranking.some((row) => row.is_me)

  return (
    <>
      <section className="today" aria-label="오늘 출석">
        <button className="main-button" onClick={checkIn} disabled={busy || done}>
          {done ? '오늘 출석 완료' : `출석하고 ${reward}포인트 받기`}
        </button>
        {notice}
      </section>

      <p className="row">
        <span className="grow">남은 포인트</span>
        <span className="value">{profile.total_points.toLocaleString()}P</span>
      </p>

      <h2 className="list-title">오늘의 출석 순위</h2>
      {ranking.length === 0 ? (
        <p className="notice">아직 아무도 출석하지 않았어요. 1등을 노려 보세요.</p>
      ) : (
        <ol className="ranking">
          {ranking.map((row) => (
            <li key={row.place} className="row" aria-current={row.is_me || undefined}>
              <span className="place">{row.place}</span>
              <span className="grow">{row.nickname}{row.is_me && <span className="stamp">나</span>}</span>
              <time className="value" dateTime={row.attended_at}>{timeFormat.format(new Date(row.attended_at))}</time>
            </li>
          ))}
        </ol>
      )}
      <p className="notice muted">순위는 매일 오전 9시에 새로 시작해요.</p>
    </>
  )
}
