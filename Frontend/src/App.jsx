import { Route, Routes, useLocation } from 'react-router-dom'
import Header from './components/Header'
import Footer from './components/Footer'
import Index from './pages/Index'
import Servicios from './pages/Servicios'
import Nosotros from './pages/Nosotros'
import Contacto from './pages/Contacto'
import Login from './pages/Login'
import RecoverPassword from './pages/RecoverPassword'
import ResetPassword from './pages/ResetPassword'
import Admin from './pages/Admin'
import Profile from './pages/Profile'
import ChatBot from './components/ChatBot'
import SocialIcon from './components/SocialIcon'
import Products from './pages/Products'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import PaymentResult from './pages/PaymentResult'
import { CartProvider } from './contexts/CartContext'

const App = () => {
  const location = useLocation()
  const { pathname } = location
  const isLoginPage = pathname === '/login'
  const isDashboardPage = pathname === '/admin' || pathname === '/perfil'

  // Registro central de todas las páginas y rutas públicas o privadas.
  const routes = (
    <CartProvider>
      <Routes location={location}>
        <Route path="/" element={<Index />} />
        <Route path="/servicios" element={<Servicios />} />
        <Route path="/productos" element={<Products />} />
        <Route path="/carrito" element={<Cart />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/pago/resultado" element={<PaymentResult />} />
        <Route path="/nosotros" element={<Nosotros />} />
        <Route path="/contacto" element={<Contacto />} />
        <Route path="/login" element={<Login />} />
        <Route path="/recuperar" element={<RecoverPassword />} />
        <Route path="/restablecer" element={<ResetPassword />} />
        <Route path="/perfil" element={<Profile />} />
        <Route path="/admin" element={<Admin />} />
        <Route
          path="*"
          element={(
            <div className="mx-auto my-12 w-full max-w-3xl px-4 text-center">
              <h1 className="text-4xl font-bold text-brand-forest">404</h1>
              <p className="mt-3 text-lg">La página que buscas no existe.</p>
              <p className="mt-2 text-gray-600">Regresa al inicio para seguir explorando la naturaleza.</p>
            </div>
          )}
        />
      </Routes>
    </CartProvider>
  )

  if (isLoginPage) {
    return <div key={pathname} className="flex-1 animate-page-enter">{routes}</div>
  }

  const floatingContacts = (
    <>
      <ChatBot />
      <a
        className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25d366] text-white shadow-lg transition hover:scale-105 hover:shadow-xl"
        href="https://wa.me/573000000000"
        target="_blank"
        rel="noreferrer"
        aria-label="Contactar por WhatsApp"
      >
        <SocialIcon brand="whatsapp" className="h-[29px] w-[29px]" />
      </a>
    </>
  )

  if (isDashboardPage) {
    return (
      <>
        <div key={pathname} className="flex-1 animate-page-enter">{routes}</div>
        {floatingContacts}
      </>
    )
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex min-h-screen min-w-0 flex-1 flex-col pt-[68px] md:pt-[76px]">
        <div key={pathname} className="flex-1 animate-page-enter">{routes}</div>
        <Footer />
      </main>
      {floatingContacts}
    </div>
  )
}

export default App
