import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import useAuth from '../hooks/useAuth'
import { apiRequest } from '../services/api'
import ServiceManagement from './ServiceManagement'
import { SERVICE_PERMISSION_OPTIONS } from '../data/servicePermissions'

const EmployeeWorkspace = () => {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [permissions, setPermissions] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user) {
      navigate('/login', { replace: true })
      return undefined
    }
    if (user.role !== 'editor') {
      navigate('/', { replace: true })
      return undefined
    }

    let cancelled = false
    apiRequest('/users/me/service-permissions')
      .then((result) => {
        if (!cancelled) setPermissions(result)
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(loadError.message)
          if (loadError.status === 401) {
            logout()
            navigate('/login', { replace: true })
          }
        }
      })
    return () => {
      cancelled = true
    }
  }, [logout, navigate, user])

  if (!user || user.role !== 'editor') return null

  return (
    <main className="min-h-screen bg-[#f5f7f3] px-4 py-6 text-brand-ink sm:px-6 sm:py-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wide text-brand-moss">Área de empleado</p>
            <h1 className="mt-1 text-2xl font-extrabold text-brand-forest">Gestión de servicios</h1>
            <p className="mt-1 text-sm text-gray-600">Hola, {user.firstName}. Administra los servicios permitidos en tu cuenta.</p>
          </div>
          <button type="button" className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-50" onClick={() => navigate('/')}>Volver al sitio</button>
        </header>
        {error && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
        {permissions === null ? (
          !error && <p className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">Cargando tus permisos…</p>
        ) : permissions.length === 0 ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900" role="status">
            Tu cuenta no tiene permisos de servicios. Contacta al administrador para solicitar acceso.
          </p>
        ) : (
          <div className="grid gap-3">
            <div className="flex flex-wrap gap-2" aria-label="Permisos disponibles">
              {SERVICE_PERMISSION_OPTIONS.filter(({ id }) => permissions.includes(id)).map(({ id, label }) => (
                <span key={id} className="rounded-full bg-brand-sage px-3 py-1 text-xs font-bold text-brand-forest">{label}</span>
              ))}
            </div>
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <ServiceManagement permissions={permissions} />
            </section>
          </div>
        )}
      </div>
    </main>
  )
}

export default EmployeeWorkspace
