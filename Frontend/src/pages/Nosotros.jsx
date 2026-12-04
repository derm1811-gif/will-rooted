import { Link } from 'react-router-dom'
import logo from '../assets/images/Logotipo Wild & Rooted con Montañas.png'
import { natureImages } from '../data/natureImages'

const Nosotros = () => (
  <main className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-8">
    <div className="grid gap-5 md:grid-cols-[0.9fr_1.1fr] md:items-stretch md:gap-6">
      <header className="relative isolate flex flex-col justify-center overflow-hidden rounded-3xl border border-brand-forest/10 bg-gradient-to-br from-brand-sage via-white to-brand-cream p-6 shadow-sm sm:p-8 lg:p-9">
        <div className="absolute inset-y-0 right-0 w-2/5 overflow-hidden" aria-hidden="true">
          <img className="h-full w-full object-cover opacity-45" src={natureImages[7].image} alt="" />
          <div className="absolute inset-0 bg-gradient-to-r from-brand-cream via-brand-cream/75 to-brand-cream/10" />
        </div>
        <div className="relative z-10">
          <img className="mb-2 h-12 w-20 object-contain object-left" src={logo} alt="Wild & Rooted" />
          <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-extrabold uppercase tracking-[0.18em] text-brand-moss shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-moss" aria-hidden="true" />
            Nuestra esencia
          </p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-brand-forest sm:text-4xl">¿Quiénes somos?</h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-gray-700">
            Somos un proyecto comprometido con la conservación y el conocimiento
            de la naturaleza. Invitamos a explorar el mundo natural con curiosidad,
            respeto y deseo de proteger su biodiversidad.
          </p>
          <Link className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-brand-forest no-underline transition hover:gap-3 hover:underline" to="/servicios">
            Descubre nuestras experiencias <span aria-hidden="true">→</span>
          </Link>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 max-[360px]:grid-cols-1 sm:gap-5" aria-label="Misión y visión">
        <article className="group relative isolate flex flex-col overflow-hidden rounded-3xl border border-brand-forest/10 bg-gradient-to-br from-white via-white to-brand-sage/70 p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl sm:p-6">
          <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-brand-chrome/60 blur-2xl transition duration-300 group-hover:scale-125" aria-hidden="true" />
          <div className="relative flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand-forest text-lg text-white shadow-md shadow-brand-forest/15 sm:h-12 sm:w-12 sm:text-xl" aria-hidden="true">◎</span>
            <span className="text-xs font-extrabold tracking-[0.18em] text-brand-moss/70">01</span>
          </div>
          <div className="relative">
            <p className="mt-4 text-[0.65rem] font-extrabold uppercase tracking-[0.16em] text-brand-moss">Lo que nos mueve</p>
            <h2 className="mt-1 text-lg font-bold text-brand-forest sm:text-2xl">Misión</h2>
            <p className="mt-2 text-sm leading-6 text-gray-600 sm:text-base sm:leading-7">
              Acercar el conocimiento de la naturaleza a todas las personas
              mediante información clara y experiencias que despierten curiosidad,
              respeto y conexión con el mundo natural. Queremos inspirar hábitos
              responsables, promover el cuidado de los ecosistemas y su
              biodiversidad, y motivar a cada persona a contribuir a su
              conservación desde su entorno cotidiano.
            </p>
          </div>
        </article>
        <article className="group relative isolate flex flex-col overflow-hidden rounded-3xl border border-brand-forest/10 bg-gradient-to-br from-white via-white to-brand-cream p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl sm:p-6">
          <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-brand-sage/80 blur-2xl transition duration-300 group-hover:scale-125" aria-hidden="true" />
          <div className="relative flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand-moss text-lg text-white shadow-md shadow-brand-moss/20 sm:h-12 sm:w-12 sm:text-xl" aria-hidden="true">⌁</span>
            <span className="text-xs font-extrabold tracking-[0.18em] text-brand-moss/70">02</span>
          </div>
          <div className="relative">
            <p className="mt-4 text-[0.65rem] font-extrabold uppercase tracking-[0.16em] text-brand-moss">Hacia dónde vamos</p>
            <h2 className="mt-1 text-lg font-bold text-brand-forest sm:text-2xl">Visión</h2>
            <p className="mt-2 text-sm leading-6 text-gray-600 sm:text-base sm:leading-7">
              Ser una comunidad reconocida por inspirar una relación cercana,
              consciente y respetuosa entre las personas y el medio ambiente.
              Aspiramos a que más personas conozcan y valoren la riqueza natural
              de nuestro planeta, se unan a su cuidado y promuevan un futuro en
              el que las comunidades y los ecosistemas puedan prosperar en
              equilibrio.
            </p>
          </div>
        </article>
      </section>
    </div>
  </main>
)

export default Nosotros
