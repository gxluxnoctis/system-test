import { useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { errorMessage } from '../lib/errors.js'

// Supabase Auth는 이메일이 필요하므로 아이디를 내부용 주소로 바꿔 보낸다.
// .invalid 는 실제로 존재할 수 없는 도메인이라 남에게 메일이 갈 일이 없다.
const toEmail = (id) => `${id.trim().toLowerCase()}@id.invalid`

const DOLLS = ['leblanc', 'agnieszka', 'yurochka', 'cheon-iseol', 'han-nari']

export default function AuthPage() {
  const [isSignUp, setIsSignUp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  async function submit(event) {
    event.preventDefault()
    const form = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setMessage(null)

    const { data, error } = isSignUp
      ? await supabase.auth.signUp({
          email: toEmail(form.id),
          password: form.password,
          options: { data: { nickname: form.nickname.trim() } },
        })
      : await supabase.auth.signInWithPassword({ email: toEmail(form.id), password: form.password })

    setBusy(false)
    if (error) setMessage({ type: 'error', text: errorMessage(error) })
    else if (!data.session) setMessage({ type: 'error', text: errorMessage({ code: 'email_not_confirmed' }) })
  }

  return (
    <main className="page auth">
      <div className="dolls" aria-hidden="true">
        {DOLLS.map((id) => (
          <img key={id} src={`./items/${id}.png`} alt="" />
        ))}
      </div>
      <h1 className="title">{isSignUp ? '회원가입' : '로그인'}</h1>
      <form onSubmit={submit}>
        {isSignUp && (
          <label className="field">
            <span>닉네임</span>
            <input name="nickname" required maxLength={20} pattern=".*\S.*" placeholder="20자까지" autoComplete="nickname" />
          </label>
        )}
        <label className="field">
          <span>아이디</span>
          <input
            name="id"
            required
            pattern={isSignUp ? '[A-Za-z0-9_]{4,20}' : '[A-Za-z0-9_]+'}
            title={isSignUp ? '영문, 숫자, 밑줄(_)로 4~20자' : '영문, 숫자, 밑줄(_)만 쓸 수 있어요'}
            placeholder={isSignUp ? '영문, 숫자 4~20자' : undefined}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        <label className="field">
          <span>비밀번호</span>
          <input
            name="password"
            type="password"
            required
            minLength={isSignUp ? 8 : undefined}
            placeholder={isSignUp ? '8자 이상' : undefined}
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
          />
        </label>
        {message && <p className={`message ${message.type}`} role="status">{message.text}</p>}
        <button className="main-button" disabled={busy}>
          {busy ? '처리 중…' : isSignUp ? '가입하기' : '로그인'}
        </button>
      </form>
      {/* 실사용 계정은 운영자가 만들어 주므로 가입은 개발 서버에서만 보인다 */}
      {import.meta.env.DEV && (
        <button
          className="text-button"
          onClick={() => {
            setIsSignUp(!isSignUp)
            setMessage(null)
          }}
        >
          {isSignUp ? '로그인으로 돌아가기' : '회원가입'}
        </button>
      )}
    </main>
  )
}
