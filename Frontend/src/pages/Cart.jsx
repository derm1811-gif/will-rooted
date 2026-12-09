import { Link } from 'react-router-dom'
import { useCart } from '../hooks/useCart'

const formatCop = (amount) => new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
}).format(amount)

const Cart = () => {
  const { items, subtotal, setQuantity, removeItem } = useCart()

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <p className="text-sm font-bold uppercase tracking-[0.2em] text-brand-moss">Tu selección</p>
      <h1 className="mt-2 text-3xl font-bold text-brand-forest">Carrito</h1>
      {items.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-dashed border-brand-forest/20 bg-white p-8 text-center">
          <p className="text-gray-600">Tu carrito está vacío.</p>
          <Link className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white no-underline" to="/productos">Explorar productos</Link>
        </section>
      ) : (
        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_320px]">
          <section className="grid content-start gap-3" aria-label="Artículos en el carrito">
            {items.map((item) => (
              <article key={`${item.itemType}-${item.itemId}`} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-brand-moss">{item.itemType === 'product' ? 'Producto' : 'Experiencia'}</p>
                  <h2 className="mt-1 font-bold text-brand-forest">{item.name}</h2>
                  <p className="mt-1 text-sm text-gray-600">{formatCop(item.priceCop)} unidad</p>
                </div>
                <div className="flex items-center gap-2">
                  <button className="grid h-9 w-9 place-items-center rounded-lg border border-gray-200 font-bold text-brand-forest" type="button" aria-label={`Disminuir cantidad de ${item.name}`} onClick={() => setQuantity(item.itemType, item.itemId, item.quantity - 1)}>−</button>
                  <span className="min-w-7 text-center font-semibold" aria-label="Cantidad">{item.quantity}</span>
                  <button className="grid h-9 w-9 place-items-center rounded-lg border border-gray-200 font-bold text-brand-forest" type="button" aria-label={`Aumentar cantidad de ${item.name}`} disabled={item.quantity >= 100} onClick={() => setQuantity(item.itemType, item.itemId, item.quantity + 1)}>+</button>
                </div>
                <div className="flex w-full items-center justify-between border-t border-gray-100 pt-3 sm:w-auto sm:border-0 sm:pt-0">
                  <strong className="text-brand-forest">{formatCop(item.priceCop * item.quantity)}</strong>
                  <button className="ml-4 text-sm font-semibold text-red-700 underline" type="button" onClick={() => removeItem(item.itemType, item.itemId)}>Quitar</button>
                </div>
              </article>
            ))}
          </section>
          <aside className="h-fit rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold text-brand-forest">Resumen</h2>
            <div className="mt-4 flex justify-between gap-3 text-sm text-gray-600">
              <span>Subtotal</span><span>{formatCop(subtotal)}</span>
            </div>
            <p className="mt-2 text-xs leading-5 text-gray-500">El total y la disponibilidad se confirmarán en el servidor antes de iniciar el pago.</p>
            <Link className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white no-underline hover:bg-brand-forest-dark" to="/checkout">Continuar al pago</Link>
            <Link className="mt-3 inline-flex w-full justify-center text-sm font-semibold text-brand-forest no-underline hover:underline" to="/productos">Seguir comprando</Link>
          </aside>
        </div>
      )}
    </main>
  )
}

export default Cart
