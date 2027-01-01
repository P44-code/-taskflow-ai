import { useState } from 'react'

const API_BASE_URL = 'http://localhost:5000'

function LoginPage({ onLogin, message }) {
  const [email, setEmail] = useState('manager@taskflow.ai')
  const [password, setPassword] = useState('admin123')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(data?.message || 'Unable to sign in. Check your credentials and try again.')
      }
      if (!data?.token) {
        throw new Error('The server did not return an authentication token.')
      }

      onLogin(data.token)
    } catch (requestError) {
      setError(requestError.message || 'Unable to connect to TaskFlow AI.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="brand-mark" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="login-heading">
          <p className="eyebrow">WORK, IN FLOW</p>
          <h1 id="login-title">Welcome back</h1>
          <p>Sign in to manage your team’s work intelligently.</p>
        </div>

        {message && <div className="notice" role="status">{message}</div>}
        {error && <div className="form-error" role="alert">{error}</div>}

        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="email">Work email</label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />

          <button className="primary-button login-submit" type="submit" disabled={isLoading}>
            {isLoading ? <><span className="spinner" /> Signing in…</> : 'Sign in'}
          </button>
        </form>

        <p className="login-footnote">
          Secure team workspace <span aria-hidden="true">·</span> TaskFlow AI
        </p>
      </section>
    </main>
  )
}

export default LoginPage
