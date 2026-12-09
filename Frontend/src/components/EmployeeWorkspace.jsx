import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import useAuth from '../hooks/useAuth'
import { apiRequest } from '../services/api'
import ServiceManagement from './ServiceManagement'
import ConfirmDialog from './ConfirmDialog'
import { SERVICE_PERMISSION_OPTIONS } from '../data/servicePermissions'
import logo from '../assets/images/Logotipo Wild & Rooted con Montañas.png'

const sectionInfo = {
  overview: ['Resumen', 'Tu espacio de trabajo y los permisos asignados.'],
  services: ['Servicios', 'Administra las experiencias disponibles en el sitio.'],
  access: ['Mis permisos', 'Consulta las funciones habilitadas para tu cuenta.'],
}

const EmployeeWorkspace = () => {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [permissions, setPermissions] = useState(null)
  const [error, setError] = useState('')
  const [activeSection, setActiveSection] = useState('overview')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)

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

  const [sectionTitle, sectionDescription] = sectionInfo[activeSection]
  const grantedPermissions = SERVICE_PERMISSION_OPTIONS.filter(({ id }) => permissions?.includes(id))
  const initials = `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()
  const confirmLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }
  const selectSection = (section) => {
    setActiveSection(section)
    setMobileMenuOpen(false)
  }

  return (
    <div className="min-h-screen bg-[#f5f7f3] text-brand-ink md:flex">
      {mobileMenuOpen && (
        <button
          className="fixed inset-0 z-[1070] border-0 bg-brand-forest/40 md:hidden"
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Cerrar navegación de empleado"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-[1080] flex w-[264px] max-w-[85vw] flex-col border-r border-gray-200 bg-white px-4 py-6 shadow-2xl transition-transform md:sticky md:top-0 md:h-screen md:shrink-0 md:self-start md:overflow-y-auto md:translate-x-0 md:shadow-none ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Navegación de empleado"
      >
        <Link className="flex min-h-14 items-center gap-2 px-2 font-bold text-brand-forest no-underline" to="/" aria-label="Wild & Rooted, sitio principal">
          <img className="h-14 w-14 object-contain" src={logo} alt="" />
          <span>Wild <span aria-hidden="true">&amp;</span> Rooted</span>
        </Link>
        <p className="mb-2 mt-8 ml-3 text-[0.68rem] font-extrabold uppercase tracking-[0.12em] text-gray-400">Área de empleado</p>
        <nav className="grid gap-1" aria-label="Secciones">
          {[
            ['overview', 'Resumen', '⌂'],
            ['services', 'Servicios', '✦'],
            ['access', 'Mis permisos', '◇'],
          ].map(([section, label, icon]) => (
            <button
              key={section}
              type="button"
              aria-pressed={activeSection === section}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-bold transition ${activeSection === section ? 'bg-brand-sage text-brand-forest' : 'text-gray-600 hover:bg-gray-50'}`}
              onClick={() => selectSection(section)}
            >
              <span aria-hidden="true">{icon}</span>{label}
            </button>
          ))}
        </nav>
        <div className="mt-auto grid gap-2 border-t border-gray-100 px-1 pt-3">
          <Link to="/" className="rounded-lg px-2 py-2 text-sm text-gray-600 no-underline hover:bg-gray-50 hover:text-brand-forest">← Volver al sitio</Link>
          <div className="flex min-w-0 items-center gap-2 px-1 py-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-sage font-extrabold text-brand-forest" aria-hidden="true">{initials}</span>
            <span className="grid min-w-0 gap-0.5">
              <strong className="truncate text-xs text-brand-ink">{user.firstName} {user.lastName}</strong>
              <small className="truncate text-xs text-gray-500">Empleado / editor</small>
            </span>
          </div>
          <button
            className="rounded-lg px-2 py-2 text-left text-sm font-semibold text-gray-600 hover:bg-gray-50 hover:text-brand-forest"
            type="button"
            onClick={() => setLogoutDialogOpen(true)}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-[68px] items-center justify-between gap-3 border-b border-gray-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6">
          <button
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-gray-200 bg-white text-xl text-brand-forest md:hidden"
            type="button"
            onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
          >
            <span aria-hidden="true">{mobileMenuOpen ? '×' : '☰'}</span>
          </button>
          <div className="min-w-0 flex-1">
            <p className="mb-0.5 text-[0.68rem] font-extrabold uppercase tracking-[0.1em] text-brand-moss">Wild &amp; Rooted</p>
            <h1 className="truncate text-base font-bold text-brand-forest">{sectionTitle}</h1>
          </div>
          <span className="hidden items-center gap-2 text-sm font-semibold text-gray-600 sm:flex">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            Sesión activa
          </span>
        </header>

        <main className="mx-auto w-[calc(100%-2rem)] max-w-[1440px] flex-1 py-6 sm:py-8">
          <div className="mb-6">
            <p className="mb-1 text-[0.7rem] font-extrabold uppercase tracking-[0.1em] text-brand-moss">Espacio de trabajo</p>
            <h2 className="text-2xl font-extrabold tracking-tight text-brand-forest sm:text-3xl">{sectionTitle}</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-gray-600 sm:text-base">{sectionDescription}</p>
          </div>

          {error && <p className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}

          {permissions === null ? (
            !error && <p className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">Cargando tus permisos…</p>
          ) : (
            <>
              {activeSection === 'overview' && (
                <div className="grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
                  <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                    <div className="bg-gradient-to-r from-brand-forest to-brand-moss px-5 py-6 text-white sm:px-7">
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/75">Bienvenido a tu panel</p>
                      <h3 className="mt-2 text-2xl font-extrabold">Hola, {user.firstName}</h3>
                      <p className="mt-1 text-sm text-white/85">Administra las experiencias de acuerdo con los permisos asignados.</p>
                    </div>
                    <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">
                      <div className="rounded-xl border border-brand-forest/10 bg-brand-cream/60 p-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Cuenta</p>
                        <p className="mt-1 font-bold text-brand-forest">Empleado / editor</p>
                        <p className="mt-1 break-all text-sm text-gray-600">{user.email}</p>
                      </div>
                      <div className="rounded-xl border border-brand-forest/10 bg-brand-cream/60 p-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Permisos asignados</p>
                        <p className="mt-1 text-2xl font-extrabold text-brand-forest">{grantedPermissions.length}</p>
                        <p className="mt-1 text-sm text-gray-600">Funciones disponibles en servicios</p>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
                    <p className="text-xs font-extrabold uppercase tracking-wide text-brand-moss">Acceso rápido</p>
                    <h3 className="mt-2 text-lg font-bold text-brand-forest">Gestión de servicios</h3>
                    <p className="mt-2 text-sm leading-6 text-gray-600">Consulta y administra las experiencias que aparecen en la página.</p>
                    <button
                      type="button"
                      className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-forest-dark"
                      onClick={() => selectSection('services')}
                    >
                      Ir a servicios <span className="ml-2" aria-hidden="true">→</span>
                    </button>
                  </section>

                  <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-bold text-brand-forest">Tus permisos</h3>
                        <p className="mt-1 text-sm text-gray-600">Las opciones disponibles son asignadas por administración.</p>
                      </div>
                      <button type="button" className="text-sm font-bold text-brand-forest hover:underline" onClick={() => selectSection('access')}>Ver detalle →</button>
                    </div>
                    {grantedPermissions.length ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {grantedPermissions.map(({ id, label }) => (
                          <span key={id} className="rounded-full bg-brand-sage px-3 py-1.5 text-xs font-bold text-brand-forest">{label}</span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
                        Aún no tienes permisos de servicios. Contacta al administrador para solicitar acceso.
                      </p>
                    )}
                  </section>
                </div>
              )}

              {activeSection === 'services' && (
                <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
                  <ServiceManagement permissions={permissions} />
                </section>
              )}

              {activeSection === 'access' && (
                <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
                  <h3 className="font-bold text-brand-forest">Permisos de tu cuenta</h3>
                  <p className="mt-1 text-sm text-gray-600">El administrador puede actualizar estos permisos en cualquier momento.</p>
                  <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                    {SERVICE_PERMISSION_OPTIONS.map(({ id, label }) => {
                      const allowed = permissions.includes(id)
                      return (
                        <li key={id} className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 p-4">
                          <span className="text-sm font-semibold text-brand-ink">{label}</span>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${allowed ? 'bg-green-50 text-green-800' : 'bg-gray-100 text-gray-500'}`}>
                            {allowed ? 'Habilitado' : 'No habilitado'}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}
            </>
          )}
        </main>
      </div>

      <ConfirmDialog
        open={logoutDialogOpen}
        title="¿Cerrar sesión?"
        message="Se cerrará tu sesión en este dispositivo. Podrás volver a iniciar sesión cuando quieras."
        confirmLabel="Cerrar sesión"
        onConfirm={confirmLogout}
        onCancel={() => setLogoutDialogOpen(false)}
      />
    </div>
  )
}

export default EmployeeWorkspace
