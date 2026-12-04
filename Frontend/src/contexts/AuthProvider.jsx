import { useCallback, useEffect, useMemo, useState } from 'react'
import { clearAuthSession, getAuthSession, getAuthTokenExpiration, saveAuthSession, saveAuthUser } from '../services/auth'
import { AuthContext } from './AuthContext'

const AuthProvider = ({ children }) => {
  // Recupera la sesión guardada al iniciar la aplicación.
  const [session, setSession] = useState(getAuthSession)

  // useCallback evita recrear estas funciones en cada render.
  const login = useCallback((token, user, remember) => {
    saveAuthSession(token, user, remember)
    setSession({ token, user })
  }, [])

  const logout = useCallback(() => {
    clearAuthSession()
    setSession(null)
  }, [])

  useEffect(() => {
    if (!session) return undefined

    const expiresAt = getAuthTokenExpiration(session.token)
    if (!expiresAt) return undefined

    const timeout = window.setTimeout(logout, Math.max(0, expiresAt - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [session, logout])

  useEffect(() => {
    const handleUnauthorized = () => logout()
    window.addEventListener('auth:session-invalid', handleUnauthorized)
    return () => window.removeEventListener('auth:session-invalid', handleUnauthorized)
  }, [logout])

  const updateUser = useCallback((user) => {
    saveAuthUser(user)
    setSession((current) => (current ? { ...current, user } : null))
  }, [])

  const value = useMemo(() => ({
    session,
    user: session?.user ?? null,
    token: session?.token ?? null,
    isAuthenticated: Boolean(session),
    login,
    logout,
    updateUser,
  }), [session, login, logout, updateUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export default AuthProvider
