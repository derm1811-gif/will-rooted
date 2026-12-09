import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../services/api'
import { servicesImages } from '../data/servicesImages'
import { useCart } from '../hooks/useCart'

const formatCop = (amount) => new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
}).format(amount)

const Products = () => {
  const [products, setProducts] = useState([])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Todas')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [addedProduct, setAddedProduct] = useState('')
  const { addItem, count } = useCart()

  useEffect(() => {
    let cancelled = false
    apiRequest('/products')
      .then((result) => {
        if (!cancelled) setProducts(result)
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

  const categories = ['Todas', ...new Set(products.map((product) => product.category))]
  const visibleProducts = products.filter((product) => (
    (category === 'Todas' || product.category === category)
    && `${product.name} ${product.description}`.toLocaleLowerCase('es')
      .includes(query.trim().toLocaleLowerCase('es'))
  ))

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <header className="mb-8 text-center">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.2em] text-brand-moss">Compra consciente</p>
        <h1 className="text-3xl font-bold text-brand-forest sm:text-4xl">Productos</h1>
        <p className="mx-auto mt-3 max-w-2xl text-gray-600">
          Explora los productos disponibles y revisa tu selección antes de pagar.
        </p>
        <Link className="mt-4 inline-flex items-center gap-2 rounded-full border border-brand-forest/20 bg-white px-4 py-2 text-sm font-bold text-brand-forest no-underline hover:bg-brand-sage" to="/carrito">
          Ver carrito <span aria-hidden="true">→</span>
          <span className="rounded-full bg-brand-forest px-2 py-0.5 text-xs text-white">{count}</span>
        </Link>
      </header>

      <div className="mb-6 grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="sr-only" htmlFor="product-search">Buscar productos</label>
        <input
          id="product-search"
          className="min-h-11 rounded-xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-brand-moss focus:ring-4 focus:ring-brand-moss/15"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar productos"
        />
        <label className="sr-only" htmlFor="product-category">Filtrar por categoría</label>
        <select
          id="product-category"
          className="min-h-11 rounded-xl border border-gray-200 bg-white px-4 text-sm text-brand-forest outline-none focus:border-brand-moss"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          {categories.map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>

      {error && <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">{error}</p>}
      {addedProduct && <p className="mb-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">{addedProduct} se agregó al carrito.</p>}
      {loading && <p className="py-12 text-center text-sm text-gray-500">Cargando productos…</p>}
      {!loading && !error && visibleProducts.length === 0 && (
        <section className="rounded-2xl border border-dashed border-brand-forest/20 bg-white px-5 py-12 text-center">
          <h2 className="text-lg font-bold text-brand-forest">{products.length ? 'No encontramos productos' : 'Próximamente'}</h2>
          <p className="mt-2 text-sm text-gray-600">
            {products.length
              ? 'Prueba con otra búsqueda o categoría.'
              : 'El catálogo se publicará cuando el equipo registre los productos disponibles.'}
          </p>
        </section>
      )}
      {!loading && !error && visibleProducts.length > 0 && (
        <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Catálogo de productos">
          {visibleProducts.map((product) => (
            <article key={product.id} className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
              <img
                className="aspect-[4/3] w-full object-cover"
                src={servicesImages[product.imageIndex % servicesImages.length]}
                alt=""
              />
              <div className="flex flex-1 flex-col p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-brand-moss">{product.category}</p>
                <h2 className="mt-1 text-xl font-bold text-brand-forest">{product.name}</h2>
                <p className="mt-2 flex-1 text-sm leading-6 text-gray-600">{product.description}</p>
                <div className="mt-5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-extrabold text-brand-forest">{formatCop(product.priceCop)}</p>
                    <p className={`mt-1 text-xs ${product.stock ? 'text-gray-500' : 'font-bold text-red-700'}`}>
                      {product.stock ? `${product.stock} disponibles` : 'Agotado'}
                    </p>
                  </div>
                  <button
                    className="min-h-10 rounded-lg bg-brand-forest px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-forest-dark disabled:cursor-not-allowed disabled:opacity-50"
                    type="button"
                    aria-label={`Agregar ${product.name} al carrito`}
                    disabled={product.stock < 1}
                    onClick={() => {
                      addItem({
                        itemType: 'product',
                        itemId: product.id,
                        name: product.name,
                        priceCop: product.priceCop,
                      })
                      setAddedProduct(product.name)
                    }}
                  >
                    Agregar
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  )
}

export default Products
