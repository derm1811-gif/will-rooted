import { Link } from 'react-router-dom'
import logo from '../assets/images/Logotipo Wild & Rooted con Montañas.png'
import SocialIcon from './SocialIcon'

const Footer = () => (
  <footer className="mt-auto w-full bg-brand-chrome text-brand-ink">
    <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-8">
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-2 sm:gap-8 lg:grid-cols-[1.4fr_0.8fr_1fr]">
        <div className="col-span-2 lg:col-span-1">
          <img className="mb-1 h-14 w-24 object-contain sm:mb-2 sm:h-[76px] sm:w-[116px]" src={logo} alt="Wild & Rooted" />
          <p className="max-w-sm text-xs leading-5 text-brand-ink/80 sm:text-sm sm:leading-7">
            Conectamos a las personas con la riqueza natural de nuestro planeta
            e inspiramos acciones para protegerla.
          </p>
        </div>
        <nav aria-label="Enlaces del pie de página">
          <h3 className="mb-2 text-sm font-bold after:mt-1.5 after:block after:h-0.5 after:w-6 after:bg-brand-forest after:content-[''] sm:mb-3 sm:text-base sm:after:mt-2 sm:after:w-8">Explora</h3>
          <ul className="grid list-none gap-1 p-0 text-xs sm:gap-2 sm:text-sm">
            <li><Link className="text-brand-forest no-underline hover:underline" to="/">Inicio</Link></li>
            <li><Link className="text-brand-forest no-underline hover:underline" to="/servicios">Servicios</Link></li>
            <li><Link className="text-brand-forest no-underline hover:underline" to="/nosotros">Quiénes somos</Link></li>
            <li><Link className="text-brand-forest no-underline hover:underline" to="/contacto">Contacto</Link></li>
          </ul>
        </nav>
        <div>
          <h3 className="mb-2 text-sm font-bold after:mt-1.5 after:block after:h-0.5 after:w-6 after:bg-brand-forest after:content-[''] sm:mb-3 sm:text-base sm:after:mt-2 sm:after:w-8">Contáctanos</h3>
          <ul className="grid list-none gap-1 break-words p-0 text-xs sm:gap-2 sm:text-sm">
            <li><a className="text-brand-forest no-underline hover:underline" href="mailto:contacto@naturalezaviva.com">contacto@naturalezaviva.com</a></li>
            <li><a className="text-brand-forest no-underline hover:underline" href="tel:+573000000000">+57 300 000 0000</a></li>
            <li>Medellín, Colombia</li>
          </ul>
          <div className="mt-2 flex flex-wrap items-center gap-3 sm:mt-4 sm:gap-4">
            <a href="https://facebook.com" target="_blank" rel="noreferrer" className="inline-flex transition-opacity hover:opacity-75" aria-label="Facebook">
              <SocialIcon brand="facebook" className="h-5 w-5 sm:h-6 sm:w-6" />
            </a>
            <a href="https://instagram.com" target="_blank" rel="noreferrer" className="inline-flex transition-opacity hover:opacity-75" aria-label="Instagram">
              <SocialIcon brand="instagram" className="h-5 w-5 sm:h-6 sm:w-6" />
            </a>
            <a href="https://wa.me/573000000000" target="_blank" rel="noreferrer" className="inline-flex text-green-700 transition-opacity hover:opacity-75" aria-label="WhatsApp">
              <SocialIcon brand="whatsapp" className="h-5 w-5 sm:h-6 sm:w-6" />
            </a>
          </div>
        </div>
      </div>
      <div className="mx-auto mt-4 w-full max-w-2xl text-center sm:mt-6">
        <h4 className="mb-1.5 text-xs font-bold sm:mb-2 sm:text-sm">Ubicación</h4>
        <iframe
          className="block h-20 w-full rounded-lg border border-brand-forest/20 sm:h-32"
          src="https://www.google.com/maps?q=Medell%C3%ADn%2C%20Colombia&output=embed"
          title="Mapa de Medellín, Colombia"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      </div>
    </div>
    <div className="border-t border-brand-forest/15 px-4 py-2 text-center text-xs text-brand-ink/75 sm:px-6 sm:py-3 sm:text-left sm:text-sm">
      <div className="mx-auto max-w-7xl">
        <p>© {new Date().getFullYear()} Naturaleza Viva. Cuidemos la vida que nos rodea.</p>
      </div>
    </div>
  </footer>
)

export default Footer
