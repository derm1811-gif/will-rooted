import { useState } from 'react'
import { apiRequest } from '../services/api'
import logo from '../assets/images/Logotipo Wild & Rooted con Montañas.png'
import { isValidEmail, isValidPassword, passwordRequirements } from '../validation'

const initialForm = {
  firstName: '',
  lastName: '',
  documentType: 'CC',
  documentNumber: '',
  address: '',
  phone: '',
  email: '',
  password: '',
  confirmPassword: '',
  dataConsent: false,
}

const validName = (value) =>
  value.trim().length >= 2 &&
  value.trim().length <= 60 &&
  /^[\p{L}][\p{L}\p{M}\d_ .'-]*$/u.test(value.trim())

const validatePhone = (value) => {
  const digits = value.replace(/\D/g, '')
  return /^\+?[\d\s().-]+$/.test(value.trim()) && digits.length >= 7 && digits.length <= 15
}

// Formulario emergente para crear una cuenta de cliente.
const RegisterModal = ({ isOpen, onClose }) => {
  const [form, setForm] = useState(initialForm)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (!isOpen) return null

  const validate = (values) => {
    const nextErrors = {}
    if (!validName(values.firstName)) nextErrors.firstName = 'Usa de 2 a 60 caracteres; inicia con una letra.'
    if (!validName(values.lastName)) nextErrors.lastName = 'Usa de 2 a 60 caracteres; inicia con una letra.'
    if (!['CC', 'CE', 'TI', 'PAS'].includes(values.documentType)) nextErrors.documentType = 'Selecciona un tipo válido'
    if (!/^[A-Za-z0-9.-]{5,20}$/.test(values.documentNumber)) nextErrors.documentNumber = 'Usa de 5 a 20 letras, números, puntos o guiones.'
    if (values.address.trim().length < 5 || values.address.trim().length > 160) {
      nextErrors.address = 'La dirección debe tener entre 5 y 160 caracteres.'
    }
    if (!validatePhone(values.phone)) nextErrors.phone = 'Ingresa un teléfono con entre 7 y 15 dígitos.'
    if (!isValidEmail(values.email)) nextErrors.email = 'Ingresa un correo válido de hasta 254 caracteres.'
    if (!isValidPassword(values.password)) nextErrors.password = 'Completa todos los requisitos de contraseña.'
    if (values.password !== values.confirmPassword) nextErrors.confirmPassword = 'Las contraseñas no coinciden.'
    if (!values.dataConsent) nextErrors.dataConsent = 'Debes aceptar el tratamiento de datos.'
    return nextErrors
  }

  const updateField = (event) => {
    const { name, value, type, checked } = event.target
    const nextForm = { ...form, [name]: type === 'checkbox' ? checked : value }
    setForm(nextForm)
    setErrors(validate(nextForm))
    setMessage('')
  }

  const submit = async (event) => {
    event.preventDefault()
    const nextErrors = validate(form)
    setErrors(nextErrors)
    setMessage('')
    if (Object.keys(nextErrors).length) return

    setIsSubmitting(true)
    try {
      const registrationData = { ...form }
      delete registrationData.confirmPassword
      await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          ...registrationData,
          firstName: registrationData.firstName.trim(),
          lastName: registrationData.lastName.trim(),
          address: registrationData.address.trim(),
          phone: registrationData.phone.trim(),
          email: registrationData.email.trim().toLowerCase(),
        }),
      })
      setMessageType('success')
      setMessage('Cuenta creada correctamente. Ya puedes iniciar sesión.')
      setForm(initialForm)
      setErrors({})
    } catch (error) {
      setMessageType('error')
      setMessage(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const fieldClass = (name) =>
    `mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-brand-ink outline-none focus:ring-4 focus:ring-brand-moss/20 ${errors[name] ? 'border-red-500 focus:border-red-500' : 'border-brand-border focus:border-brand-moss'}`
  const requirements = passwordRequirements(form.password)

  return (
    <div className="fixed inset-0 z-[1050] flex animate-backdrop-fade items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="register-title">
      <div className="max-h-[90vh] w-full max-w-2xl animate-modal-enter overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img className="h-14 w-16 object-contain" src={logo} alt="Wild & Rooted" />
            <h2 id="register-title" className="text-xl font-bold text-brand-forest sm:text-2xl">Crear cuenta</h2>
          </div>
          <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg border border-brand-border text-gray-600 hover:bg-gray-100" aria-label="Cerrar registro">×</button>
        </div>

        {message && (
          <p className={`mb-4 rounded-lg p-3 text-sm ${messageType === 'success' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`} role={messageType === 'success' ? 'status' : 'alert'}>
            {message}
          </p>
        )}

        <form onSubmit={submit} noValidate className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <label className="block font-semibold text-brand-ink" htmlFor="register-first-name">Nombre</label>
            <input id="register-first-name" name="firstName" autoComplete="given-name" minLength={2} maxLength={60} required value={form.firstName} onChange={updateField} aria-invalid={Boolean(errors.firstName)} aria-describedby={errors.firstName ? 'register-firstName-error' : undefined} className={fieldClass('firstName')} />
            {errors.firstName && <p id="register-firstName-error" className="mt-1 text-sm text-red-600" role="alert">{errors.firstName}</p>}
          </div>
          <div>
            <label className="block font-semibold text-brand-ink" htmlFor="register-last-name">Apellido</label>
            <input id="register-last-name" name="lastName" autoComplete="family-name" minLength={2} maxLength={60} required value={form.lastName} onChange={updateField} aria-invalid={Boolean(errors.lastName)} aria-describedby={errors.lastName ? 'register-lastName-error' : undefined} className={fieldClass('lastName')} />
            {errors.lastName && <p id="register-lastName-error" className="mt-1 text-sm text-red-600" role="alert">{errors.lastName}</p>}
          </div>
          <div>
            <label className="block font-semibold text-brand-ink" htmlFor="register-document-type">Tipo de documento</label>
            <select id="register-document-type" name="documentType" value={form.documentType} onChange={updateField} aria-invalid={Boolean(errors.documentType)} className={fieldClass('documentType')}>
              <option value="CC">Cédula de ciudadanía</option>
              <option value="CE">Cédula de extranjería</option>
              <option value="TI">Tarjeta de identidad</option>
              <option value="PAS">Pasaporte</option>
            </select>
            {errors.documentType && <p className="mt-1 text-sm text-red-600" role="alert">{errors.documentType}</p>}
          </div>
          <div>
            <label className="block font-semibold text-brand-ink" htmlFor="register-document-number">Número de documento</label>
            <input id="register-document-number" name="documentNumber" minLength={5} maxLength={20} autoComplete="off" required value={form.documentNumber} onChange={updateField} aria-invalid={Boolean(errors.documentNumber)} aria-describedby={errors.documentNumber ? 'register-documentNumber-error' : undefined} className={fieldClass('documentNumber')} />
            {errors.documentNumber && <p id="register-documentNumber-error" className="mt-1 text-sm text-red-600" role="alert">{errors.documentNumber}</p>}
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-brand-ink" htmlFor="register-address">Dirección</label>
            <input id="register-address" name="address" autoComplete="street-address" minLength={5} maxLength={160} required value={form.address} onChange={updateField} aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? 'register-address-error' : undefined} className={fieldClass('address')} />
            {errors.address && <p id="register-address-error" className="mt-1 text-sm text-red-600" role="alert">{errors.address}</p>}
          </div>
          <div>
            <label className="block font-semibold text-brand-ink" htmlFor="register-phone">Teléfono</label>
            <input id="register-phone" name="phone" type="tel" autoComplete="tel" maxLength={22} required value={form.phone} onChange={updateField} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'register-phone-error' : undefined} className={fieldClass('phone')} />
            {errors.phone && <p id="register-phone-error" className="mt-1 text-sm text-red-600" role="alert">{errors.phone}</p>}
          </div>
          <div>
            <label className="block font-semibold text-brand-ink" htmlFor="register-email">Correo</label>
            <input id="register-email" name="email" type="email" autoComplete="email" minLength={6} maxLength={254} required value={form.email} onChange={updateField} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'register-email-error' : undefined} className={fieldClass('email')} />
            {errors.email && <p id="register-email-error" className="mt-1 text-sm text-red-600" role="alert">{errors.email}</p>}
          </div>
          <div>
            <label className="block font-semibold text-brand-ink" htmlFor="register-password">Contraseña</label>
            <input id="register-password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={form.password} onChange={updateField} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'register-password-requirements register-password-error' : 'register-password-requirements'} className={fieldClass('password')} />
            <ul id="register-password-requirements" className="mt-2 space-y-1 text-xs">
              {requirements.map(({ label, valid }) => (
                <li key={label} className={valid ? 'text-green-700' : 'text-gray-500'}>
                  <span aria-hidden="true">{valid ? '✓' : '○'}</span> {label}
                </li>
              ))}
            </ul>
            {errors.password && <p id="register-password-error" className="mt-1 text-sm text-red-600" role="alert">{errors.password}</p>}
          </div>
          <div>
            <label className="block font-semibold text-brand-ink" htmlFor="register-confirm-password">Confirmar contraseña</label>
            <input id="register-confirm-password" name="confirmPassword" type="password" autoComplete="new-password" maxLength={128} required value={form.confirmPassword} onChange={updateField} aria-invalid={Boolean(errors.confirmPassword)} aria-describedby={errors.confirmPassword ? 'register-confirmPassword-error' : undefined} className={fieldClass('confirmPassword')} />
            {errors.confirmPassword && <p id="register-confirmPassword-error" className="mt-1 text-sm text-red-600" role="alert">{errors.confirmPassword}</p>}
          </div>
          <div className="sm:col-span-2">
            <label className="inline-flex items-start gap-2 font-medium text-brand-ink">
              <input name="dataConsent" type="checkbox" checked={form.dataConsent} onChange={updateField} aria-invalid={Boolean(errors.dataConsent)} aria-describedby={errors.dataConsent ? 'register-dataConsent-error' : undefined} className="mt-1" />
              Acepto el tratamiento de datos personales.
            </label>
            {errors.dataConsent && <p id="register-dataConsent-error" className="mt-1 text-sm text-red-600" role="alert">{errors.dataConsent}</p>}
          </div>
          <button type="submit" disabled={isSubmitting} className="rounded-lg bg-brand-forest px-4 py-2.5 font-bold text-white transition hover:bg-brand-forest-dark disabled:cursor-wait disabled:opacity-60 sm:col-span-2">
            {isSubmitting ? 'Creando cuenta…' : 'Crear cuenta'}
          </button>
        </form>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-lg border border-brand-forest/35 bg-white px-4 py-2.5 font-bold text-brand-forest transition hover:bg-brand-sage/30"
        >
          Volver a iniciar sesión
        </button>
      </div>
    </div>
  )
}

export default RegisterModal
