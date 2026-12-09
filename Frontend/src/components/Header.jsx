import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import useAuth from '../hooks/useAuth'
import logo from '../assets/images/Logotipo Wild & Rooted con Montañas.png'
import ConfirmDialog from './ConfirmDialog'

const links = [
  { to: '/', label: 'Inicio', end: true },
  { to: '/servicios', label: 'Servicios' },
  { to: '/productos', label: 'Productos' },
  { to: '/carrito', label: 'Carrito' },
  { to: '/nosotros', label: 'Quiénes somos' },
  { to: '/contacto', label: 'Contacto' },
]

const roleLabel = (role) => {
  if (role === 'admin' || role === 'superadmin') return 'Administración'
  if (role === 'editor') return 'Empleado / editor'
  return 'Cliente'
}

const Header = () => {
  // Controla el menú móvil y muestra información distinta según la sesión.
  const [menuOpen, setMenuOpen] = useState(false)
  const { user: authUser, logout } = useAuth()
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)
  const handleLogout = () => setLogoutDialogOpen(true)
  const confirmLogout = () => {
    logout()
    closeMenu()
  }

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 border-b border-brand-forest/10 bg-brand-cream/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex min-h-[68px] w-full max-w-[1280px] items-center justify-between gap-6 px-3 sm:px-4 md:min-h-[76px]">
          <NavLink className="inline-flex min-w-max items-center gap-2 text-brand-forest no-underline" to="/" onClick={closeMenu} aria-label="Wild & Rooted, inicio">
            <img className="h-14 w-14 object-contain" src={logo} alt="" />
            <span className="text-base font-bold">Wild <span aria-hidden="true">&amp;</span> Rooted</span>
          </NavLink>

          <button
            className="grid h-10 w-10 place-items-center rounded-lg border border-brand-forest bg-brand-forest text-xl text-white md:hidden"
            type="button"
            onClick={() => setMenuOpen((isOpen) => !isOpen)}
            aria-controls="public-navigation"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Cerrar navegación' : 'Abrir navegación'}
          >
            <span aria-hidden="true">{menuOpen ? '×' : '☰'}</span>
          </button>

          <nav
            className={menuOpen
              ? 'absolute inset-x-0 top-full flex flex-col gap-1 border-b border-brand-forest/10 bg-brand-cream px-4 pb-4 shadow-lg md:static md:flex-row md:items-center md:border-0 md:bg-transparent md:p-0 md:shadow-none'
              : 'hidden md:flex md:items-center md:gap-1'}
            id="public-navigation"
            aria-label="Navegación principal"
          >
            {links.map(({ to, label, end }) => (
              <NavLink
                key={to}
                className={({ isActive }) => `w-full rounded-lg px-3 py-2.5 text-sm font-semibold text-brand-forest no-underline transition hover:bg-brand-sage md:w-auto ${isActive ? 'bg-brand-sage' : ''}`}
                to={to}
                end={end}
                onClick={closeMenu}
              >
                {label}
              </NavLink>
            ))}
            {authUser ? (
              <div className="ml-1 flex items-center gap-2 border-t border-brand-border pt-3 md:border-l md:border-t-0 md:pl-3 md:pt-0">
                <NavLink
                  className="flex min-w-0 items-center gap-2 rounded-lg px-1 py-1 text-brand-forest no-underline transition hover:bg-brand-sage"
                  to="/perfil"
                  onClick={closeMenu}
                  aria-label={`Ver perfil de ${authUser.firstName}`}
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-forest font-bold text-white" aria-hidden="true">
                    {authUser.firstName.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="grid max-w-36 gap-0.5 text-brand-forest">
                    <strong className="truncate text-sm">Hola, {authUser.firstName}</strong>
                    <small className="text-xs text-gray-600">{roleLabel(authUser.role)}</small>
                  </span>
                </NavLink>
                <button
                  className="ml-auto rounded-lg px-2 py-2 text-sm font-bold text-brand-forest hover:bg-brand-sage md:ml-0"
                  type="button"
                  onClick={handleLogout}
                >
                  Salir
                </button>
              </div>
            ) : (
              <NavLink className="mt-1 inline-flex w-full items-center gap-2 rounded-lg bg-brand-forest px-4 py-2.5 text-sm font-bold text-white no-underline transition hover:bg-brand-forest-dark md:ml-2 md:mt-0 md:w-auto" to="/login" onClick={closeMenu}>
                Iniciar sesión <span aria-hidden="true">→</span>
              </NavLink>
            )}
          </nav>
        </div>
      </header>
      <ConfirmDialog
        open={logoutDialogOpen}
        title="¿Cerrar sesión?"
        message="Se cerrará tu sesión en este dispositivo. Podrás volver a iniciar sesión cuando quieras."
        confirmLabel="Cerrar sesión"
        onConfirm={confirmLogout}
        onCancel={() => setLogoutDialogOpen(false)}
      />
    </>
  )
}

export default Header
