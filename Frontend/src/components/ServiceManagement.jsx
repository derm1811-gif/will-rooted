import { useCallback, useEffect, useState } from 'react'
import { API_URL, apiRequest } from '../services/api'
import { servicesImages } from '../data/servicesImages'
import ConfirmDialog from './ConfirmDialog'

const emptyForm = {
  destination: '',
  category: '',
  title: '',
  description: '',
  duration: '',
  price: '',
  imageIndex: 0,
  imageUrl: null,
}

const inputClass = 'min-h-11 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-brand-ink outline-none transition focus:border-brand-moss focus:ring-4 focus:ring-brand-moss/15'
const labelClass = 'grid min-w-0 gap-1.5 text-xs font-bold text-gray-600'
const primaryButtonClass = 'inline-flex min-h-10 items-center justify-center rounded-lg border border-brand-forest bg-brand-forest px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-forest-dark disabled:cursor-wait disabled:opacity-50'
const subtleButtonClass = 'inline-flex min-h-9 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-brand-forest transition hover:bg-brand-sage disabled:cursor-not-allowed disabled:opacity-50'
const noPermissions = []

const ServiceManagement = ({ permissions = noPermissions, isAdmin = false, reloadKey = 0 }) => {
  const can = useCallback((permission) => isAdmin || permissions.includes(permission), [isAdmin, permissions])
  const canView = can('view')
  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(canView)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [editingService, setEditingService] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [imageData, setImageData] = useState(null)
  const [saving, setSaving] = useState(false)
  const [serviceToDelete, setServiceToDelete] = useState(null)

  const loadServices = useCallback(() => apiRequest('/services'), [])

  useEffect(() => {
    if (!canView) return undefined
    let cancelled = false
    loadServices()
      .then((result) => {
        if (!cancelled) setServices(result)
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
  }, [canView, loadServices, reloadKey])

  const startCreate = () => {
    setEditingService(false)
    setForm(emptyForm)
    setImageData(null)
    setError('')
    setMessage('')
  }

  const startEdit = (service) => {
    setEditingService(service)
    setForm({
      destination: service.destination,
      category: service.category,
      title: service.title,
      description: service.description,
      duration: service.duration,
      price: service.price,
      imageIndex: service.imageIndex,
      imageUrl: service.imageUrl,
    })
    setImageData(null)
    setError('')
    setMessage('')
  }

  const saveService = async (event) => {
    event.preventDefault()
    const wasEditing = Boolean(editingService)
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const uploadedImage = imageData
        ? await apiRequest('/services/images', {
            method: 'POST',
            body: JSON.stringify({ imageData }),
          })
        : null
      if (uploadedImage) {
        setImageData(null)
        setForm((current) => ({ ...current, imageUrl: uploadedImage.imageUrl }))
      }
      await apiRequest(editingService ? `/services/${editingService.id}` : '/services', {
        method: editingService ? 'PATCH' : 'POST',
        body: JSON.stringify({
          ...form,
          imageIndex: Number(form.imageIndex),
          imageUrl: uploadedImage?.imageUrl || form.imageUrl,
        }),
      })
      setEditingService(null)
      setForm(emptyForm)
      setImageData(null)
      setMessage(wasEditing ? 'El servicio se actualizó.' : 'El servicio se creó.')
      if (can('view')) setServices(await loadServices())
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  const deleteService = async (service) => {
    setError('')
    setMessage('')
    try {
      await apiRequest(`/services/${service.id}`, { method: 'DELETE' })
      setMessage('El servicio se eliminó.')
      if (can('view')) setServices(await loadServices())
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  return (
    <section aria-label="Administrar servicios">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-brand-forest">Servicios y experiencias</h3>
          <p className="mt-1 text-sm text-gray-600">Crea, actualiza y elimina las experiencias que aparecen en el sitio.</p>
        </div>
        {can('create') && (
          <button type="button" className={primaryButtonClass} onClick={startCreate}>
            Agregar servicio
          </button>
        )}
      </div>

      {message && <p className="mb-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">{message}</p>}
      {error && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}

      {!can('view') ? (
        <p className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-600">
          No tienes permiso para consultar la lista de servicios. Contacta al administrador para solicitar acceso.
        </p>
      ) : loading ? (
        <p className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">Cargando servicios…</p>
      ) : services.length === 0 ? (
        <p className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">Aún no hay servicios registrados.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {services.map((service) => (
            <article key={service.id} className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <img
                className="aspect-[4/3] w-full object-cover"
                src={service.imageUrl ? `${API_URL}${service.imageUrl}` : servicesImages[service.imageIndex] || servicesImages[0]}
                alt={service.destination}
              />
              <div className="grid gap-2 p-4">
                <span className="text-xs font-bold uppercase tracking-wide text-brand-moss">{service.category}</span>
                <h4 className="font-bold text-brand-forest">{service.title}</h4>
                <p className="text-sm text-gray-600">{service.destination}</p>
                <p className="line-clamp-2 text-sm text-gray-600">{service.description}</p>
                <p className="text-sm font-bold text-brand-forest">{service.duration} · {service.price}</p>
                {(can('edit') || can('delete')) && (
                  <div className="mt-2 flex flex-wrap gap-2 border-t border-gray-100 pt-3">
                    {can('edit') && <button className={subtleButtonClass} type="button" onClick={() => startEdit(service)}>Editar</button>}
                    {can('delete') && <button className={`${subtleButtonClass} border-red-200 text-red-800 hover:bg-red-50`} type="button" onClick={() => setServiceToDelete(service)}>Eliminar</button>}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {editingService !== null && (
        <div className="fixed inset-0 z-[1200] grid place-items-center overflow-y-auto bg-brand-forest/55 p-4" role="dialog" aria-modal="true" aria-labelledby="service-modal-title">
          <form className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl sm:p-7" onSubmit={saveService}>
            <div className="flex items-center justify-between gap-4">
              <h2 id="service-modal-title" className="text-xl font-bold text-brand-forest">{editingService ? 'Editar servicio' : 'Agregar servicio'}</h2>
              <button type="button" className="grid h-9 w-9 place-items-center rounded-lg border border-gray-200 text-xl text-gray-600 hover:bg-gray-50" onClick={() => { setEditingService(null); setForm(emptyForm) }} aria-label="Cerrar">×</button>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>Destino<input className={inputClass} required minLength={2} maxLength={120} value={form.destination} onChange={(event) => setForm((current) => ({ ...current, destination: event.target.value }))} /></label>
              <label className={labelClass}>Categoría<input className={inputClass} required minLength={2} maxLength={60} value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} /></label>
              <label className={labelClass}>Nombre del servicio<input className={inputClass} required minLength={3} maxLength={120} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} /></label>
              <label className={labelClass}>Duración<input className={inputClass} required minLength={2} maxLength={40} placeholder="3 días" value={form.duration} onChange={(event) => setForm((current) => ({ ...current, duration: event.target.value }))} /></label>
              <label className={labelClass}>Precio<input className={inputClass} required maxLength={30} placeholder="$890.000 COP" value={form.price} onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))} /></label>
              <label className={labelClass}>Elegir imagen de la computadora (JPG, PNG o WebP; máximo 5 MB)
                <input
                  className={`${inputClass} cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-brand-sage file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-brand-forest`}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                      setError('Elige una imagen JPG, PNG o WebP.')
                      event.target.value = ''
                      return
                    }
                    if (file.size > 5 * 1024 * 1024) {
                      setError('La imagen debe pesar 5 MB o menos.')
                      event.target.value = ''
                      return
                    }
                    const reader = new FileReader()
                    reader.onload = () => {
                      if (typeof reader.result === 'string') {
                        setImageData(reader.result)
                        setError('')
                      } else {
                        setError('No se pudo leer el archivo de imagen.')
                      }
                    }
                    reader.onerror = () => setError('No se pudo leer el archivo de imagen.')
                    reader.readAsDataURL(file)
                  }}
                />
              </label>
              <label className={labelClass}>O elegir una imagen del sitio
                <select className={inputClass} value={form.imageIndex} onChange={(event) => {
                  setForm((current) => ({ ...current, imageIndex: event.target.value, imageUrl: null }))
                  setImageData(null)
                }}>
                  {servicesImages.map((image, index) => <option key={image} value={index}>Imagen {index + 1}</option>)}
                </select>
              </label>
              <div className="sm:col-span-2">
                <p className={`${labelClass} mb-2`}>Vista previa</p>
                <img
                  className="aspect-[4/3] max-h-56 w-full rounded-lg border border-gray-200 object-cover sm:w-80"
                  src={imageData || (form.imageUrl ? `${API_URL}${form.imageUrl}` : servicesImages[Number(form.imageIndex)] || servicesImages[0])}
                  alt="Vista previa de la imagen del servicio"
                />
              </div>
              <label className={`${labelClass} sm:col-span-2`}>Descripción
                <textarea className={`${inputClass} min-h-24 resize-y`} required minLength={10} maxLength={1000} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
              </label>
            </div>
            {error && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={subtleButtonClass} onClick={() => { setEditingService(null); setForm(emptyForm); setImageData(null) }}>Cancelar</button>
              <button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Guardando…' : 'Guardar servicio'}</button>
            </div>
          </form>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(serviceToDelete)}
        title="¿Eliminar este servicio?"
        message={`Se eliminará “${serviceToDelete?.title}” de las experiencias disponibles. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar servicio"
        danger
        onConfirm={() => deleteService(serviceToDelete)}
        onCancel={() => setServiceToDelete(null)}
      />
    </section>
  )
}

export default ServiceManagement
