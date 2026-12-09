import { getAuthToken } from './auth'

// Dirección de la API; puede cambiarse desde el archivo .env.
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim()
const deployedFrontend = typeof window !== 'undefined'
  && window.location.hostname.endsWith('.onrender.com')
  && window.location.hostname !== 'will-rooted-1.onrender.com'
export const API_URL = configuredApiUrl
  || (deployedFrontend ? 'https://will-rooted-1.onrender.com' : 'http://127.0.0.1:8000')

// Envía peticiones JSON e incluye el token si hay una sesión iniciada.
export const apiRequest = async (path, options = {}) => {
  const token = getAuthToken()
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  if (response.status === 401 && token && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('auth:session-invalid'))
  }

  // Convierte la respuesta JSON y muestra un mensaje si ocurre un error.
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail.map((issue) => issue.msg).filter(Boolean).join('. ')
      : data.detail
    const error = new Error(detail || 'No fue posible completar la operación')
    error.status = response.status
    throw error
  }
  return data
}
