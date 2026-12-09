import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../services/api'
import ConfirmDialog from './ConfirmDialog'

const fieldClass = 'min-h-10 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-brand-ink outline-none focus:border-brand-moss focus:ring-4 focus:ring-brand-moss/15'
const buttonClass = 'inline-flex min-h-9 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-brand-forest hover:bg-brand-sage disabled:opacity-50'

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
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ['Pedidos', report.orders],
                ['Pagados', report.paidOrders],
                ['Ingresos confirmados', formatCop(report.revenueCop)],
                ['Pagos pendientes', report.pendingPayments],
              ].map(([label, value]) => (
                <article className="rounded-xl border border-brand-forest/10 bg-brand-cream/50 p-4" key={label}>
                  <p className="text-xs font-bold uppercase tracking-wide text-gray-500">{label}</p>
                  <p className="mt-2 text-xl font-extrabold text-brand-forest">{value}</p>
                </article>
              ))}
            </div>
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
