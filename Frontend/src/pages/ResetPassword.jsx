import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { apiRequest } from '../services/api'
import logo from '../assets/images/Logotipo Wild & Rooted con Montañas.png'
import { isValidPassword, passwordRequirements } from '../validation'

const ResetPassword = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [token] = useState(() => searchParams.get('token') || '')
  const validToken = /^[A-Za-z0-9_-]{32,128}$/.test(token)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const requirements = passwordRequirements(password)

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (!validToken) {
      setError('El enlace no es válido. Solicita uno nuevo.')
      return
    }
    if (!isValidPassword(password)) {
      setError('Completa todos los requisitos de contraseña.')
      return
    }
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setIsSubmitting(true)
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      })
      setSuccess(true)
      navigate('/restablecer', { replace: true })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const fieldClass = 'mt-1 block w-full rounded-lg border border-brand-border bg-white px-3 py-2.5 text-brand-ink outline-none transition focus:border-brand-moss focus:ring-4 focus:ring-brand-moss/20'

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-7xl items-center justify-center px-4 py-10 sm:px-6">
      <section className="w-full max-w-md rounded-2xl border border-brand-border bg-white p-6 shadow-xl shadow-brand-forest/10">
        <Link to="/" className="mx-auto mb-2 block w-36 overflow-hidden rounded-xl" aria-label="Volver al inicio">
          <img className="block h-auto w-full" src={logo} alt="Wild & Rooted" />
        </Link>
        <h1 className="mb-2 text-center text-2xl font-bold text-brand-forest">Crear nueva contraseña</h1>

        {!validToken ? (
          <div className="mt-5 text-center" role="alert">
            <p className="text-sm text-red-700">El enlace no es válido o está incompleto.</p>
            <Link to="/recuperar" className="mt-4 inline-block text-sm font-semibold text-brand-forest hover:underline">
              Solicitar un enlace nuevo
            </Link>
          </div>
        ) : success ? (
          <div className="mt-5 text-center" role="status">
            <p className="text-sm text-green-800">Tu contraseña se actualizó correctamente.</p>
            <Link to="/login" className="mt-4 inline-block rounded-lg bg-brand-forest px-5 py-2.5 text-sm font-bold text-white no-underline hover:bg-brand-forest-dark">
              Iniciar sesión
            </Link>
          </div>
        ) : (
          <form className="mt-5" onSubmit={submit} noValidate>
            <label className="block font-semibold text-brand-ink" htmlFor="reset-password">Nueva contraseña
              <input
                id="reset-password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
                value={password}
                onChange={(event) => { setPassword(event.target.value); setError('') }}
                className={fieldClass}
              />
            </label>
            <ul className="mt-2 space-y-1 text-xs" aria-label="Requisitos de contraseña">
              {requirements.map(({ label, valid }) => (
                <li key={label} className={valid ? 'text-green-700' : 'text-gray-500'}>
                  <span aria-hidden="true">{valid ? '✓' : '○'}</span> {label}
                </li>
              ))}
            </ul>
            <label className="mt-4 block font-semibold text-brand-ink" htmlFor="reset-confirm-password">Confirmar contraseña
              <input
                id="reset-confirm-password"
                type="password"
                autoComplete="new-password"
                maxLength={128}
                required
                value={confirmPassword}
                onChange={(event) => { setConfirmPassword(event.target.value); setError('') }}
                className={fieldClass}
              />
            </label>
            {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
            <button type="submit" disabled={isSubmitting} className="mt-5 w-full rounded-lg bg-brand-forest py-2.5 font-bold text-white transition hover:bg-brand-forest-dark disabled:cursor-wait disabled:opacity-60">
              {isSubmitting ? 'Guardando…' : 'Actualizar contraseña'}
            </button>
          </form>
        )}

        <Link to="/login" className="mt-4 block text-center text-sm text-brand-forest no-underline hover:underline">
          Volver a iniciar sesión
        </Link>
      </section>
    </main>
  )
}

export default ResetPassword
