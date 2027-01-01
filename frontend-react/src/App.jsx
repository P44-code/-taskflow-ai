import { useCallback, useState } from 'react'
import DashboardPage from './pages/DashboardPage.jsx'
import LoginPage from './pages/LoginPage.jsx'

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('token'))
  const [authMessage, setAuthMessage] = useState('')

  const handleLogin = useCallback((newToken) => {
    localStorage.setItem('token', newToken)
    setToken(newToken)
    setAuthMessage('')
  }, [])

  const handleLogout = useCallback((message = '') => {
    localStorage.removeItem('token')
    setToken(null)
    setAuthMessage(message)
  }, [])

  return token ? (
    <DashboardPage
      onLogout={handleLogout}
      onUnauthorized={handleLogout}
    />
  ) : (
    <LoginPage onLogin={handleLogin} message={authMessage} />
  )
}

export default App
