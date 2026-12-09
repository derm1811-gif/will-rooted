import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../services/api'
import ConfirmDialog from './ConfirmDialog'

const fieldClass = 'min-h-10 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-brand-ink outline-none focus:border-brand-moss focus:ring-4 focus:ring-brand-moss/15'
const buttonClass = 'inline-flex min-h-9 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-brand-forest hover:bg-brand-sage disabled:opacity-50'
const emptyProduct = {
  name: '',
  category: '',
  description: '',
  priceCop: '',
  stock: '',
  imageIndex: '0',
  active: true,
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
  const [section, setSection] = useState('products')
  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [productForm, setProductForm] = useState(emptyProduct)
  const [productFormOpen, setProductFormOpen] = useState(false)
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
      const [nextProducts, nextOrders, nextReport] = await Promise.all([
        apiRequest('/admin/products'),
        apiRequest(`/admin/orders?q=${encodeURIComponent(appliedFilters.orderQuery)}&status=${encodeURIComponent(appliedFilters.orderStatus)}&dateFrom=${appliedFilters.dateFrom}&dateTo=${appliedFilters.dateTo}`),
        apiRequest(`/admin/orders/report?dateFrom=${appliedFilters.dateFrom}&dateTo=${appliedFilters.dateTo}`),
      ])
      setProducts(nextProducts)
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
        const [nextProducts, nextOrders, nextReport] = await Promise.all([
          apiRequest('/admin/products'),
          apiRequest(`/admin/orders?q=${encodeURIComponent(appliedFilters.orderQuery)}&status=${encodeURIComponent(appliedFilters.orderStatus)}&dateFrom=${appliedFilters.dateFrom}&dateTo=${appliedFilters.dateTo}`),
          apiRequest(`/admin/orders/report?dateFrom=${appliedFilters.dateFrom}&dateTo=${appliedFilters.dateTo}`),
        ])
        if (cancelled) return
        setProducts(nextProducts)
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

  const openProduct = (product = null) => {
    setEditingProduct(product)
    setProductFormOpen(true)
    setProductForm(product
      ? {
        name: product.name,
        category: product.category,
        description: product.description,
        priceCop: String(product.priceCop),
        stock: String(product.stock),
        imageIndex: String(product.imageIndex),
        active: product.active,
      }
      : emptyProduct)
    setMessage('')
  }

  const saveProduct = async (event) => {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      const payload = {
        ...productForm,
        priceCop: Number(productForm.priceCop),
        stock: Number(productForm.stock),
        imageIndex: Number(productForm.imageIndex),
      }
      await apiRequest(
        editingProduct ? `/products/${editingProduct.id}` : '/products',
        {
          method: editingProduct ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      )
      setEditingProduct(null)
      setProductForm(emptyProduct)
      setProductFormOpen(false)
      setMessage(editingProduct ? 'Producto actualizado.' : 'Producto creado.')
      setIsError(false)
      await loadData()
    } catch (error) {
      setMessage(error.message)
      setIsError(true)
    } finally {
      setSaving(false)
    }
  }

  const deactivateProduct = async (product) => {
    setConfirmation(null)
    setMessage('')
    try {
      await apiRequest(`/products/${product.id}`, { method: 'DELETE' })
      setMessage(`${product.name} se desactivó del catálogo.`)
      setIsError(false)
      await loadData()
    } catch (error) {
      setMessage(error.message)
      setIsError(true)
    }
  }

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
          <h3 className="mt-1 text-xl font-bold text-brand-forest">Productos y pedidos</h3>
          <p className="mt-1 text-sm text-gray-600">Publica el catálogo y administra las compras confirmadas.</p>
        </div>
        <button className={buttonClass} type="button" onClick={loadData} disabled={loading}>{loading ? 'Actualizando…' : '↻ Actualizar'}</button>
      </div>

      <nav className="mt-5 flex flex-wrap gap-2 border-b border-gray-100 pb-3" aria-label="Gestión de comercio">
        {[
          ['products', 'Productos'],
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

      {section === 'products' && (
        <div className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-gray-600">{products.length} productos registrados</p>
            <button className="inline-flex min-h-10 items-center rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white" type="button" onClick={() => openProduct()}>Agregar producto</button>
          </div>

          {productFormOpen && (
            <form className="mt-4 grid gap-3 rounded-xl border border-brand-forest/10 bg-brand-cream/40 p-4 sm:grid-cols-2" onSubmit={saveProduct}>
              <label className="grid gap-1 text-xs font-bold text-gray-600">Nombre
                <input className={fieldClass} minLength={2} maxLength={120} required value={productForm.name} onChange={(event) => setProductForm((current) => ({ ...current, name: event.target.value }))} />
              </label>
              <label className="grid gap-1 text-xs font-bold text-gray-600">Categoría
                <input className={fieldClass} minLength={2} maxLength={60} required value={productForm.category} onChange={(event) => setProductForm((current) => ({ ...current, category: event.target.value }))} />
              </label>
              <label className="grid gap-1 text-xs font-bold text-gray-600 sm:col-span-2">Descripción
                <textarea className={`${fieldClass} min-h-20`} minLength={10} maxLength={1500} required value={productForm.description} onChange={(event) => setProductForm((current) => ({ ...current, description: event.target.value }))} />
              </label>
              <label className="grid gap-1 text-xs font-bold text-gray-600">Precio COP
                <input className={fieldClass} type="number" min="1" max="1000000000" step="1" required value={productForm.priceCop} onChange={(event) => setProductForm((current) => ({ ...current, priceCop: event.target.value }))} />
              </label>
              <label className="grid gap-1 text-xs font-bold text-gray-600">Existencias
                <input className={fieldClass} type="number" min="0" max="1000000" step="1" required value={productForm.stock} onChange={(event) => setProductForm((current) => ({ ...current, stock: event.target.value }))} />
              </label>
              <label className="grid gap-1 text-xs font-bold text-gray-600">Imagen de catálogo
                <select className={fieldClass} value={productForm.imageIndex} onChange={(event) => setProductForm((current) => ({ ...current, imageIndex: event.target.value }))}>
                  {Array.from({ length: 6 }, (_, index) => <option key={index} value={index}>Imagen {index + 1}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold text-gray-700">
                <input type="checkbox" checked={productForm.active} onChange={(event) => setProductForm((current) => ({ ...current, active: event.target.checked }))} />
                Publicado
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button className="inline-flex min-h-10 items-center rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-50" type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar producto'}</button>
                <button className={buttonClass} type="button" onClick={() => { setEditingProduct(null); setProductForm(emptyProduct); setProductFormOpen(false) }}>Cancelar</button>
              </div>
            </form>
          )}

          {loading && <p className="py-8 text-center text-sm text-gray-500">Cargando catálogo…</p>}
          {!loading && (
            <div className="mt-4 overflow-x-auto rounded-xl border border-gray-100">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-brand-cream/70 text-xs uppercase tracking-wide text-gray-500">
                  <tr><th className="p-3">Producto</th><th className="p-3">Precio</th><th className="p-3">Stock</th><th className="p-3">Estado</th><th className="p-3">Acciones</th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {products.map((product) => (
                    <tr key={product.id}>
                      <td className="p-3"><strong className="text-brand-forest">{product.name}</strong><p className="text-xs text-gray-500">{product.category}</p></td>
                      <td className="p-3 whitespace-nowrap">{formatCop(product.priceCop)}</td>
                      <td className="p-3">{product.stock}</td>
                      <td className="p-3"><span className={`rounded-full px-2 py-1 text-xs font-bold ${product.active ? 'bg-green-50 text-green-800' : 'bg-gray-100 text-gray-600'}`}>{product.active ? 'Publicado' : 'Oculto'}</span></td>
                      <td className="p-3">
                        <div className="flex gap-2">
                          <button className={buttonClass} type="button" onClick={() => openProduct(product)}>Editar</button>
                          {product.active && <button className={`${buttonClass} text-red-700`} type="button" onClick={() => setConfirmation({ product, onConfirm: () => deactivateProduct(product) })}>Desactivar</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {products.length === 0 && <tr><td className="p-6 text-center text-gray-500" colSpan="5">Todavía no hay productos. Registra el inventario real para publicarlo.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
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
                      isOrder: true,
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
        title={confirmation?.title || '¿Desactivar este producto?'}
        message={confirmation?.message || `Se ocultará "${confirmation?.product?.name}" del catálogo. Los pedidos existentes se conservarán.`}
        confirmLabel={confirmation?.isOrder ? 'Continuar' : 'Desactivar'}
        danger
        onConfirm={() => confirmation?.onConfirm()}
        onCancel={() => setConfirmation(null)}
      />
    </section>
  )
}

export default CommerceManagement
