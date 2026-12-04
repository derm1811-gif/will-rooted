import { useContext } from 'react'
import { AuthContext } from '../contexts/AuthContext'

// Hook personalizado: permite leer y modificar la sesión desde cualquier componente.
const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return context
}

export default useAuth
