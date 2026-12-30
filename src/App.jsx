import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase.js'
import { useHash } from './lib/useHash.js'
import AdminPage from './pages/AdminPage.jsx'
import AuthPage from './pages/AuthPage.jsx'
import MainPage from './pages/MainPage.jsx'

export default function App() {
  const hash = useHash()
  const [session, setSession] = useState(undefined) // undefined = 확인 중

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!supabase) {
    return (
      <main className="page auth">
        <h1 className="title">Supabase 연결이 필요해요</h1>
        <p className="notice">
          <code>.env.example</code>을 <code>.env.local</code>로 복사해 프로젝트 URL과 공개 키를 넣은 뒤
          개발 서버를 다시 시작하세요.
        </p>
      </main>
    )
  }
  if (session === undefined) return <main className="page"><p className="notice">불러오는 중…</p></main>
  if (!session) return <AuthPage />
  // 메뉴에는 없고 주소 끝에 #admin 을 붙여야 들어갈 수 있다
  const Page = hash.startsWith('#admin') ? AdminPage : MainPage
  return <Page key={session.user.id} hash={hash} />
}
