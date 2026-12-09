import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import useAuth from '../hooks/useAuth'
import { apiRequest } from '../services/api'

const formatCop = (amount) => new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
}).format(amount)

const orderStatusLabel = (status) => ({
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  in_progress: 'En preparación',
  shipped: 'Enviado',
  completed: 'Completado',
  cancelled: 'Cancelado',
}[status] || status)

const paymentMethodLabel = (method) => ({
  card: 'Tarjeta débito o crédito',
  pse: 'PSE',
  nequi: 'Nequi',
  daviplata: 'DaviPlata',
}[method] || '')

const PaymentResult = () => {
  const [searchParams] = useSearchParams()
  const reference = searchParams.get('reference') || ''
  const simulated = searchParams.get('simulated') === 'true'
  const method = paymentMethodLabel(searchParams.get('method'))
  const { user } = useAuth()
  const [order, setOrder] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(Boolean(user && reference))

  useEffect(() => {
    if (!user || !reference) return undefined
    let cancelled = false
    let attempts = 0
    let timer
    const loadOrder = async () => {
      try {
        const result = await apiRequest(`/orders/by-reference/${encodeURIComponent(reference)}`)
        if (cancelled) return
        setOrder(result)
        setError('')
        setLoading(false)
        if (result.paymentStatus === 'PENDING' && attempts < 12) {
          attempts += 1
          timer = window.setTimeout(loadOrder, 5000)
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message)
          setLoading(false)
        }
      }
    }
    loadOrder()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [reference, user])

  if (!user) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-brand-forest">Inicia sesión para consultar tu pedido</h1>
        <Link className="mt-5 inline-flex rounded-lg bg-brand-forest px-4 py-2 font-bold text-white no-underline" to="/login" state={{ from: `/pago/resultado?reference=${encodeURIComponent(reference)}` }}>Iniciar sesión</Link>
      </main>
    )
  }

  const statusText = order?.paymentStatus === 'APPROVED'
    ? (simulated || order.paymentProvider === 'simulated' ? 'Pago exitoso' : 'Pago confirmado')
    : ['DECLINED', 'ERROR', 'CANCELLED'].includes(order?.paymentStatus)
      ? 'El pago no fue aprobado'
      : 'Pago pendiente de confirmación'

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6 lg:py-20">
      <section className="rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm sm:p-9">
        <span className={`mx-auto grid h-14 w-14 place-items-center rounded-full text-2xl font-bold ${order?.paymentStatus === 'APPROVED' ? 'bg-green-100 text-green-800' : 'bg-brand-sage text-brand-forest'}`} aria-hidden="true">
          {order?.paymentStatus === 'APPROVED' ? '✓' : '…'}
        </span>
        <h1 className="mt-4 text-2xl font-extrabold text-brand-forest">{loading ? 'Consultando pedido…' : statusText}</h1>
        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
        {!reference && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="alert">No encontramos la referencia del pedido en la respuesta del proveedor.</p>}
        {simulated && !order && !loading && <p className="mt-3 text-sm text-amber-900">No se pudo confirmar la simulación. Revisa el estado del pedido.</p>}
        {order && (
          <div className="mt-5 rounded-xl bg-brand-cream/70 p-4 text-left">
            <p className="text-sm text-gray-600">Referencia <strong className="text-brand-forest">{order.reference}</strong></p>
            <p className="mt-2 text-sm text-gray-600">Estado del pedido <strong className="text-brand-forest">{orderStatusLabel(order.status)}</strong></p>
            <p className="mt-2 text-sm text-gray-600">Total <strong className="text-brand-forest">{formatCop(order.totalCop)}</strong></p>
            {simulated && method && <p className="mt-2 text-sm text-gray-600">Método de prueba <strong className="text-brand-forest">{method}</strong></p>}
            {order.paymentProvider === 'simulated' && (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Pago de demostración: no se realizó ningún cobro real.
              </p>
            )}
            {order.paymentStatus === 'APPROVED' && order.status === 'cancelled' && (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                El pago se confirmó después de vencer la reserva. Contacta soporte para resolver el pedido.
              </p>
            )}
          </div>
        )}
        {order?.paymentStatus === 'PENDING' && <p className="mt-4 text-sm text-gray-600">La confirmación puede tardar unos segundos. Esta página consulta el estado automáticamente.</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link className="inline-flex min-h-10 items-center rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white no-underline" to="/perfil">Ir a mis pedidos</Link>
          <Link className="inline-flex min-h-10 items-center rounded-lg border border-brand-forest/20 px-4 py-2 text-sm font-bold text-brand-forest no-underline" to="/servicios">Seguir explorando</Link>
        </div>
      </section>
    </main>
  )
}

export default PaymentResult
