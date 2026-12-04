import { useState } from 'react'
import { apiRequest } from '../services/api'
import { isValidEmail } from '../validation'
import logo from '../assets/images/Logotipo Wild & Rooted con Montañas.png'

const contactRecipient = import.meta.env.VITE_CONTACT_EMAIL

const emptyForm = {
  name: '',
  email: '',
  subject: '',
  message: '',
}

const contactItems = [
  { label: 'Correo electrónico', value: contactRecipient || 'contacto@naturalezaviva.com', href: `mailto:${contactRecipient || 'contacto@naturalezaviva.com'}` },
  { label: 'Teléfono', value: '+57 300 000 0000', href: 'tel:+573000000000' },
  { label: 'Dirección', value: 'Medellín, Colombia' },
  { label: 'Horario de atención', value: 'Lunes a viernes, de 8:00 a. m. a 5:00 p. m.' },
]

const validateForm = (form) => {
  const errors = {}
  const name = form.name.trim()
  const subject = form.subject.trim()
  const message = form.message.trim()

  if (name.length < 2 || name.length > 80 || !/^[\p{L}][\p{L}\p{M}\d_ .'-]*$/u.test(name)) {
    errors.name = 'Ingresa un nombre válido de 2 a 80 caracteres.'
  }
  if (!isValidEmail(form.email)) errors.email = 'Ingresa un correo electrónico válido.'
  if (subject.length < 3 || subject.length > 120 || /[\r\n]/.test(subject)) {
    errors.subject = 'El asunto debe tener entre 3 y 120 caracteres.'
  }
  if (message.length < 10 || message.length > 2000) {
    errors.message = 'El mensaje debe tener entre 10 y 2000 caracteres.'
  }
  return errors
}

const Contacto = () => {
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [statusMessage, setStatusMessage] = useState('')
  const [statusType, setStatusType] = useState('success')
  const [isSending, setIsSending] = useState(false)

  const updateField = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: '' }))
    setStatusMessage('')
  }

  const submit = async (event) => {
    event.preventDefault()
    const nextErrors = validateForm(form)
    setErrors(nextErrors)
    setStatusMessage('')
    if (Object.keys(nextErrors).length) return

    setIsSending(true)
    try {
      await apiRequest('/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          subject: form.subject.trim(),
          message: form.message.trim(),
        }),
      })
      setStatusType('success')
      setStatusMessage('Tu mensaje fue enviado. Gracias por escribirnos.')
      setForm(emptyForm)
      setErrors({})
    } catch (error) {
      if ((!error.status || error.status === 503) && contactRecipient) {
        const subject = `Mensaje de contacto: ${form.subject.trim()}`
        const body = [
          `Nombre: ${form.name.trim()}`,
          `Correo para responder: ${form.email.trim()}`,
          '',
          form.message.trim(),
        ].join('\n')
        const query = new URLSearchParams({ subject, body })
        window.location.href = `mailto:${contactRecipient}?${query.toString()}`
        setStatusType('warning')
        setStatusMessage('Se abrió tu aplicación de correo. Revisa el mensaje y confirma el envío para completar la consulta.')
      } else {
        setStatusType('error')
        setStatusMessage(error.message)
      }
    } finally {
      setIsSending(false)
    }
  }

  const fieldClass = (name) =>
    `mt-1 w-full rounded-lg border bg-white px-3 py-2.5 text-brand-ink outline-none focus:ring-4 focus:ring-brand-moss/20 ${
      errors[name] ? 'border-red-500 focus:border-red-500' : 'border-brand-border focus:border-brand-moss'
    }`

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <header className="mb-8 text-center">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.2em] text-brand-moss">Estamos para ayudarte</p>
        <h1 className="text-4xl font-bold tracking-tight text-brand-forest sm:text-5xl">Contáctanos</h1>
        <p className="mx-auto mt-3 max-w-2xl text-lg leading-relaxed text-gray-600">
          Escríbenos directamente con tus preguntas sobre el proyecto y nuestras iniciativas ambientales.
        </p>
      </header>

      <section className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl bg-white shadow-xl shadow-brand-forest/10 md:grid-cols-[0.85fr_1.15fr]">
        <div className="flex min-h-64 items-end bg-[linear-gradient(150deg,rgba(20,40,29,0.92),rgba(79,105,66,0.94))] p-7 text-white sm:p-9 md:min-h-[390px]">
          <div>
            <img className="mb-5 h-auto w-32 brightness-0 invert" src={logo} alt="Wild & Rooted" />
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-white/80">Naturaleza viva</span>
            <h2 className="mt-2 text-4xl font-bold">Hablemos</h2>
            <p className="mt-3 max-w-xs leading-6 text-white/90">Cuéntanos en qué podemos ayudarte.</p>
          </div>
        </div>
        <div className="p-6 sm:p-9">
          <h2 className="mb-5 text-2xl font-bold text-brand-forest">Información de contacto</h2>
          <dl className="grid gap-3">
            {contactItems.map(({ label, value, href }) => (
              <div className="flex flex-col gap-1 rounded-xl border border-brand-border bg-brand-cream/60 px-4 py-3" key={label}>
                <dt className="text-xs font-bold uppercase tracking-[0.08em] text-gray-500">{label}</dt>
                <dd className="m-0 font-semibold text-brand-ink">
                  {href
                    ? <a className="text-brand-forest no-underline hover:underline" href={href}>{value}</a>
                    : value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mx-auto mt-8 max-w-5xl rounded-2xl border border-brand-forest/10 bg-white p-6 shadow-lg shadow-brand-forest/5 sm:p-9" aria-labelledby="contact-form-title">
        <div className="mb-6">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-brand-moss">Envíanos un correo</p>
          <h2 id="contact-form-title" className="mt-1 text-2xl font-bold text-brand-forest">Cuéntanos tu consulta</h2>
          <p className="mt-2 text-sm leading-6 text-gray-600">Responderemos usando el correo que indiques. No incluyas contraseñas ni datos bancarios.</p>
        </div>

        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit} noValidate>
          <label className="block text-sm font-semibold text-brand-ink" htmlFor="contact-name">Nombre
            <input id="contact-name" name="name" autoComplete="name" minLength={2} maxLength={80} required value={form.name} onChange={updateField} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'contact-name-error' : undefined} className={fieldClass('name')} />
            {errors.name && <span id="contact-name-error" className="mt-1 block font-normal text-red-700" role="alert">{errors.name}</span>}
          </label>
          <label className="block text-sm font-semibold text-brand-ink" htmlFor="contact-email">Correo electrónico
            <input id="contact-email" name="email" type="email" autoComplete="email" minLength={6} maxLength={254} required value={form.email} onChange={updateField} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'contact-email-error' : undefined} className={fieldClass('email')} />
            {errors.email && <span id="contact-email-error" className="mt-1 block font-normal text-red-700" role="alert">{errors.email}</span>}
          </label>
          <label className="block text-sm font-semibold text-brand-ink sm:col-span-2" htmlFor="contact-subject">Asunto
            <input id="contact-subject" name="subject" minLength={3} maxLength={120} required value={form.subject} onChange={updateField} aria-invalid={Boolean(errors.subject)} aria-describedby="contact-subject-count" className={fieldClass('subject')} />
            <span className={`mt-1 flex justify-between gap-3 font-normal ${errors.subject ? 'text-red-700' : 'text-gray-500'}`} id="contact-subject-count"><span>{errors.subject || 'Resume tu consulta en pocas palabras.'}</span><span>{form.subject.length}/120</span></span>
          </label>
          <label className="block text-sm font-semibold text-brand-ink sm:col-span-2" htmlFor="contact-message">Mensaje
            <textarea id="contact-message" name="message" minLength={10} maxLength={2000} required rows={6} value={form.message} onChange={updateField} aria-invalid={Boolean(errors.message)} aria-describedby="contact-message-count" className={`${fieldClass('message')} resize-y`} />
            <span className={`mt-1 flex justify-between gap-3 font-normal ${errors.message ? 'text-red-700' : 'text-gray-500'}`} id="contact-message-count"><span>{errors.message || 'Escribe al menos 10 caracteres.'}</span><span>{form.message.length}/2000</span></span>
          </label>
          {statusMessage && (
            <p className={`rounded-lg border p-3 text-sm sm:col-span-2 ${statusType === 'success' ? 'border-green-200 bg-green-50 text-green-800' : statusType === 'warning' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-red-200 bg-red-50 text-red-800'}`} role={statusType === 'error' ? 'alert' : 'status'}>
              {statusMessage}
            </p>
          )}
          <button type="submit" disabled={isSending} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-forest px-5 py-2.5 font-bold text-white transition hover:bg-brand-forest-dark disabled:cursor-wait disabled:opacity-60 sm:col-span-2 sm:justify-self-start">
            {isSending ? 'Enviando…' : 'Enviar mensaje'}
          </button>
        </form>
      </section>
    </main>
  )
}

export default Contacto
