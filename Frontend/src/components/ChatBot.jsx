import { useEffect, useRef, useState } from 'react'
import useAuth from '../hooks/useAuth'
import { apiRequest } from '../services/api'

const quickQuestions = [
  '¿Qué servicios ofrecen?',
  '¿Cuál es el horario de atención?',
  '¿Cómo puedo hacer una reserva?',
]

const initialMessages = [
  {
    role: 'assistant',
    text: '¡Hola! Soy el asistente de Wild & Rooted. ¿En qué puedo ayudarte?',
  },
]

const ChatBot = () => {
  const { isAuthenticated } = useAuth()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState(initialMessages)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const messagesEndRef = useRef(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  const sendMessage = async (text = message) => {
    const trimmed = text.trim()
    if (!trimmed || loading) return

    const nextMessages = [...messages, { role: 'user', text: trimmed }]
    setMessages(nextMessages)
    setMessage('')
    setLoading(true)
    try {
      const response = await apiRequest('/chatbot', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: nextMessages.slice(-12, -1),
        }),
      })
      setMessages((current) => [
        ...current,
        { role: 'assistant', text: response.reply },
      ])
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          text: error.message || 'No pude procesar tu consulta. Inténtalo nuevamente.',
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  const resetChat = () => {
    setMessages(initialMessages)
    setMessage('')
  }

  if (!isAuthenticated) return null

  return (
    <div className="fixed bottom-24 right-5 z-40">
      {open && (
        <section
          className="mb-3 flex h-[min(520px,calc(100vh-110px))] w-[calc(100vw-32px)] max-w-sm flex-col overflow-hidden rounded-2xl border border-brand-forest/15 bg-white shadow-2xl"
          aria-label="Asistente virtual"
        >
          <header className="flex items-center justify-between bg-brand-forest px-4 py-3 text-white">
            <div>
              <p className="text-sm font-bold">Asistente Wild & Rooted</p>
              <p className="mt-0.5 text-xs text-white/70">Atención con Gemini</p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="rounded-lg px-2 py-1 text-xs text-white/90 hover:bg-white/10"
                onClick={resetChat}
                aria-label="Reiniciar conversación"
              >
                Reiniciar
              </button>
              <button
                type="button"
                className="grid h-8 w-8 place-items-center rounded-lg text-xl hover:bg-white/10"
                onClick={() => setOpen(false)}
                aria-label="Cerrar chat"
              >
                ×
              </button>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto p-4" aria-live="polite">
            <div className="space-y-3">
              {messages.map((item, index) => (
                <div
                  key={`${item.role}-${index}`}
                  className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <p
                    className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-6 ${
                      item.role === 'user'
                        ? 'rounded-br-md bg-brand-forest text-white'
                        : 'rounded-bl-md bg-brand-sage text-brand-ink'
                    }`}
                  >
                    {item.text}
                  </p>
                </div>
              ))}
              {loading && (
                <div className="flex justify-start">
                  <p className="rounded-2xl rounded-bl-md bg-brand-sage px-3.5 py-2.5 text-sm text-brand-ink">
                    Escribiendo…
                  </p>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {messages.length === 1 && (
            <div className="flex gap-2 overflow-x-auto px-4 pb-3">
              {quickQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  className="shrink-0 rounded-full border border-brand-forest/20 px-3 py-1.5 text-xs font-semibold text-brand-forest hover:bg-brand-sage"
                  onClick={() => sendMessage(question)}
                >
                  {question}
                </button>
              ))}
            </div>
          )}

          <form
            className="flex gap-2 border-t border-brand-forest/10 p-3"
            onSubmit={(event) => {
              event.preventDefault()
              sendMessage()
            }}
          >
            <input
              className="min-w-0 flex-1 rounded-xl border border-brand-forest/20 px-3 py-2 text-sm outline-none focus:border-brand-forest"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Escribe tu pregunta..."
              aria-label="Mensaje para el asistente"
              maxLength={2000}
            />
            <button
              type="submit"
              className="rounded-xl bg-brand-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              disabled={!message.trim() || loading}
            >
              Enviar
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="ml-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-forest text-2xl text-white shadow-lg transition hover:scale-105"
        onClick={() => setOpen((current) => !current)}
        aria-label={open ? 'Cerrar asistente virtual' : 'Abrir asistente virtual'}
        aria-expanded={open}
      >
        {open ? '×' : '✦'}
      </button>
    </div>
  )
}

export default ChatBot
