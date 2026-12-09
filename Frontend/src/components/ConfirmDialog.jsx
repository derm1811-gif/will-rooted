import { useEffect, useRef, useState } from 'react'

const ConfirmDialog = ({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  const confirmButtonRef = useRef(null)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    if (!open) return undefined

    confirmButtonRef.current?.focus()
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !confirming) onCancel()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, confirming, onCancel])

  if (!open) return null

  const confirm = async () => {
    setConfirming(true)
    try {
      await onConfirm()
      onCancel()
    } finally {
      setConfirming(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[1300] grid place-items-center overflow-y-auto bg-brand-forest/55 p-4 backdrop-blur-[2px]">
      <section
        className="w-full max-w-md rounded-2xl border border-brand-forest/10 bg-white p-6 shadow-2xl sm:p-7"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
      >
        <div className={`grid h-12 w-12 place-items-center rounded-full text-xl font-bold ${danger ? 'bg-red-50 text-red-700' : 'bg-brand-sage text-brand-forest'}`} aria-hidden="true">
          {danger ? '!' : '?'}
        </div>
        <h2 id="confirm-dialog-title" className="mt-4 text-xl font-extrabold text-brand-forest">
          {title}
        </h2>
        <p id="confirm-dialog-message" className="mt-2 text-sm leading-6 text-gray-600">
          {message}
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-bold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
            onClick={onCancel}
            disabled={confirming}
          >
            Cancelar
          </button>
          <button
            ref={confirmButtonRef}
            type="button"
            className={`inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-bold text-white transition disabled:cursor-wait disabled:opacity-60 ${danger ? 'bg-red-700 hover:bg-red-800' : 'bg-brand-forest hover:bg-brand-forest-dark'}`}
            onClick={confirm}
            disabled={confirming}
          >
            {confirming ? 'Procesando…' : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}

export default ConfirmDialog
