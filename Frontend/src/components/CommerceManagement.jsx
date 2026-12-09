import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../services/api'
import ConfirmDialog from './ConfirmDialog'

const fieldClass = 'min-h-10 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-brand-ink outline-none focus:border-brand-moss focus:ring-4 focus:ring-brand-moss/15'
const buttonClass = 'inline-flex min-h-9 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-brand-forest hover:bg-brand-sage disabled:opacity-50'
const planColors = {
  individual: '#214733',
  couple: '#789875',
  home: '#d2a653',
}

const formatCop = (amount) => new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
}).format(amount)

const statusLabel = (status) => ({
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  in_progress: 'En preparación',
  shipped: 'Enviado',
  completed: 'Completado',
  cancelled: 'Cancelado',
}[status] || status)

const CommerceManagement = () => {
  const [section, setSection] = useState('orders')
  const [orders, setOrders] = useState([])
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)
  const [confirmation, setConfirmation] = useState(null)
  const [orderQuery, setOrderQuery] = useState('')
  const [orderStatus, setOrderStatus] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [filterKey, setFilterKey] = useState(0)
  const [appliedFilters, setAppliedFilters] = useState({
    orderQuery: '',
    orderStatus: 'all',
    dateFrom: '',
    dateTo: '',
  })

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [nextOrders, nextReport] = await Promise.all([
        apiRequest(`/admin/orders?q=${encodeURIComponent(appliedFilters.orderQuery)}&status=${encodeURIComponent(appliedFilters.orderStatus)}&dateFrom=${appliedFilters.dateFrom}&dateTo=${appliedFilters.dateTo}`),
        apiRequest(`/admin/orders/report?dateFrom=${appliedFilters.dateFrom}&dateTo=${appliedFilters.dateTo}`),
      ])
      setOrders(nextOrders)
      setReport(nextReport)
    } catch (error) {
      setMessage(error.message)
      setIsError(true)
    } finally {
      setLoading(false)
    }
  }, [appliedFilters])

  useEffect(() => {
    let cancelled = false
    const fetchData = async () => {
      try {
        const [nextOrders, nextReport] = await Promise.all([
          apiRequest(`/admin/orders?q=${encodeURIComponent(appliedFilters.orderQuery)}&status=${encodeURIComponent(appliedFilters.orderStatus)}&dateFrom=${appliedFilters.dateFrom}&dateTo=${appliedFilters.dateTo}`),
          apiRequest(`/admin/orders/report?dateFrom=${appliedFilters.dateFrom}&dateTo=${appliedFilters.dateTo}`),
        ])
        if (cancelled) return
        setOrders(nextOrders)
        setReport(nextReport)
      } catch (error) {
        if (!cancelled) {
          setMessage(error.message)
          setIsError(true)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchData()
    return () => {
      cancelled = true
    }
  }, [appliedFilters, filterKey])

  const updateOrder = async (order, status) => {
    setMessage('')
    try {
      await apiRequest(`/admin/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setMessage(`El pedido ${order.reference} ahora está ${statusLabel(status).toLowerCase()}.`)
      setIsError(false)
      await loadData()
    } catch (error) {
      setMessage(error.message)
      setIsError(true)
    }
  }

  const submitFilters = (event) => {
    event.preventDefault()
    setLoading(true)
    setAppliedFilters({ orderQuery, orderStatus, dateFrom, dateTo })
    setFilterKey((key) => key + 1)
  }

  const topServices = report?.topServices || []
  const maxServiceTickets = Math.max(1, ...topServices.map((service) => service.unitsSold))
  const topPlans = report?.topPlans || []
  const totalPlanPurchases = topPlans.reduce((total, plan) => total + plan.purchases, 0)
  const planSegments = topPlans
    .filter((plan) => plan.purchases > 0)
    .reduce((segments, plan) => {
      const start = segments.length ? segments[segments.length - 1].end : 0
      const end = start + (plan.purchases / totalPlanPurchases) * 100
      return [...segments, { color: planColors[plan.planType] || '#9ca3af', start, end }]
    }, [])
    .map(({ color, start, end }) => `${color} ${start}% ${end}%`)
  const planPieGradient = `conic-gradient(${planSegments.join(', ')})`

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide text-brand-moss">Comercio</p>
          <h3 className="mt-1 text-xl font-bold text-brand-forest">Pedidos y ventas</h3>
          <p className="mt-1 text-sm text-gray-600">Administra los pedidos de experiencias y revisa sus ventas.</p>
        </div>
        <button className={buttonClass} type="button" onClick={loadData} disabled={loading}>{loading ? 'Actualizando…' : '↻ Actualizar'}</button>
      </div>

      <nav className="mt-5 flex flex-wrap gap-2 border-b border-gray-100 pb-3" aria-label="Gestión de comercio">
        {[
          ['orders', 'Pedidos'],
          ['reports', 'Ventas'],
        ].map(([id, label]) => (
          <button
            key={id}
            className={`rounded-lg px-4 py-2 text-sm font-bold ${section === id ? 'bg-brand-forest text-white' : 'text-brand-forest hover:bg-brand-sage'}`}
            type="button"
            aria-pressed={section === id}
            onClick={() => setSection(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {message && (
        <p className={`mt-4 rounded-lg border p-3 text-sm ${isError ? 'border-red-200 bg-red-50 text-red-800' : 'border-green-200 bg-green-50 text-green-800'}`} role={isError ? 'alert' : 'status'}>
          {message}
        </p>
      )}

      {section === 'orders' && (
        <div className="mt-5">
          <form className="grid gap-3 rounded-xl bg-brand-cream/50 p-4 sm:grid-cols-2 lg:grid-cols-5" onSubmit={submitFilters}>
            <label className="grid gap-1 text-xs font-bold text-gray-600 sm:col-span-2 lg:col-span-2">Buscar referencia, cliente o correo
              <input className={fieldClass} value={orderQuery} onChange={(event) => setOrderQuery(event.target.value)} />
            </label>
            <label className="grid gap-1 text-xs font-bold text-gray-600">Estado
              <select className={fieldClass} value={orderStatus} onChange={(event) => setOrderStatus(event.target.value)}>
                <option value="all">Todos</option>
                {['pending', 'confirmed', 'in_progress', 'shipped', 'completed', 'cancelled'].map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-bold text-gray-600">Desde
              <input className={fieldClass} type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
            </label>
            <label className="grid gap-1 text-xs font-bold text-gray-600">Hasta
              <input className={fieldClass} type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
            </label>
            <button className="inline-flex min-h-10 items-center justify-center rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white sm:col-span-2 lg:col-span-5" type="submit">Aplicar filtros</button>
          </form>
          {loading && <p className="py-8 text-center text-sm text-gray-500">Cargando pedidos…</p>}
          {!loading && orders.length === 0 && <p className="py-8 text-center text-sm text-gray-500">No hay pedidos para estos filtros.</p>}
          <div className="mt-4 grid gap-3">
            {orders.map((order) => (
              <article key={order.id} className="rounded-xl border border-gray-200 p-4 sm:p-5">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-brand-forest">{order.reference}</h4>
                    <p className="mt-1 text-sm text-gray-600">{order.customerName} · {order.customerEmail}</p>
                    <p className="mt-1 text-xs text-gray-500">{new Date(order.createdAt).toLocaleString('es-CO')}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-brand-forest">{formatCop(order.totalCop)}</p>
                    <p className="mt-1 text-xs text-gray-600">
                      Pago: {order.paymentStatus}{order.paymentProvider === 'simulated' ? ' (simulado)' : ''} · Pedido: {statusLabel(order.status)}
                    </p>
                  </div>
                </div>
                <ul className="mt-3 grid gap-1 border-t border-gray-100 pt-3 text-sm text-gray-600">
                  {order.items.map((item) => <li key={item.id}>{item.quantity} × {item.name}</li>)}
                </ul>
                {order.deliveryAddress && <p className="mt-3 text-xs text-gray-500">Entrega: {order.deliveryAddress}, {order.city}, {order.department}</p>}
                {order.paymentStatus === 'APPROVED' && order.status !== 'cancelled' && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <label className="text-xs font-bold text-gray-600" htmlFor={`order-status-${order.id}`}>Actualizar estado</label>
                    <select
                      id={`order-status-${order.id}`}
                      className={`${fieldClass} max-w-56`}
                      value={order.status}
                      onChange={(event) => {
                        const nextStatus = event.target.value
                        updateOrder(order, nextStatus)
                      }}
                    >
                      {['confirmed', 'in_progress', 'shipped', 'completed'].map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
                    </select>
                  </div>
                )}
                {order.paymentStatus !== 'APPROVED' && order.status !== 'cancelled' && (
                  <button
                    className={`${buttonClass} mt-4 text-red-700`}
                    type="button"
                    onClick={() => setConfirmation({
                      title: '¿Cancelar este pedido?',
                      message: `Se intentará cancelar ${order.reference}. Los pedidos con una reserva de pago vigente no se pueden cancelar.`,
                      onConfirm: () => updateOrder(order, 'cancelled'),
                    })}
                  >
                    Cancelar pedido
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}

      {section === 'reports' && (
        <div className="mt-5">
          <form className="flex flex-wrap items-end gap-3 rounded-xl bg-brand-cream/50 p-4" onSubmit={submitFilters}>
            <label className="grid gap-1 text-xs font-bold text-gray-600">Desde
              <input className={fieldClass} type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
            </label>
            <label className="grid gap-1 text-xs font-bold text-gray-600">Hasta
              <input className={fieldClass} type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
            </label>
            <button className="inline-flex min-h-10 items-center rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white" type="submit">Actualizar reporte</button>
          </form>
          {report && (
            <>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {[
                  ['Pedidos', report.orders],
                  ['Pagados', report.paidOrders],
                  ['Ingresos confirmados', formatCop(report.revenueCop)],
                  ['Pagos pendientes', report.pendingPayments],
                  ['Boletos vendidos', report.serviceTicketsSold ?? 0],
                ].map(([label, value]) => (
                  <article className="rounded-xl border border-brand-forest/10 bg-brand-cream/50 p-4" key={label}>
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">{label}</p>
                    <p className="mt-2 text-xl font-extrabold text-brand-forest">{value}</p>
                  </article>
                ))}
              </div>

              <div className="mt-4 grid gap-4 xl:grid-cols-2">
              <section className="rounded-xl border border-brand-forest/10 bg-white p-4 sm:p-5" aria-labelledby="top-services-heading">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wide text-brand-moss">Rendimiento</p>
                    <h4 id="top-services-heading" className="mt-1 text-lg font-bold text-brand-forest">Servicios más vendidos</h4>
                  </div>
                  <p className="text-xs text-gray-500">Ordenados por boletos vendidos · máximo 10</p>
                </div>
                {topServices.length ? (
                  <ol className="mt-5 grid gap-4">
                    {topServices.map((service, index) => (
                      <li className="grid gap-1.5" key={service.serviceId}>
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
                          <span className="min-w-0 flex-1 truncate font-semibold text-brand-forest">
                            <span className="mr-2 text-xs font-bold text-brand-moss">{index + 1}.</span>
                            {service.name}
                          </span>
                          <strong className="text-brand-forest">{service.unitsSold} {service.unitsSold === 1 ? 'boleto' : 'boletos'}</strong>
                        </div>
                        <div className="h-3 overflow-hidden rounded-full bg-brand-sage/60" aria-hidden="true">
                          <div
                            className="h-full rounded-full bg-brand-forest transition-[width]"
                            style={{ width: `${Math.max(3, (service.unitsSold / maxServiceTickets) * 100)}%` }}
                          />
                        </div>
                        <p className="text-xs text-gray-500">
                          {service.orders} {service.orders === 1 ? 'pedido' : 'pedidos'} · {formatCop(service.revenueCop)} en ventas
                        </p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-4 rounded-lg bg-brand-cream/60 p-4 text-sm text-gray-600">
                    Aún no hay ventas confirmadas de servicios para este período.
                  </p>
                )}
              </section>
              <section className="rounded-xl border border-brand-forest/10 bg-white p-4 sm:p-5" aria-labelledby="top-plans-heading">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide text-brand-moss">Preferencias de compra</p>
                  <h4 id="top-plans-heading" className="mt-1 text-lg font-bold text-brand-forest">Planes más comprados</h4>
                  <p className="mt-1 text-xs text-gray-500">Distribución por compras de planes · no por boletos</p>
                </div>
                {totalPlanPurchases ? (
                  <div className="mt-5 grid items-center gap-5 sm:grid-cols-[180px_1fr]">
                    <div
                      className="relative mx-auto h-44 w-44 rounded-full"
                      role="img"
                      aria-label={topPlans.map((plan) => `${plan.name}: ${plan.purchases} compras`).join(', ')}
                      style={{ background: planPieGradient }}
                    >
                      <div className="absolute inset-5 grid content-center justify-items-center rounded-full bg-white text-center shadow-inner">
                        <strong className="text-2xl text-brand-forest">{totalPlanPurchases}</strong>
                        <span className="text-xs text-gray-500">planes comprados</span>
                      </div>
                    </div>
                    <ul className="grid gap-3">
                      {topPlans.map((plan) => (
                        <li className="flex items-start justify-between gap-3 text-sm" key={plan.planType}>
                          <span className="flex min-w-0 items-start gap-2">
                            <span
                              className="mt-1.5 h-3 w-3 shrink-0 rounded-sm"
                              style={{ backgroundColor: planColors[plan.planType] || '#9ca3af' }}
                              aria-hidden="true"
                            />
                            <span>
                              <strong className="block text-brand-forest">{plan.name}</strong>
                              <span className="text-xs text-gray-500">
                                {plan.ticketsSold} {plan.ticketsSold === 1 ? 'boleto' : 'boletos'} · {formatCop(plan.revenueCop)}
                              </span>
                            </span>
                          </span>
                          <strong className="shrink-0 text-brand-forest">
                            {plan.purchases} {plan.purchases === 1 ? 'compra' : 'compras'}
                          </strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="mt-4 rounded-lg bg-brand-cream/60 p-4 text-sm text-gray-600">
                    Aún no hay compras confirmadas de planes para este período.
                  </p>
                )}
              </section>
              </div>
            </>
          )}
          <p className="mt-4 text-xs leading-5 text-gray-500">Los pagos simulados se excluyen del total de ingresos; no representan cobros reales.</p>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmation)}
        title={confirmation?.title || '¿Cancelar este pedido?'}
        message={confirmation?.message || 'Se intentará cancelar este pedido. Los pedidos con una reserva de pago vigente no se pueden cancelar.'}
        confirmLabel="Continuar"
        danger
        onConfirm={() => confirmation?.onConfirm()}
        onCancel={() => setConfirmation(null)}
      />
    </section>
  )
}

export default CommerceManagement
