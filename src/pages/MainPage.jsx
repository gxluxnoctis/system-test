import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { errorMessage } from '../lib/errors.js'
import AttendancePage from './AttendancePage.jsx'
import ShopPage from './ShopPage.jsx'
import DrawPage from './DrawPage.jsx'
import InventoryPage from './InventoryPage.jsx'

const TABS = [
  { hash: '#attendance', name: '출석', Page: AttendancePage },
  { hash: '#shop', name: '상점', Page: ShopPage },
  { hash: '#draw', name: '뽑기', Page: DrawPage },
  { hash: '#inventory', name: '인벤토리', Page: InventoryPage },
]

function useHash() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const update = () => setHash(window.location.hash)
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return hash
}

export default function MainPage() {
  const hash = useHash()
  const { Page, hash: current } = TABS.find((tab) => tab.hash === hash) ?? TABS[0]
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState(null)

  const reloadProfile = useCallback(async () => {
    const { data, error } = await supabase.from('profiles').select('*').single()
    setError(error)
    if (data) setProfile(data)
  }, [])

  useEffect(() => {
    reloadProfile()
  }, [reloadProfile])

  return (
    <main className="page">
      <header className="top title">
        <nav aria-label="메뉴">
          {TABS.map(({ hash, name }) => (
            <a key={hash} href={hash} aria-current={hash === current ? 'page' : undefined}>{name}</a>
          ))}
        </nav>
        {profile && <p aria-label={`총 ${profile.total_points}포인트`}>{profile.total_points.toLocaleString()}P</p>}
      </header>
      {error && <p className="notice error" role="alert">{errorMessage(error)}</p>}
      {profile && <Page profile={profile} reloadProfile={reloadProfile} />}
      <footer className="foot">
        <span>{profile?.nickname}</span>
        <button className="text-button" onClick={() => supabase.auth.signOut()}>로그아웃</button>
      </footer>
    </main>
  )
}
