const TOKEN_KEY = 'authToken'
const USER_KEY = 'authUser'

export const getAuthTokenExpiration = (token) => {
  try {
    const payloadSegment = token.split('.')[0]
    const base64 = payloadSegment.replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64))
    return Number.isSafeInteger(payload.exp) ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

const isValidUser = (user) =>
  user &&
  typeof user === 'object' &&
  !Array.isArray(user) &&
  (typeof user.id === 'number' || typeof user.id === 'string') &&
  typeof user.firstName === 'string' &&
  typeof user.lastName === 'string' &&
  typeof user.email === 'string' &&
  typeof user.role === 'string'

const getSessionStorage = () => {
  if (localStorage.getItem(TOKEN_KEY)) return localStorage
  if (sessionStorage.getItem(TOKEN_KEY)) return sessionStorage
  return null
}

export const getAuthToken = () => getSessionStorage()?.getItem(TOKEN_KEY) || null

export const getAuthSession = () => {
  const storage = getSessionStorage()
  if (!storage) return null

  try {
    const token = storage.getItem(TOKEN_KEY)
    if (!token || !getAuthTokenExpiration(token) || getAuthTokenExpiration(token) <= Date.now()) {
      clearAuthSession()
      return null
    }
    const user = JSON.parse(storage.getItem(USER_KEY))
    if (!isValidUser(user)) {
      clearAuthSession()
      return null
    }
    return { token, user }
  } catch {
    clearAuthSession()
    return null
  }
}

export const saveAuthSession = (token, user, remember) => {
  clearAuthSession()
  const storage = remember ? localStorage : sessionStorage
  storage.setItem(TOKEN_KEY, token)
  storage.setItem(USER_KEY, JSON.stringify(user))
}

export const saveAuthUser = (user) => {
  const storage = getSessionStorage()
  if (!storage) throw new Error('No hay una sesión activa para actualizar')
  storage.setItem(USER_KEY, JSON.stringify(user))
}

export const clearAuthSession = () => {
  for (const storage of [localStorage, sessionStorage]) {
    storage.removeItem(TOKEN_KEY)
    storage.removeItem(USER_KEY)
  }
}
