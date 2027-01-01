import { useCallback, useEffect, useState } from 'react'

const API_BASE_URL = 'http://localhost:5000'
const QUICK_PRODUCTS = ['Backend', 'Frontend', 'Billing', 'Cloud']

class UnauthorizedError extends Error {}

async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers)
  headers.set('Authorization', `Bearer ${localStorage.getItem('token')}`)
  if (options.body) headers.set('Content-Type', 'application/json')

  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers })
  if (response.status === 401) throw new UnauthorizedError('Your session has expired. Please sign in again.')

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(data?.message || `Request failed (${response.status}).`)
  }
  return data
}

async function fetchDashboardData() {
  const [employees, tasks] = await Promise.all([
    apiRequest('/api/employees'),
    apiRequest('/api/tasks'),
  ])
  if (!Array.isArray(employees) || !Array.isArray(tasks)) {
    throw new Error('The server returned an unexpected dashboard response.')
  }
  return { employees, tasks }
}

function DashboardPage({ onLogout, onUnauthorized }) {
  const [employees, setEmployees] = useState([])
  const [tasks, setTasks] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [isSuggesting, setIsSuggesting] = useState(false)
  const [isAssigning, setIsAssigning] = useState(false)
  const [busyTaskId, setBusyTaskId] = useState('')
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [product, setProduct] = useState('')
  const [recommendation, setRecommendation] = useState(null)
  const [copyLabel, setCopyLabel] = useState('Copy')

  const loadDashboard = useCallback(async () => {
    try {
      const data = await fetchDashboardData()
      setEmployees(data.employees)
      setTasks(data.tasks)
      setError('')
    } catch (requestError) {
      if (requestError instanceof UnauthorizedError) {
        onUnauthorized()
        return
      }
      setError(requestError.message || 'Unable to load the team workspace.')
    } finally {
      setIsLoading(false)
    }
  }, [onUnauthorized])

  async function refreshDashboard() {
    setIsLoading(true)
    await loadDashboard()
  }

  useEffect(() => {
    let cancelled = false

    async function fetchInitialData() {
      try {
        const data = await fetchDashboardData()
        if (cancelled) return
        setEmployees(data.employees)
        setTasks(data.tasks)
        setError('')
      } catch (requestError) {
        if (cancelled) return
        if (requestError instanceof UnauthorizedError) {
          onUnauthorized()
        } else {
          setError(requestError.message || 'Unable to load the team workspace.')
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    void fetchInitialData()
    return () => {
      cancelled = true
    }
  }, [onUnauthorized])

  async function handleSuggest(event) {
    event.preventDefault()
    setError('')
    setRecommendation(null)
    setIsSuggesting(true)
    try {
      const result = await apiRequest('/api/tasks/suggest', {
        method: 'POST',
        body: JSON.stringify({ title, product }),
      })
      if (!result?.recommendedEmployee) {
        throw new Error('The AI response did not include a recommended engineer.')
      }
      setRecommendation(result)
    } catch (requestError) {
      if (requestError instanceof UnauthorizedError) {
        onUnauthorized()
      } else {
        setError(requestError.message || 'Unable to get an assignment recommendation.')
      }
    } finally {
      setIsSuggesting(false)
    }
  }

  async function handleAssign() {
    const employee = recommendation?.recommendedEmployee
    const employeeId = employee?.id || employee?._id
    if (!employeeId) {
      setError('The recommended engineer is missing an employee ID.')
      return
    }

    setError('')
    setIsAssigning(true)
    try {
      await apiRequest('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({ title, product, employeeId }),
      })
      setRecommendation(null)
      setTitle('')
      setProduct('')
      await refreshDashboard()
    } catch (requestError) {
      if (requestError instanceof UnauthorizedError) {
        onUnauthorized()
      } else {
        setError(requestError.message || 'Unable to assign this task.')
      }
    } finally {
      setIsAssigning(false)
    }
  }

  async function handleComplete(taskId) {
    setError('')
    setBusyTaskId(taskId)
    try {
      await apiRequest(`/api/tasks/${taskId}/complete`, { method: 'PATCH' })
      await refreshDashboard()
    } catch (requestError) {
      if (requestError instanceof UnauthorizedError) {
        onUnauthorized()
      } else {
        setError(requestError.message || 'Unable to complete this task.')
      }
    } finally {
      setBusyTaskId('')
    }
  }

  async function handleCopyTrace() {
    try {
      await navigator.clipboard.writeText(recommendation.traceId)
      setCopyLabel('Copied')
      window.setTimeout(() => setCopyLabel('Copy'), 1800)
    } catch {
      setError('Could not copy the trace ID. Please copy it manually.')
    }
  }

  async function handleLogoutClick() {
    setIsLoggingOut(true)
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' })
      onLogout()
    } catch (requestError) {
      if (requestError instanceof UnauthorizedError) {
        onUnauthorized()
      } else {
        onLogout(`Logout request failed: ${requestError.message}. You have been signed out locally.`)
      }
    } finally {
      setIsLoggingOut(false)
    }
  }

  const recommendedEmployee = recommendation?.recommendedEmployee
  const sourceLabel = recommendation?.source || (recommendation?.fallbackUsed ? 'rule-based-fallback' : '')

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="topbar-brand" href="#dashboard" aria-label="TaskFlow AI dashboard">
          <span className="brand-mark brand-mark-small" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>TaskFlow <strong>AI</strong></span>
        </a>
        <div className="topbar-actions">
          <span className="workspace-label"><span className="status-dot" /> Workspace live</span>
          <button className="logout-button" type="button" onClick={handleLogoutClick} disabled={isLoggingOut}>
            {isLoggingOut ? 'Signing out…' : 'Log out'}
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M8 4H4.75A1.75 1.75 0 0 0 3 5.75v8.5A1.75 1.75 0 0 0 4.75 16H8m3-3 3-3-3-3m3 3H7" />
            </svg>
          </button>
        </div>
      </header>

      <main id="dashboard" className="dashboard">
        <section className="page-intro">
          <div>
            <p className="eyebrow">TEAM OPERATIONS</p>
            <h1>Good work starts with the right flow.</h1>
            <p>Assign work thoughtfully and keep your team moving.</p>
          </div>
          <div className="intro-date">
            <span className="intro-date-icon" aria-hidden="true">✦</span>
            <span>AI-powered task routing</span>
          </div>
        </section>

        {error && <div className="dashboard-error" role="alert">{error}</div>}

        <div className="dashboard-grid">
          <section className="panel assign-panel">
            <div className="panel-heading">
              <div className="heading-icon heading-icon-blue" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M12 5v14m-7-7h14" /></svg>
              </div>
              <div>
                <h2>Assign New Job</h2>
                <p>Find the best person for the work.</p>
              </div>
            </div>

            <form className="assign-form" onSubmit={handleSuggest}>
              <label htmlFor="task-title">Job title</label>
              <input
                id="task-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Build customer billing portal"
                required
              />

              <div className="label-row">
                <label htmlFor="task-product">Product area</label>
                <span>Choose or enter a product</span>
              </div>
              <input
                id="task-product"
                value={product}
                onChange={(event) => setProduct(event.target.value)}
                placeholder="e.g. Billing"
                required
              />
              <div className="quick-pills" aria-label="Quick product choices">
                {QUICK_PRODUCTS.map((item) => (
                  <button
                    className={`quick-pill${product === item ? ' selected' : ''}`}
                    key={item}
                    type="button"
                    onClick={() => setProduct(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <button className="primary-button suggest-button" type="submit" disabled={isSuggesting}>
                {isSuggesting ? <><span className="spinner" /> Finding your match…</> : (
                  <>
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <path d="m10 2 1.8 5.2L17 9l-5.2 1.8L10 16l-1.8-5.2L3 9l5.2-1.8L10 2Z" />
                      <path d="m16 13 .9 2.1L19 16l-2.1.9L16 19l-.9-2.1L13 16l2.1-.9L16 13Z" />
                    </svg>
                    Ask Java AI
                  </>
                )}
              </button>
            </form>

            {recommendation && recommendedEmployee && (
              <div className="recommendation-card">
                <div className="recommendation-topline">
                  <span className="recommendation-kicker">RECOMMENDED MATCH</span>
                  <span className={`source-badge ${sourceLabel === 'groq-llm' ? 'source-green' : 'source-amber'}`}>
                    <span className="badge-dot" />
                    {sourceLabel === 'groq-llm' ? 'Groq AI' : 'Rule-based fallback'}
                  </span>
                </div>
                <div className="recommended-person">
                  <div className="avatar avatar-large">{recommendedEmployee.name?.charAt(0) || '?'}</div>
                  <div className="recommended-details">
                    <strong>{recommendedEmployee.name || 'Recommended engineer'}</strong>
                    <span>{recommendedEmployee.product || product} team</span>
                  </div>
                  <div className="score-box">
                    <strong>{recommendation.score ?? '—'}</strong>
                    <span>MATCH SCORE</span>
                  </div>
                </div>
                <p className="recommendation-reason">{recommendation.reason || 'Selected based on team workload and product expertise.'}</p>
                <div className="trace-row">
                  <div>
                    <span className="trace-label">TRACE ID</span>
                    <code>{recommendation.traceId || 'Not provided'}</code>
                  </div>
                  <button
                    className="copy-button"
                    type="button"
                    onClick={handleCopyTrace}
                    disabled={!recommendation.traceId}
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <rect x="7" y="7" width="10" height="10" rx="2" />
                      <path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
                    </svg>
                    {copyLabel}
                  </button>
                </div>
                <button className="primary-button confirm-button" type="button" onClick={handleAssign} disabled={isAssigning}>
                  {isAssigning ? <><span className="spinner" /> Assigning…</> : 'Confirm & Assign'}
                  {!isAssigning && <span aria-hidden="true">→</span>}
                </button>
              </div>
            )}
          </section>

          <div className="right-column">
            <section className="panel team-panel">
              <div className="panel-heading panel-heading-spread">
                <div className="heading-icon heading-icon-violet" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3" /><path d="M3.5 19v-1.5a5.5 5.5 0 0 1 11 0V19m1-8a3 3 0 1 0 0-6m2 8a4.5 4.5 0 0 1 3 4.25V19" /></svg>
                </div>
                <div className="heading-copy">
                  <h2>Team &amp; Live Workload</h2>
                  <p>Your people, in real time.</p>
                </div>
                <span className="count-chip">{employees.length} members</span>
              </div>

              {isLoading ? (
                <div className="loading-inline"><span className="spinner spinner-dark" /> Loading team…</div>
              ) : employees.length ? (
                <div className="employee-list">
                  {employees.map((employee, index) => (
                    <article className="employee-row" key={employee._id || employee.name}>
                      <div className={`avatar avatar-tone-${index % 4}`}>{employee.name?.charAt(0) || '?'}</div>
                      <div className="employee-copy">
                        <strong>{employee.name}</strong>
                        <span>{employee.product}</span>
                      </div>
                      <span className="workload-badge">
                        <span className="workload-dot" />
                        {employee.activeTasks} active
                      </span>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="empty-state">No team members to show yet.</p>
              )}
            </section>

            <section className="panel tasks-panel">
              <div className="panel-heading panel-heading-spread">
                <div className="heading-icon heading-icon-orange" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></svg>
                </div>
                <div className="heading-copy">
                  <h2>Assigned Tasks</h2>
                  <p>Keep an eye on work in progress.</p>
                </div>
                <span className="count-chip">{tasks.length} total</span>
              </div>

              {isLoading ? (
                <div className="loading-inline"><span className="spinner spinner-dark" /> Loading tasks…</div>
              ) : tasks.length ? (
                <div className="task-list">
                  {tasks.map((task) => {
                    const isComplete = task.status?.toLowerCase() === 'completed'
                    return (
                      <article className="task-row" key={task._id}>
                        <div className={`task-status-mark${isComplete ? ' is-complete' : ''}`} aria-hidden="true">
                          {isComplete ? '✓' : ''}
                        </div>
                        <div className="task-copy">
                          <strong>{task.title}</strong>
                          <span>{task.product} <span aria-hidden="true">·</span> {task.assignedTo?.name || 'Unassigned'}</span>
                        </div>
                        {isComplete ? (
                          <span className="completed-label">Completed</span>
                        ) : (
                          <button
                            className="complete-button"
                            type="button"
                            onClick={() => handleComplete(task._id)}
                            disabled={busyTaskId === task._id}
                          >
                            {busyTaskId === task._id ? '…' : 'Complete'}
                          </button>
                        )}
                      </article>
                    )
                  })}
                </div>
              ) : (
                <p className="empty-state">No assigned tasks yet. Your next job starts here.</p>
              )}
            </section>
          </div>
        </div>

        <footer className="dashboard-footer">
          <span>TaskFlow AI <span aria-hidden="true">·</span> Better work, together.</span>
          <span><span className="status-dot" /> All systems operational</span>
        </footer>
      </main>
    </div>
  )
}

export default DashboardPage
