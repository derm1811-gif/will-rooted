import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import useAuth from '../hooks/useAuth'
import { useCart } from '../hooks/useCart'
import { apiRequest } from '../services/api'

const formatCop = (amount) => new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
}).format(amount)

const Checkout = () => {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { items, subtotal, clearCart } = useCart()
  const [form, setForm] = useState({
    customerName: `${user?.firstName || ''} ${user?.lastName || ''}`.trim(),
    customerEmail: user?.email || '',
    customerPhone: user?.phone || '',
    deliveryAddress: user?.address || '',
    city: '',
    department: '',
  })
  const [orderId, setOrderId] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const needsShipping = items.some((item) => item.itemType === 'product')

  useEffect(() => {
    if (!user) navigate('/login', { replace: true, state: { from: '/checkout' } })
    else if (!items.length) navigate('/carrito', { replace: true })
  }, [items.length, navigate, user])

  if (!user || !items.length) return null

  const updateField = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const startPayment = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      let nextOrderId = orderId
      if (!nextOrderId) {
        const order = await apiRequest('/orders', {
          method: 'POST',
          body: JSON.stringify({
            ...form,
            deliveryAddress: needsShipping ? form.deliveryAddress : null,
            city: needsShipping ? form.city : null,
            department: needsShipping ? form.department : null,
            items: items.map(({ itemType, itemId, quantity }) => ({ itemType, itemId, quantity })),
          }),
        })
        nextOrderId = order.id
        setOrderId(nextOrderId)
      }

      const payment = await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({ orderId: nextOrderId }),
      })
      clearCart()
      if (payment.simulated) {
        navigate(`/pago/resultado?reference=${encodeURIComponent(payment.reference)}&simulated=true`)
      } else {
        window.location.assign(payment.paymentUrl)
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <p className="text-sm font-bold uppercase tracking-[0.2em] text-brand-moss">Compra segura</p>
      <h1 className="mt-2 text-3xl font-bold text-brand-forest">Datos de pago</h1>
      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_320px]">
        <form className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={startPayment}>
          <h2 className="text-lg font-bold text-brand-forest">Información del comprador</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {[
              ['customerName', 'Nombre completo', true],
              ['customerEmail', 'Correo electrónico', true],
              ['customerPhone', 'Teléfono', true],
            ].map(([name, label, required]) => (
              <label className="grid gap-1.5 text-sm font-semibold text-gray-700 sm:col-span-2" key={name}>
                {label}
                <input
                  className="min-h-11 rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-brand-moss focus:ring-4 focus:ring-brand-moss/15"
                  name={name}
                  type={name === 'customerEmail' ? 'email' : 'text'}
                  autoComplete={name === 'customerEmail' ? 'email' : name === 'customerPhone' ? 'tel' : 'name'}
                  required={required}
                  minLength={name === 'customerPhone' ? 7 : 2}
                  maxLength={name === 'customerPhone' ? 30 : 254}
                  value={form[name]}
                  onChange={updateField}
                />
              </label>
            ))}
          </div>

          {needsShipping && (
            <section className="mt-6 border-t border-gray-100 pt-5">
              <h2 className="text-lg font-bold text-brand-forest">Dirección de entrega</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {[
                  ['deliveryAddress', 'Dirección'],
                  ['city', 'Ciudad o municipio'],
                  ['department', 'Departamento'],
                ].map(([name, label]) => (
                  <label className="grid gap-1.5 text-sm font-semibold text-gray-700 sm:col-span-2" key={name}>
                    {label}
                    <input
                      className="min-h-11 rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-brand-moss focus:ring-4 focus:ring-brand-moss/15"
                      name={name}
                      required
                      minLength={2}
                      maxLength={240}
                      autoComplete={name === 'deliveryAddress' ? 'street-address' : 'address-level2'}
                      value={form[name]}
                      onChange={updateField}
                    />
                  </label>
                ))}
              </div>
            </section>
          )}

          {error && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
              <p>{error}</p>
              {orderId && <p className="mt-2">El pedido ya fue creado; puedes volver a intentar iniciar el pago sin duplicarlo.</p>}
            </div>
          )}
          <button className="mt-6 min-h-11 w-full rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white hover:bg-brand-forest-dark disabled:cursor-wait disabled:opacity-60 sm:w-auto" type="submit" disabled={busy}>
            {busy ? 'Preparando pago…' : orderId ? 'Reintentar pago' : 'Crear pedido y pagar'}
          </button>
          <p className="mt-3 text-xs leading-5 text-gray-500">Este entorno usa pagos simulados: no se realizará ningún cobro real.</p>
        </form>

        <aside className="h-fit rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-brand-forest">Resumen del pedido</h2>
          <ul className="mt-4 grid gap-3">
            {items.map((item) => (
              <li className="flex justify-between gap-3 text-sm" key={`${item.itemType}-${item.itemId}`}>
                <span className="text-gray-600">{item.quantity} × {item.name}</span>
                <span className="font-semibold text-brand-forest">{formatCop(item.quantity * item.priceCop)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex justify-between border-t border-gray-100 pt-4 font-bold text-brand-forest">
            <span>Subtotal estimado</span><span>{formatCop(subtotal)}</span>
          </div>
          <p className="mt-2 text-xs leading-5 text-gray-500">El precio final se recalcula con el catálogo vigente al crear el pedido.</p>
          <Link className="mt-4 inline-flex text-sm font-semibold text-brand-forest no-underline hover:underline" to="/carrito">← Volver al carrito</Link>
        </aside>
      </div>
    </main>
  )
}

export default Checkout
