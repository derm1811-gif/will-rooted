import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../services/api'
import logo from '../assets/images/Logotipo Wild & Rooted con Montañas.png'
import { isValidEmail } from '../validation'

const RecoverPassword = () => {
  // Captura el correo y muestra el resultado de la solicitud.
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    if (!isValidEmail(email)) {
      setError('Ingresa un correo válido')
      return
    }
    setError('')
    setIsSubmitting(true)
    try {
      const response = await apiRequest('/auth/recover', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      })
      setMessage(response.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Formulario para solicitar las instrucciones de recuperación.
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-7xl items-center justify-center px-4 py-10 sm:px-6">
      <form onSubmit={submit} noValidate className="w-full max-w-md rounded-2xl border border-brand-border bg-white p-6 shadow-xl shadow-brand-forest/10">
        <Link to="/" className="mx-auto mb-2 block w-36 overflow-hidden rounded-xl" aria-label="Volver al inicio">
          <img className="block h-auto w-full" src={logo} alt="Wild & Rooted" />
        </Link>
        <h1 className="mb-2 text-center text-2xl font-bold text-brand-forest">Recuperar contraseña</h1>
        <p className="mb-5 text-center text-sm text-gray-600">Te enviaremos instrucciones si el correo está registrado.</p>
        <label className="block font-semibold text-brand-ink" htmlFor="recover-email">Correo electrónico
          <input
            id="recover-email"
            type="email"
            autoComplete="email"
            minLength={6}
            maxLength={254}
            required
            value={email}
            onChange={(event) => { setEmail(event.target.value); setError(''); setMessage('') }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'recover-email-error' : undefined}
            className={`mt-1 w-full rounded-lg border bg-white px-3 py-2.5 text-brand-ink outline-none focus:ring-4 focus:ring-brand-moss/20 ${error ? 'border-red-500 focus:border-red-500' : 'border-brand-border focus:border-brand-moss'}`}
          />
        </label>
        {error && <p id="recover-email-error" className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
        {message && <p className="mt-2 text-sm text-green-700" role="status">{message}</p>}
        <button type="submit" disabled={isSubmitting} className="mt-5 w-full rounded-lg bg-brand-forest py-2.5 font-bold text-white transition hover:bg-brand-forest-dark disabled:cursor-wait disabled:opacity-60">
          {isSubmitting ? 'Enviando…' : 'Recuperar contraseña'}
        </button>
        <Link to="/login" className="mt-4 block text-center text-sm text-brand-forest no-underline hover:underline">Volver a iniciar sesión</Link>
      </form>
    </main>
  )
}

export default RecoverPassword
