import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import RegisterModal from '../components/RegisterModal'
import { apiRequest } from '../services/api'
import useAuth from '../hooks/useAuth'
import logo from '../assets/images/Logotipo Wild & Rooted con Montañas.png'
import { isValidEmail } from '../validation'

const Login = () => {
  // Datos del formulario, validación y mensajes de acceso.
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [registerOpen, setRegisterOpen] = useState(false)

  // Comprueba los datos básicos mientras el usuario escribe.
  const validate = (nextEmail = email, nextPassword = password) => {
    const nextErrors = {}
    if (!nextEmail.trim()) nextErrors.email = 'Ingresa tu correo'
    else if (!isValidEmail(nextEmail)) nextErrors.email = 'Ingresa un correo válido de hasta 254 caracteres'
    if (!nextPassword) nextErrors.password = 'Ingresa tu contraseña'
    else if (nextPassword.length > 128) nextErrors.password = 'La contraseña no puede superar 128 caracteres'
    setErrors(nextErrors)
    return nextErrors
  }

  const submit = async (event) => {
    event.preventDefault()
    const nextErrors = validate()
    if (Object.keys(nextErrors).length) return

    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password, remember }),
      })
      login(data.access_token, data.user, remember)
      setMessage('Inicio de sesión correcto.')
      navigate(
        location.state?.from || (['admin', 'superadmin'].includes(data.user.role) ? '/admin' : '/perfil'),
        { replace: true },
      )
    } catch (error) {
      setMessage(error.message)
    }
  }

  const fieldClass = 'mt-1 block w-full rounded-lg border border-brand-border bg-white px-3 py-2.5 text-brand-ink outline-none transition focus:border-brand-moss focus:ring-4 focus:ring-brand-moss/20'

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-brand-cream via-white to-brand-sage px-4 py-8">
      <div className="pointer-events-none absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-brand-sage/70 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-brand-chrome/50 blur-3xl" aria-hidden="true" />
      <div className="relative z-10 w-full max-w-md">
        <form onSubmit={submit} noValidate className="rounded-3xl border border-brand-forest/15 bg-white/95 p-5 shadow-[0_20px_56px_rgba(20,40,29,0.16)] backdrop-blur sm:p-7">
          <Link to="/" className="mx-auto mb-2 block w-36 overflow-hidden rounded-xl" aria-label="Ir al inicio">
            <img className="block h-auto w-full" src={logo} alt="Wild & Rooted" />
          </Link>
          <h1 className="mb-5 text-center text-3xl font-bold text-brand-forest">Iniciar sesión</h1>
          <label className="block font-semibold text-brand-ink" htmlFor="login-email">Correo electrónico
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              value={email}
              onChange={(event) => { setEmail(event.target.value); validate(event.target.value, password) }}
              className={fieldClass}
            />
            {errors.email && <span id="login-email-error" className="mt-1 block text-sm font-normal text-red-700" role="alert">{errors.email}</span>}
          </label>
          <label className="mt-4 block font-semibold text-brand-ink" htmlFor="login-password">Contraseña
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              maxLength={128}
              required
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              value={password}
              onChange={(event) => { setPassword(event.target.value); validate(email, event.target.value) }}
              className={fieldClass}
            />
            {errors.password && <span id="login-password-error" className="mt-1 block text-sm font-normal text-red-700" role="alert">{errors.password}</span>}
          </label>
          <label className="mt-4 flex items-center gap-2 text-sm text-brand-ink" htmlFor="login-remember">
            <input id="login-remember" type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
            Recordarme
          </label>
          <p className="mt-1 text-xs text-gray-500">Sin marcar, vence en 30 minutos; con “Recordarme”, en 24 horas.</p>
          <button type="submit" className="mt-5 flex w-full items-center justify-center rounded-lg border border-brand-forest bg-brand-forest px-4 py-2.5 font-bold text-white transition hover:border-brand-forest-dark hover:bg-brand-forest-dark">
            Iniciar sesión
          </button>
          {message && <p className="mt-3 text-sm text-red-700" role="alert">{message}</p>}
          <div className="mt-4 flex justify-between gap-4 text-sm max-[480px]:flex-col">
            <Link to="/recuperar" className="text-brand-forest no-underline hover:underline">¿Olvidaste tu contraseña?</Link>
            <button type="button" onClick={() => setRegisterOpen(true)} className="border-0 bg-transparent p-0 text-left text-brand-forest hover:underline">Crear cuenta</button>
          </div>
        </form>
        <footer className="mt-3">
          <button type="button" onClick={() => navigate('/')} className="flex w-full items-center justify-center rounded-lg border border-brand-forest/35 bg-white/75 px-4 py-2.5 font-bold text-brand-forest transition hover:bg-white">
            Volver a la página principal
          </button>
        </footer>
        <RegisterModal isOpen={registerOpen} onClose={() => setRegisterOpen(false)} />
      </div>
    </main>
  )
}

export default Login
