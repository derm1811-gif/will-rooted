import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { API_URL, apiRequest } from '../services/api'
import { servicesImages } from '../data/servicesImages'
import { useCart } from '../hooks/useCart'
import {
  getDiscountedUnitPrice,
  getPlanLabel,
  getPlanTotal,
} from '../utils/servicePlans'
import ConfirmDialog from '../components/ConfirmDialog'

const DISPLAY_LIMIT = 12

const formatCop = (amount) => new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
}).format(amount)

const Servicios = () => {
  const [trips, setTrips] = useState([])
  const [selectedCategory, setSelectedCategory] = useState('Todas')
  const [selectedTrip, setSelectedTrip] = useState(null)
  const [showAllTrips, setShowAllTrips] = useState(false)
  const [selectedPlan, setSelectedPlan] = useState('individual')
  const [homeTicketCount, setHomeTicketCount] = useState(3)
  const [pendingCartItem, setPendingCartItem] = useState(null)
  const detailsTriggerRef = useRef(null)
  const detailsCloseRef = useRef(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cartMessage, setCartMessage] = useState('')
  const { addItem, count } = useCart()

  useEffect(() => {
    let cancelled = false
    apiRequest('/services')
      .then((result) => {
        if (!cancelled) setTrips(result)
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!selectedTrip) return undefined

    detailsCloseRef.current?.focus()
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSelectedTrip(null)
        detailsTriggerRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedTrip])

  const closeTripDetails = () => {
    setSelectedTrip(null)
    window.requestAnimationFrame(() => detailsTriggerRef.current?.focus())
  }

  const categories = ['Todas', ...new Set(trips.map((trip) => trip.category))]
  const visibleTrips = selectedCategory === 'Todas'
    ? trips
    : trips.filter((trip) => trip.category === selectedCategory)
  const displayedTrips = showAllTrips
    ? visibleTrips
    : visibleTrips.slice(0, DISPLAY_LIMIT)

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <header className="mb-8 text-center sm:mb-10">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.2em] text-brand-moss">
          Viajes con sentido
        </p>
        <h1 className="text-3xl font-bold text-brand-forest sm:text-4xl">
          Servicios y experiencias
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-base text-gray-600 sm:text-lg">
          Explora algunos de los paisajes naturales de Colombia y disfruta cada
          destino con respeto por su entorno.
        </p>
        <Link className="mt-4 inline-flex items-center gap-2 rounded-full border border-brand-forest/20 bg-white px-4 py-2 text-sm font-bold text-brand-forest no-underline hover:bg-brand-sage" to="/carrito">
          Ver carrito <span className="rounded-full bg-brand-forest px-2 py-0.5 text-xs text-white">{count}</span>
        </Link>
      </header>

      {error && <p className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm text-red-800" role="alert">{error}</p>}
      {cartMessage && <p className="mb-5 rounded-xl border border-green-200 bg-green-50 p-3 text-center text-sm text-green-800" role="status">{cartMessage}</p>}

      {!loading && !error && (
        <>
          <nav className="mb-7 flex flex-wrap justify-center gap-2" aria-label="Filtrar experiencias por destino">
            {categories.map((category) => (
              <button
                key={category}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest ${
                  selectedCategory === category
                    ? 'border-brand-forest bg-brand-forest text-white'
                    : 'border-brand-forest/20 bg-white text-brand-forest hover:bg-brand-sage'
                }`}
                type="button"
                aria-pressed={selectedCategory === category}
                onClick={() => {
                  setSelectedCategory(category)
                  setSelectedTrip(null)
                  setShowAllTrips(false)
                }}
              >
                {category}
              </button>
            ))}
          </nav>

          <p className="mb-4 text-center text-sm text-gray-500" aria-live="polite">
            {displayedTrips.length === visibleTrips.length
              ? `${visibleTrips.length} ${visibleTrips.length === 1 ? 'experiencia disponible' : 'experiencias disponibles'}`
              : `Mostrando ${displayedTrips.length} de ${visibleTrips.length} experiencias disponibles`}
          </p>

          <section
            id="available-trips"
            className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
            aria-label="Viajes disponibles"
          >
            {displayedTrips.map((trip) => {
              return (
                <article
                  key={trip.id}
                  className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5 transition hover:-translate-y-1 hover:shadow-lg"
                >
                  <div className="relative overflow-hidden">
                    <img
                      src={trip.imageUrl ? `${API_URL}${trip.imageUrl}` : servicesImages[trip.imageIndex] || servicesImages[0]}
                      alt={trip.destination}
                      className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-brand-forest shadow-sm">
                      {trip.category}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-sm font-semibold text-brand-moss">
                      {trip.destination}
                    </p>
                    <h2 className="mt-1 text-xl font-bold text-brand-forest">
                      {trip.title}
                    </h2>
                    <p className="mt-4 font-bold text-brand-forest">
                      {Number.isInteger(trip.priceCop)
                        ? `Desde ${trip.price} por boleto`
                        : 'Precio por cotizar'}
                    </p>

                    <button
                      className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-brand-forest/20 px-4 py-2 text-sm font-semibold text-brand-forest transition hover:bg-brand-sage focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest"
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={`Ver detalles de ${trip.title}`}
                      onClick={(event) => {
                        detailsTriggerRef.current = event.currentTarget
                        setSelectedTrip(trip)
                      }}
                    >
                      Ver detalles
                      <span aria-hidden="true">↓</span>
                    </button>
                  </div>
                </article>
              )
            })}
          </section>

          {visibleTrips.length > DISPLAY_LIMIT && (
            <div className="mt-8 text-center">
              <button
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand-forest px-6 py-3 text-sm font-bold text-white transition hover:bg-brand-forest-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest"
                type="button"
                aria-controls="available-trips"
                onClick={() => setShowAllTrips((showAll) => !showAll)}
              >
                {showAllTrips ? 'Mostrar menos' : 'Mostrar todo'}
              </button>
            </div>
          )}

          {trips.length === 0 && <p className="mt-8 text-center text-sm text-gray-500">Aún no hay servicios disponibles.</p>}
        </>
      )}
      {loading && <p className="py-10 text-center text-sm text-gray-500">Cargando servicios…</p>}
      {selectedTrip && (
        <div
          className="fixed inset-0 z-[1200] grid place-items-start justify-items-center overflow-y-auto bg-brand-forest/55 p-4 pt-[10px] backdrop-blur-[2px]"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeTripDetails()
          }}
        >
          <section
            className="max-h-[calc(100dvh-94px)] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7 md:max-h-[calc(100dvh-102px)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="trip-details-title"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-brand-moss">{selectedTrip.destination}</p>
                <h2 id="trip-details-title" className="mt-1 text-2xl font-bold text-brand-forest">
                  {selectedTrip.title}
                </h2>
              </div>
              <button
                ref={detailsCloseRef}
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-gray-200 text-xl text-gray-600 transition hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest"
                type="button"
                aria-label="Cerrar detalles"
                onClick={closeTripDetails}
              >
                ×
              </button>
            </div>
            <div className="mt-5 rounded-xl bg-brand-cream/70 p-4 sm:p-5">
              <p className="text-sm leading-6 text-gray-600">{selectedTrip.description}</p>
              <p className="mt-3 text-sm font-semibold text-brand-forest">
                Duración: {selectedTrip.duration}
              </p>
              <Link
                to="/contacto"
                className="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-lg bg-brand-forest px-4 py-2 text-sm font-semibold text-white no-underline transition hover:bg-brand-forest-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-dark"
              >
                Consultar experiencia
              </Link>
              {Number.isInteger(selectedTrip.priceCop) ? (
                <>
                  <fieldset className="mt-4 grid gap-2">
                    <legend className="text-sm font-bold text-brand-forest">Elige tu plan</legend>
                    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-brand-forest/15 bg-white p-3 text-sm">
                      <input
                        className="mt-0.5 accent-brand-forest"
                        type="radio"
                        name={`plan-${selectedTrip.id}`}
                        checked={selectedPlan === 'individual'}
                        onChange={() => setSelectedPlan('individual')}
                      />
                      <span>
                        <span className="block font-bold text-brand-forest">Plan individual · 1 boleto</span>
                        <span className="text-gray-600">Sin descuento · {formatCop(getDiscountedUnitPrice(selectedTrip.priceCop, 'individual'))} por boleto</span>
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-brand-forest/15 bg-white p-3 text-sm">
                      <input
                        className="mt-0.5 accent-brand-forest"
                        type="radio"
                        name={`plan-${selectedTrip.id}`}
                        checked={selectedPlan === 'couple'}
                        onChange={() => setSelectedPlan('couple')}
                      />
                      <span>
                        <span className="block font-bold text-brand-forest">Plan pareja · 2 boletos</span>
                        <span className="text-gray-600">10% de descuento · {formatCop(getDiscountedUnitPrice(selectedTrip.priceCop, 'couple'))} por boleto</span>
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-brand-forest/15 bg-white p-3 text-sm">
                      <input
                        className="mt-0.5 accent-brand-forest"
                        type="radio"
                        name={`plan-${selectedTrip.id}`}
                        checked={selectedPlan === 'home'}
                        onChange={() => setSelectedPlan('home')}
                      />
                      <span className="flex-1">
                        <span className="block font-bold text-brand-forest">Plan hogar · 3 a 6 boletos</span>
                        <span className="text-gray-600">30% de descuento · {formatCop(getDiscountedUnitPrice(selectedTrip.priceCop, 'home'))} por boleto</span>
                        {selectedPlan === 'home' && (
                          <select
                            className="mt-2 min-h-9 rounded-md border border-gray-200 px-2 text-sm"
                            aria-label="Cantidad de boletos del plan hogar"
                            value={homeTicketCount}
                            onChange={(event) => setHomeTicketCount(Number(event.target.value))}
                          >
                            {[3, 4, 5, 6].map((ticketCount) => (
                              <option key={ticketCount} value={ticketCount}>{ticketCount} boletos</option>
                            ))}
                          </select>
                        )}
                      </span>
                    </label>
                  </fieldset>
                  <p className="mt-3 text-sm font-bold text-brand-forest">
                    Total del plan: {formatCop(getPlanTotal(
                      selectedTrip.priceCop,
                      selectedPlan,
                      selectedPlan === 'couple' ? 2 : selectedPlan === 'home' ? homeTicketCount : 1,
                    ))}
                  </p>
                  <button
                    className="mt-2 inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-brand-forest/20 bg-white px-4 py-2 text-sm font-semibold text-brand-forest transition hover:bg-brand-sage"
                    type="button"
                    onClick={() => {
                      const quantity = selectedPlan === 'couple' ? 2 : selectedPlan === 'home' ? homeTicketCount : 1
                      setCartMessage('')
                      setPendingCartItem({
                        itemType: 'service',
                        itemId: selectedTrip.id,
                        name: selectedTrip.title,
                        priceCop: selectedTrip.priceCop,
                        planType: selectedPlan,
                        quantity,
                      })
                    }}
                  >
                    Agregar plan al carrito
                  </button>
                </>
              ) : (
                <p className="mt-4 text-sm font-semibold text-gray-600">
                  Este servicio requiere cotización. <Link className="text-brand-forest underline" to="/contacto">Contáctanos</Link>
                </p>
              )}
            </div>
          </section>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingCartItem)}
        title="¿Agregar este servicio al carrito?"
        message={pendingCartItem
          ? `${pendingCartItem.name} · Plan ${getPlanLabel(pendingCartItem.planType)} · ${pendingCartItem.quantity} ${pendingCartItem.quantity === 1 ? 'boleto' : 'boletos'} · Total: ${formatCop(getPlanTotal(pendingCartItem.priceCop, pendingCartItem.planType, pendingCartItem.quantity))}.`
          : ''}
        confirmLabel="Sí, agregar"
        onConfirm={() => {
          if (!pendingCartItem) return
          addItem(pendingCartItem)
          setCartMessage(
            `${pendingCartItem.name} se agregó correctamente al carrito con el plan ${getPlanLabel(pendingCartItem.planType)}.`,
          )
          setSelectedTrip(null)
        }}
        onCancel={() => setPendingCartItem(null)}
      />
    </main>
  )
}

export default Servicios
