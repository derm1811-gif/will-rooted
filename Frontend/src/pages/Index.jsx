import { Link } from 'react-router-dom'
import Carousel from '../components/Carousel.jsx'
import { natureImages } from '../data/natureImages'
import { servicesImages } from '../data/servicesImages'

const highlights = [
  {
    number: '01',
    title: 'Descubre',
    description: 'Acércate a la diversidad de paisajes y ecosistemas de Colombia.',
  },
  {
    number: '02',
    title: 'Conecta',
    description: 'Regálate tiempo para observar, aprender y disfrutar al aire libre.',
  },
  {
    number: '03',
    title: 'Cuida',
    description: 'Cada visita puede ser una oportunidad para respetar la naturaleza.',
  },
]

const destinations = [
  {
    image: servicesImages[0],
    title: 'La fuerza de la selva',
    description: 'Explora paisajes verdes y descubre por qué cada especie importa.',
    label: 'Selva',
  },
  {
    image: servicesImages[1],
    title: 'Caminos de montaña',
    description: 'Déjate sorprender por las alturas, los senderos y la vida que los habita.',
    label: 'Montaña',
  },
  {
    image: servicesImages[2],
    title: 'Naturaleza junto al mar',
    description: 'Encuentra la calma entre la brisa, las playas y el paisaje costero.',
    label: 'Costa',
  },
]

const Index = () => (
  <main className="overflow-hidden">
    <section className="relative isolate bg-gradient-to-br from-brand-cream via-white to-brand-sage">
      <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-chrome/50 blur-3xl" aria-hidden="true" />
      <div className="mx-auto grid w-full max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1fr_0.95fr] lg:gap-14 lg:py-20">
        <div className="relative z-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-forest/10 bg-white/80 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-brand-moss shadow-sm">
            Wild &amp; Rooted <span className="h-1 w-1 rounded-full bg-brand-moss" aria-hidden="true" /> Mundo natural
          </span>
          <h1 className="mt-5 max-w-2xl text-4xl font-extrabold leading-tight tracking-tight text-brand-forest sm:text-5xl lg:text-6xl">
            Respirar lo natural. <span className="text-brand-moss">Vivirlo de cerca.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-gray-600 sm:text-lg sm:leading-8">
            Descubre bosques, montañas, ríos y costas. Encuentra inspiración
            para explorar la riqueza natural de Colombia con curiosidad y respeto.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-forest px-6 py-3 text-sm font-bold text-white no-underline shadow-lg shadow-brand-forest/15 transition hover:-translate-y-0.5 hover:bg-brand-forest-dark"
              to="/servicios"
            >
              Explorar experiencias <span className="ml-2" aria-hidden="true">→</span>
            </Link>
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-brand-forest/20 bg-white/70 px-6 py-3 text-sm font-bold text-brand-forest no-underline transition hover:bg-white"
              to="/nosotros"
            >
              Conoce nuestra esencia
            </Link>
          </div>
          <p className="mt-6 flex items-center gap-2 text-sm text-gray-500">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-sage text-xs font-bold text-brand-forest" aria-hidden="true">✦</span>
            Inspírate, aprende y conecta con el mundo natural.
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-xl lg:max-w-none">
          <div className="absolute -left-4 -top-4 h-24 w-24 rounded-tl-[2rem] border-l-2 border-t-2 border-brand-moss/50 sm:-left-6 sm:-top-6" aria-hidden="true" />
          <img
            className="relative aspect-[4/3] w-full rounded-[2rem] object-cover shadow-2xl shadow-brand-forest/20"
            src={natureImages[1].image}
            alt="Paisaje de montaña de Colombia"
          />
          <div className="absolute bottom-4 left-4 right-4 rounded-2xl border border-white/40 bg-white/90 p-4 shadow-lg backdrop-blur sm:bottom-6 sm:left-6 sm:right-auto sm:max-w-xs sm:p-5">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-moss">Una invitación a explorar</p>
            <p className="mt-1 text-sm font-bold leading-6 text-brand-forest sm:text-base">
              Hay mucho por descubrir cuando nos acercamos a la naturaleza.
            </p>
          </div>
        </div>
      </div>
    </section>

    <section className="mx-auto grid w-full max-w-7xl gap-3 px-4 py-8 sm:grid-cols-3 sm:px-6 sm:py-10" aria-label="Descubre, conecta y cuida">
      {highlights.map(({ number, title, description }) => (
        <article className="group flex gap-4 rounded-2xl border border-brand-forest/10 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md sm:p-6" key={number}>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-sage text-sm font-extrabold text-brand-forest">{number}</span>
          <div>
            <h2 className="font-bold text-brand-forest">{title}</h2>
            <p className="mt-1 text-sm leading-6 text-gray-600">{description}</p>
          </div>
        </article>
      ))}
    </section>

    <section className="bg-white/65 py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 text-center sm:px-6">
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-brand-moss">Una ventana a lo natural</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-brand-forest sm:text-4xl">
          Paisajes que inspiran
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-base leading-7 text-gray-600">
          Tómate un momento para recorrer algunos de los colores, formas y
          ecosistemas que hacen especial a nuestro planeta.
        </p>
      </div>
      <div className="mt-7 sm:mt-9">
        <Carousel />
      </div>
    </section>

    <section className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="mb-7 flex flex-col gap-4 sm:mb-9 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-brand-moss">Un país lleno de contrastes</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-brand-forest sm:text-4xl">¿Qué paisaje te llama?</h2>
        </div>
        <Link className="inline-flex w-fit items-center gap-2 text-sm font-bold text-brand-forest no-underline hover:underline" to="/servicios">
          Ver todos los servicios <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {destinations.map(({ image, title, description, label }) => (
          <article className="group overflow-hidden rounded-2xl border border-brand-forest/10 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl" key={label}>
            <div className="relative overflow-hidden">
              <img className="aspect-[16/10] w-full object-cover transition duration-500 group-hover:scale-105" src={image} alt={label} loading="lazy" />
              <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-brand-forest shadow-sm">{label}</span>
            </div>
            <div className="p-5 sm:p-6">
              <h3 className="text-xl font-bold text-brand-forest">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-gray-600">{description}</p>
              <Link className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-brand-forest no-underline hover:underline" to="/servicios">
                Descubrir experiencias <span aria-hidden="true">→</span>
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>

    <section className="mx-4 mb-12 overflow-hidden rounded-[2rem] bg-brand-forest text-white shadow-xl shadow-brand-forest/15 sm:mx-6 sm:mb-16">
      <div className="mx-auto grid max-w-7xl gap-6 px-6 py-9 sm:px-10 sm:py-12 lg:grid-cols-[1fr_auto] lg:items-center lg:px-14">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-brand-chrome">Explorar también es cuidar</p>
          <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">La naturaleza nos conecta. Cuidarla es tarea de todos.</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/80 sm:text-base">
            Conoce nuestra misión y algunas formas sencillas de acercarte al
            entorno con respeto por la biodiversidad y los lugares que visitas.
          </p>
        </div>
        <Link
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-brand-forest no-underline transition hover:bg-brand-sage"
          to="/nosotros"
        >
          Nuestra misión <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  </main>
)

export default Index
