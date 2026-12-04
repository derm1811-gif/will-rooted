// Iconos reconocibles de las redes, dibujados como SVG para no cargar otra librería.
const brandIcons = {
  facebook: (
    <>
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <path
        fill="#fff"
        d="M13.5 20v-7h2.4l.4-2.7h-2.8V8.6c0-.8.3-1.3 1.4-1.3h1.5V4.9c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.4-3.7 3.9v1.6H8.1V13h2.4v7z"
      />
    </>
  ),
  instagram: (
    <>
      <rect
        x="3.5"
        y="3.5"
        width="17"
        height="17"
        rx="5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle
        cx="12"
        cy="12"
        r="4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="17.5" cy="6.8" r="1.2" fill="currentColor" />
    </>
  ),
  whatsapp: (
    <>
      <path
        d="M20.2 11.7a8.2 8.2 0 0 1-12.2 7.1L3.5 20l1.2-4.1a8.2 8.2 0 1 1 15.5-4.2Z"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path
        d="M8.1 7.7c.3-.6.7-.6 1-.6h.5c.2 0 .4.1.5.4l.8 1.8c.1.3.1.5-.1.7l-.6.7c-.2.2-.2.4 0 .7.5.9 1.3 1.7 2.2 2.2.3.2.5.2.7-.1l.7-.8c.2-.2.4-.3.7-.1l1.7.8c.3.1.4.3.4.5v.5c0 .4-.1.8-.6 1.1-.5.4-1.2.5-1.9.3-1.1-.3-2.5-1-3.8-2.3-1.3-1.2-2-2.6-2.3-3.7-.2-.8 0-1.5.4-2.1Z"
        fill="currentColor"
      />
    </>
  ),
}

const iconColors = {
  facebook: 'text-[#1877f2]',
  instagram: 'text-[#c13584]',
}

const SocialIcon = ({ brand, className = '' }) => (
  <svg
    className={`inline-block h-5 w-5 shrink-0 ${iconColors[brand] || ''} ${className}`.trim()}
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
  >
    {brandIcons[brand]}
  </svg>
)

export default SocialIcon
