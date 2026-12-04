import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import useAuth from '../hooks/useAuth'

const roleLabel = (role) => {
  if (role === 'user' || role === 'client') return 'Cliente'
  if (role === 'editor') return 'Empleado / editor'
  if (role === 'admin') return 'Administrador'
  if (role === 'superadmin') return 'Superadministrador'
  return 'Usuario'
}

const Profile = () => {
  const navigate = useNavigate()
  const { user } = useAuth()

  useEffect(() => {
    if (!user) navigate('/login', { replace: true })
  }, [navigate, user])

  if (!user) return null

  const initials = `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()
  const details = [
    { label: 'Nombre', value: `${user.firstName} ${user.lastName}` },
    { label: 'Correo electrónico', value: user.email },
    { label: 'Tipo de cuenta', value: roleLabel(user.role) },
  ]

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="overflow-hidden rounded-3xl border border-brand-forest/10 bg-white shadow-xl shadow-brand-forest/10">
        <div className="bg-gradient-to-r from-brand-forest to-brand-moss px-6 py-8 text-white sm:px-10 sm:py-10">
          <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
            <div className="grid h-20 w-20 shrink-0 place-items-center rounded-full border-4 border-white/30 bg-white/15 text-2xl font-extrabold" aria-hidden="true">
              {initials}
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-white/75">Mi cuenta</p>
              <h1 className="mt-1 text-3xl font-bold">Hola, {user.firstName}</h1>
              <p className="mt-2 text-sm text-white/85">Tu sesión está iniciada y tu perfil está listo.</p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold sm:ml-auto">
              <span className="h-2 w-2 rounded-full bg-emerald-300" aria-hidden="true" />
              Sesión activa
            </span>
          </div>
        </div>

        <div className="grid gap-8 p-6 sm:p-10 md:grid-cols-[1fr_auto]">
          <div>
            <h2 className="text-xl font-bold text-brand-forest">Datos de tu cuenta</h2>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              {details.map(({ label, value }) => (
                <div key={label} className="min-w-0 rounded-xl border border-brand-forest/10 bg-brand-cream/60 p-4">
                  <dt className="text-xs font-bold uppercase tracking-wide text-gray-500">{label}</dt>
                  <dd className="mt-1 break-words font-semibold text-brand-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <aside className="flex flex-col justify-center gap-3 border-t border-brand-forest/10 pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
            {user.role === 'editor' && (
              <Link className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-forest px-5 py-2.5 text-sm font-bold text-white no-underline transition hover:bg-brand-forest-dark" to="/admin">
                Administrar servicios
              </Link>
            )}
            <Link className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-forest px-5 py-2.5 text-sm font-bold text-white no-underline transition hover:bg-brand-forest-dark" to="/servicios">
              Explorar servicios
            </Link>
            <Link className="inline-flex min-h-11 items-center justify-center rounded-lg border border-brand-forest/20 px-5 py-2.5 text-sm font-bold text-brand-forest no-underline transition hover:bg-brand-sage" to="/">
              Volver al inicio
            </Link>
          </aside>
        </div>
      </div>
    </section>
  )
}

export default Profile
