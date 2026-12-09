import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import useAuth from '../hooks/useAuth'
import ConfirmDialog from '../components/ConfirmDialog'
import { apiRequest } from '../services/api'
import logo from '../assets/images/Logotipo Wild & Rooted con Montañas.png'

const orderStatusLabel = (status) => ({
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  in_progress: 'En preparación',
  shipped: 'Enviado',
  completed: 'Completado',
  cancelled: 'Cancelado',
}[status] || status)

const paymentStatusLabel = (status) => ({
  PENDING: 'Pago pendiente',
  APPROVED: 'Pagado',
  DECLINED: 'Pago rechazado',
  ERROR: 'Error en el pago',
  CANCELLED: 'Pago cancelado',
}[status] || status)

const formatCop = (amount) => new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
}).format(amount)

const roleLabel = (role) => {
  if (role === 'user' || role === 'client') return 'Cliente'
  if (role === 'editor') return 'Empleado / editor'
  if (role === 'admin') return 'Administrador'
  if (role === 'superadmin') return 'Superadministrador'
  return 'Usuario'
}

const Profile = () => {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [activeSection, setActiveSection] = useState('overview')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const [orders, setOrders] = useState([])
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [ordersError, setOrdersError] = useState('')
  const [paymentError, setPaymentError] = useState('')
  const [payingOrderId, setPayingOrderId] = useState(null)

  useEffect(() => {
    if (!user) navigate('/login', { replace: true })
  }, [navigate, user])

  useEffect(() => {
    if (!user || !['user', 'client'].includes(user.role)) return undefined
    let cancelled = false
    apiRequest('/orders')
      .then((result) => {
        if (!cancelled) setOrders(result)
      })
      .catch((error) => {
        if (!cancelled) setOrdersError(error.message)
      })
      .finally(() => {
        if (!cancelled) setOrdersLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [user])

  if (!user) return null

  const isClient = user.role === 'user' || user.role === 'client'
  const initials = `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()
  const details = [
    { label: 'Nombre', value: `${user.firstName} ${user.lastName}` },
    { label: 'Correo electrónico', value: user.email },
    { label: 'Tipo de cuenta', value: roleLabel(user.role) },
  ]
  const sectionInfo = {
    overview: ['Resumen', 'Consulta rápidamente tu cuenta y las opciones disponibles.'],
    account: ['Mi cuenta', 'Revisa la información asociada a tu perfil.'],
    ...(isClient ? { purchases: ['Mis compras', 'Consulta tus pedidos y su estado.'] } : {}),
  }
  const [sectionTitle, sectionDescription] = sectionInfo[activeSection]
  const selectSection = (section) => {
    setActiveSection(section)
    setMobileMenuOpen(false)
  }
  const confirmLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }
  const continuePayment = async (order) => {
    setPayingOrderId(order.id)
    setPaymentError('')
    try {
      const payment = await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({ orderId: order.id }),
      })
      if (payment.simulated) {
        navigate(`/pago/resultado?reference=${encodeURIComponent(payment.reference)}&simulated=true`)
      } else {
        window.location.assign(payment.paymentUrl)
      }
    } catch (error) {
      setPaymentError(error.message)
    } finally {
      setPayingOrderId(null)
    }
  }
  const orderPaymentAction = (order) => {
    if (order.paymentStatus !== 'PENDING') return null
    if (order.paymentUrl) {
      return <a className="text-sm font-bold text-brand-forest underline" href={order.paymentUrl} target="_blank" rel="noreferrer">Completar pago</a>
    }
    return (
      <button
        className="text-sm font-bold text-brand-forest underline disabled:opacity-50"
        type="button"
        disabled={payingOrderId === order.id}
        onClick={() => continuePayment(order)}
      >
        {payingOrderId === order.id ? 'Preparando pago…' : 'Iniciar pago'}
      </button>
    )
  }

  return (
    <div className="min-h-screen bg-[#f5f7f3] text-brand-ink md:flex">
      {mobileMenuOpen && (
        <button
          className="fixed inset-0 z-[1070] border-0 bg-brand-forest/40 md:hidden"
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Cerrar navegación del perfil"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-[1080] flex w-[264px] max-w-[85vw] flex-col border-r border-gray-200 bg-white px-4 py-6 shadow-2xl transition-transform md:sticky md:top-0 md:h-screen md:shrink-0 md:self-start md:overflow-y-auto md:translate-x-0 md:shadow-none ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Navegación de cuenta"
      >
        <Link className="flex min-h-14 items-center gap-2 px-2 font-bold text-brand-forest no-underline" to="/" aria-label="Wild & Rooted, sitio principal">
          <img className="h-14 w-14 object-contain" src={logo} alt="" />
          <span>Wild <span aria-hidden="true">&amp;</span> Rooted</span>
        </Link>
        <p className="mb-2 mt-8 ml-3 text-[0.68rem] font-extrabold uppercase tracking-[0.12em] text-gray-400">
          {isClient ? 'Mi espacio' : 'Mi cuenta'}
        </p>
        <nav className="grid gap-1" aria-label="Secciones de cuenta">
          {[
            ['overview', 'Resumen', '⌂'],
            ...(isClient ? [['purchases', 'Mis compras', '▤']] : []),
            ['account', 'Mi cuenta', '♙'],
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
          <Link to="/servicios" className="rounded-lg px-2 py-2 text-sm text-gray-600 no-underline hover:bg-gray-50 hover:text-brand-forest">Explorar servicios</Link>
          <div className="flex min-w-0 items-center gap-2 px-1 py-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-sage font-extrabold text-brand-forest" aria-hidden="true">{initials}</span>
            <span className="grid min-w-0 gap-0.5">
              <strong className="truncate text-xs text-brand-ink">{user.firstName} {user.lastName}</strong>
              <small className="truncate text-xs text-gray-500">{roleLabel(user.role)}</small>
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
            <p className="mb-1 text-[0.7rem] font-extrabold uppercase tracking-[0.1em] text-brand-moss">{isClient ? 'Panel de cliente' : 'Espacio personal'}</p>
            <h2 className="text-2xl font-extrabold tracking-tight text-brand-forest sm:text-3xl">{sectionTitle}</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-gray-600 sm:text-base">{sectionDescription}</p>
          </div>

          {activeSection === 'overview' && (
            <div className="grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
              <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                <div className="bg-gradient-to-r from-brand-forest to-brand-moss px-5 py-6 text-white sm:px-7">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/75">{isClient ? 'Tu espacio personal' : 'Tu cuenta'}</p>
                  <h3 className="mt-2 text-2xl font-extrabold">Hola, {user.firstName}</h3>
                  <p className="mt-1 text-sm text-white/85">Encuentra tus datos y accesos en un solo lugar.</p>
                </div>
                <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">
                  <div className="rounded-xl border border-brand-forest/10 bg-brand-cream/60 p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Cuenta</p>
                    <p className="mt-1 font-bold text-brand-forest">{roleLabel(user.role)}</p>
                    <p className="mt-1 break-all text-sm text-gray-600">{user.email}</p>
                  </div>
                  <div className="rounded-xl border border-brand-forest/10 bg-brand-cream/60 p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">{isClient ? 'Compras' : 'Acceso'}</p>
                    <p className="mt-1 font-bold text-brand-forest">{isClient ? 'Historial personal' : 'Sesión activa'}</p>
                    <p className="mt-1 text-sm text-gray-600">{isClient ? `${orders.length} ${orders.length === 1 ? 'pedido' : 'pedidos'}` : 'Tu cuenta tiene acceso al espacio personal.'}</p>
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
                <p className="text-xs font-extrabold uppercase tracking-wide text-brand-moss">Acceso rápido</p>
                <h3 className="mt-2 text-lg font-bold text-brand-forest">Explora Colombia</h3>
                <p className="mt-2 text-sm leading-6 text-gray-600">Conoce nuestras experiencias de naturaleza y encuentra tu próximo destino.</p>
                <Link
                  className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white no-underline transition hover:bg-brand-forest-dark"
                  to="/servicios"
                >
                  Ver servicios <span className="ml-2" aria-hidden="true">→</span>
                </Link>
              </section>

              {isClient && (
                <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-wide text-brand-moss">Tus pedidos</p>
                      <h3 className="mt-1 font-bold text-brand-forest">Historial de compras</h3>
                      <p className="mt-1 text-sm text-gray-600">Consulta el estado de tus compras y pagos.</p>
                    </div>
                    <Link className="rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white no-underline" to="/productos">Explorar productos</Link>
                  </div>
                  {ordersError && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{ordersError}</p>}
                  {paymentError && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{paymentError}</p>}
                  {ordersLoading && <p className="mt-4 text-sm text-gray-500">Cargando tus pedidos…</p>}
                  {!ordersLoading && orders.length === 0 && <p className="mt-4 text-sm text-gray-600">Aún no tienes compras registradas.</p>}
                  {orders.length > 0 && (
                    <ul className="mt-4 grid gap-3">
                      {orders.slice(0, 3).map((order) => (
                        <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-forest/10 bg-brand-cream/50 p-4">
                          <div>
                            <p className="font-bold text-brand-forest">{order.reference}</p>
                            <p className="mt-1 text-xs text-gray-500">{new Date(order.createdAt).toLocaleDateString('es-CO')}</p>
                          </div>
                          <div className="text-sm">
                            <p className="font-semibold text-brand-forest">{formatCop(order.totalCop)}</p>
                            <p className="text-xs text-gray-600">{paymentStatusLabel(order.paymentStatus)} · {orderStatusLabel(order.status)}</p>
                          </div>
                          {orderPaymentAction(order)}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>
          )}

          {activeSection === 'account' && (
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wide text-brand-moss">Información de perfil</p>
                <h3 className="mt-1 text-lg font-bold text-brand-forest">Datos de tu cuenta</h3>
              </div>
              <dl className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {details.map(({ label, value }) => (
                  <div key={label} className="min-w-0 rounded-xl border border-brand-forest/10 bg-brand-cream/60 p-4">
                    <dt className="text-xs font-bold uppercase tracking-wide text-gray-500">{label}</dt>
                    <dd className="mt-1 break-words font-semibold text-brand-ink">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex flex-wrap gap-2">
                {(user.role === 'editor' || user.role === 'admin' || user.role === 'superadmin') && (
                  <Link className="inline-flex min-h-10 items-center justify-center rounded-lg border border-brand-forest/20 px-4 py-2 text-sm font-bold text-brand-forest no-underline transition hover:bg-brand-sage" to="/admin">
                    Abrir panel de gestión
                  </Link>
                )}
                <Link className="inline-flex min-h-10 items-center justify-center rounded-lg border border-brand-forest/20 px-4 py-2 text-sm font-bold text-brand-forest no-underline transition hover:bg-brand-sage" to="/contacto">
                  Contactar soporte
                </Link>
              </div>
            </section>
          )}

          {activeSection === 'purchases' && isClient && (
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide text-brand-moss">Tus pedidos</p>
                  <h3 className="mt-1 text-lg font-bold text-brand-forest">Historial de compras</h3>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-600">
                    Consulta tus productos, experiencias y estado de pago.
                  </p>
                </div>
                <Link className="inline-flex min-h-10 items-center rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white no-underline" to="/productos">Ver productos</Link>
              </div>
              {ordersError && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{ordersError}</p>}
              {paymentError && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{paymentError}</p>}
              {ordersLoading && <p className="mt-5 text-sm text-gray-500">Cargando tus pedidos…</p>}
              {!ordersLoading && orders.length === 0 && (
                <div className="mt-5 rounded-xl border border-dashed border-brand-forest/20 bg-brand-cream/60 p-5 text-sm text-gray-600">
                  Aún no tienes compras. Explora el catálogo o agrega una experiencia desde la página de servicios.
                </div>
              )}
              {orders.length > 0 && (
                <div className="mt-5 grid gap-4">
                  {orders.map((order) => (
                    <article key={order.id} className="rounded-xl border border-gray-200 p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h4 className="font-bold text-brand-forest">{order.reference}</h4>
                          <p className="mt-1 text-xs text-gray-500">{new Date(order.createdAt).toLocaleString('es-CO')}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-brand-forest">{formatCop(order.totalCop)}</p>
                          <p className="mt-1 text-xs text-gray-600">{paymentStatusLabel(order.paymentStatus)} · {orderStatusLabel(order.status)}</p>
                        </div>
                      </div>
                      <ul className="mt-4 grid gap-2 border-t border-gray-100 pt-3 text-sm text-gray-600">
                        {order.items.map((item) => <li key={item.id}>{item.quantity} × {item.name}</li>)}
                      </ul>
                      <div className="mt-4">{orderPaymentAction(order)}</div>
                    </article>
                  ))}
                </div>
              )}
            </section>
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

export default Profile
