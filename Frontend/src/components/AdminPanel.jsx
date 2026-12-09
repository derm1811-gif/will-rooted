import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiRequest } from '../services/api'
import useAuth from '../hooks/useAuth'
import EmployeeWorkspace from './EmployeeWorkspace'
import ServiceManagement from './ServiceManagement'
import CommerceManagement from './CommerceManagement'
import ConfirmDialog from './ConfirmDialog'
import { DEFAULT_SERVICE_PERMISSIONS, SERVICE_PERMISSION_OPTIONS } from '../data/servicePermissions'
import logo from '../assets/images/Logotipo Wild & Rooted con Montañas.png'
import { isValidEmail, isValidPassword, passwordRequirements } from '../validation'

const emptySummary = {
  total: 0,
  active: 0,
  inactive: 0,
  administrators: 0,
}

const inputClass = 'min-h-11 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-brand-ink outline-none transition focus:border-brand-moss focus:ring-4 focus:ring-brand-moss/15'
const labelClass = 'grid min-w-0 gap-1.5 text-xs font-bold text-gray-600'
const primaryButtonClass = 'inline-flex min-h-10 items-center justify-center rounded-lg border border-brand-forest bg-brand-forest px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-forest-dark disabled:cursor-wait disabled:opacity-50'
const subtleButtonClass = 'inline-flex min-h-9 items-center justify-center rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-brand-forest transition hover:bg-brand-sage disabled:cursor-not-allowed disabled:opacity-50'
const avatarClass = 'grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-sage font-extrabold text-brand-forest'

const roleLabel = (role) => {
  if (role === 'client' || role === 'user') return 'Cliente'
  if (role === 'editor') return 'Empleado / editor'
  if (role === 'superadmin') return 'Superadministrador'
  if (role === 'admin') return 'Administrador'
  return role
}

const AdminDashboard = () => {
  const navigate = useNavigate()
  const { token, user: currentUser, logout: clearSession, updateUser: updateAuthUser } = useAuth()
  const currentUserId = currentUser?.id
  const currentUserRole = currentUser?.role
  const [users, setUsers] = useState([])
  const [roles, setRoles] = useState([])
  const [summary, setSummary] = useState(emptySummary)
  const [activeSection, setActiveSection] = useState('overview')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('info')
  const [loading, setLoading] = useState(true)
  const [pendingUser, setPendingUser] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const [editingUser, setEditingUser] = useState(null)
  const [editForm, setEditForm] = useState(null)
  const [editError, setEditError] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [roleModalOpen, setRoleModalOpen] = useState(false)
  const [editingRole, setEditingRole] = useState(null)
  const [roleForm, setRoleForm] = useState({ id: '', label: '', description: '', permissions: '' })
  const [roleError, setRoleError] = useState('')
  const [savingRole, setSavingRole] = useState(false)
  const [resettingUser, setResettingUser] = useState(null)
  const [resetPasswordForm, setResetPasswordForm] = useState({ password: '', confirmation: '' })
  const [resetPasswordError, setResetPasswordError] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)
  const [serviceReloadKey, setServiceReloadKey] = useState(0)

  const handleLoadError = useCallback((error) => {
    setMessageType('error')
    setMessage(error.message)
    if (error.status === 401) {
      clearSession()
      navigate('/login', { replace: true })
    } else if (error.status === 403) {
      navigate('/', { replace: true })
    }
  }, [clearSession, navigate])

  const loadData = useCallback(async () => {
    setLoading(true)
    setMessage('')
    setServiceReloadKey((key) => key + 1)
    try {
      const [nextUsers, nextSummary, nextRoles] = await Promise.all([
        apiRequest('/users'),
        apiRequest('/admin/summary'),
        apiRequest('/admin/roles'),
      ])
      setUsers(nextUsers)
      setSummary(nextSummary)
      setRoles(nextRoles)
      return true
    } catch (error) {
      handleLoadError(error)
      return false
    } finally {
      setLoading(false)
    }
  }, [handleLoadError])

  useEffect(() => {
    // Verifica permisos y carga los datos solo cuando existe una sesión válida.
    if (!token || currentUserId === undefined || !currentUserRole) {
      clearSession()
      navigate('/login', { replace: true })
      return
    }
    if (!['admin', 'superadmin'].includes(currentUserRole)) {
      navigate('/', { replace: true })
      return
    }
    if (typeof currentUserId !== 'number' && typeof currentUserId !== 'string') {
      clearSession()
      navigate('/login', { replace: true })
      return
    }

    let cancelled = false
    Promise.all([
      apiRequest('/users'),
      apiRequest('/admin/summary'),
      apiRequest('/admin/roles'),
    ])
      .then(([nextUsers, nextSummary, nextRoles]) => {
        if (cancelled) return
        setUsers(nextUsers)
        setSummary(nextSummary)
        setRoles(nextRoles)
      })
      .catch((error) => {
        if (!cancelled) handleLoadError(error)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [clearSession, currentUserId, currentUserRole, handleLoadError, navigate, token])

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase()
    return users.filter((user) => {
      const matchesSearch = `${user.firstName} ${user.lastName} ${user.email} ${user.phone}`
        .toLowerCase()
        .includes(query)
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && user.active) ||
        (statusFilter === 'inactive' && !user.active)
      const matchesRole = roleFilter === 'all' || user.role === roleFilter
      return matchesSearch && matchesStatus && matchesRole
    })
  }, [users, search, statusFilter, roleFilter])

  const pageSize = 8
  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / pageSize))
  const safePage = Math.min(currentPage, pageCount)
  const visibleUsers = filteredUsers.slice((safePage - 1) * pageSize, safePage * pageSize)

  const selectSection = (section) => {
    setActiveSection(section)
    setMobileMenuOpen(false)
    setMessage('')
  }

  const confirmLogout = () => {
    clearSession()
    navigate('/login', { replace: true })
  }

  const logout = () => {
    setConfirmation({
      title: '¿Cerrar sesión?',
      message: 'Se cerrará tu sesión en este dispositivo. Podrás volver a iniciar sesión cuando quieras.',
      confirmLabel: 'Cerrar sesión',
      onConfirm: confirmLogout,
    })
  }

  const beginEdit = (user) => {
    setEditingUser(user)
    setEditError('')
    setEditForm({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      servicePermissions: user.role === 'editor'
        ? (user.servicePermissions || [])
        : DEFAULT_SERVICE_PERMISSIONS,
    })
    setMessage('')
  }

  const updateEditField = (event) => {
    const { name, value } = event.target
    setEditForm((current) => ({ ...current, [name]: value }))
    setEditError('')
  }

  const saveUser = async (event) => {
    event.preventDefault()
    if (!editForm || !editingUser) return

    const firstName = editForm.firstName.trim()
    const lastName = editForm.lastName.trim()
    const email = editForm.email.trim().toLowerCase()
    const phone = editForm.phone.trim()
    const phoneDigits = phone.replace(/\D/g, '')
    if (firstName.length < 2 || firstName.length > 60) {
      setEditError('El nombre debe tener entre 2 y 60 caracteres.')
      return
    }
    if (lastName.length < 2 || lastName.length > 60) {
      setEditError('El apellido debe tener entre 2 y 60 caracteres.')
      return
    }
    if (!isValidEmail(email)) {
      setEditError('Ingresa un correo válido de hasta 254 caracteres.')
      return
    }
    if (!/^\+?[\d\s().-]+$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
      setEditError('El teléfono debe contener entre 7 y 15 dígitos.')
      return
    }

    setSavingEdit(true)
    setEditError('')
    try {
      await apiRequest(`/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          phone,
          role: editForm.role,
          ...(editForm.role === 'editor' ? { servicePermissions: editForm.servicePermissions } : {}),
        }),
      })
      if (editingUser.id === currentUser.id) {
        const updatedCurrentUser = { ...currentUser, firstName, lastName, email }
        updateAuthUser(updatedCurrentUser)
      }
      setEditingUser(null)
      setEditForm(null)
      if (await loadData()) {
        setMessageType('success')
        setMessage('Los datos de la cuenta se actualizaron.')
      }
    } catch (error) {
      setEditError(error.message)
      if (error.status === 401) {
        clearSession()
        navigate('/login', { replace: true })
      }
    } finally {
      setSavingEdit(false)
    }
  }

  const updateUser = async (user, action) => {
    setPendingUser(user.id)
    setMessage('')
    try {
      if (action === 'delete') {
        await apiRequest(`/users/${user.id}`, { method: 'DELETE' })
      } else {
        await apiRequest(`/users/${user.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ active: !user.active }),
        })
      }
      if (await loadData()) {
        setMessageType('success')
        setMessage(action === 'delete' ? 'La cuenta fue eliminada.' : 'El estado de la cuenta se actualizó.')
      }
    } catch (error) {
      setMessageType('error')
      setMessage(error.message)
      if (error.status === 401) {
        clearSession()
        navigate('/login', { replace: true })
      }
    } finally {
      setPendingUser(null)
    }
  }

  const requestUserAction = (user, action) => {
    const actionText = action === 'delete' ? 'eliminar' : user.active ? 'desactivar' : 'activar'
    setConfirmation({
      title: action === 'delete' ? '¿Eliminar esta cuenta?' : `¿${actionText} esta cuenta?`,
      message: action === 'delete'
        ? `Se eliminará la cuenta de ${user.firstName} ${user.lastName}. Esta acción no se puede deshacer.`
        : `La cuenta de ${user.firstName} ${user.lastName} se ${actionText}á${action === 'status' && user.active ? ' y perderá acceso al sistema' : ''}.`,
      confirmLabel: action === 'delete' ? 'Eliminar cuenta' : actionText.charAt(0).toUpperCase() + actionText.slice(1),
      danger: action === 'delete' || (action === 'status' && user.active),
      onConfirm: () => updateUser(user, action),
    })
  }

  const openPasswordReset = (user) => {
    setResettingUser(user)
    setResetPasswordForm({ password: '', confirmation: '' })
    setResetPasswordError('')
  }

  const savePasswordReset = async (event) => {
    event.preventDefault()
    if (!resettingUser) return
    const { password, confirmation } = resetPasswordForm
    if (!isValidPassword(password)) {
      setResetPasswordError('La contraseña no cumple todos los requisitos de seguridad.')
      return
    }
    if (password !== confirmation) {
      setResetPasswordError('La contraseña y la confirmación no coinciden.')
      return
    }
    setSavingPassword(true)
    setResetPasswordError('')
    try {
      await apiRequest(`/users/${resettingUser.id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password }),
      })
      setResettingUser(null)
      setMessageType('success')
      setMessage(`La contraseña de ${resettingUser.firstName} fue restablecida.`)
    } catch (error) {
      setResetPasswordError(error.message)
    } finally {
      setSavingPassword(false)
    }
  }

  const openRoleModal = (role = null) => {
    setEditingRole(role)
    setRoleError('')
    setRoleForm(role
      ? {
          id: role.id,
          label: role.label,
          description: role.description,
          permissions: (role.permissions || []).join('\n'),
        }
      : { id: '', label: '', description: '', permissions: '' })
    setRoleModalOpen(true)
  }

  const saveRole = async (event) => {
    event.preventDefault()
    const id = roleForm.id.trim().toLowerCase()
    const label = roleForm.label.trim()
    const description = roleForm.description.trim()
    const permissions = roleForm.permissions.split('\n').map((item) => item.trim()).filter(Boolean)
    if (!editingRole && !/^[a-z][a-z0-9_-]{1,39}$/.test(id)) {
      setRoleError('El identificador debe tener entre 2 y 40 caracteres válidos.')
      return
    }
    if (label.length < 2 || description.length < 5) {
      setRoleError('Completa el nombre y una descripción de al menos 5 caracteres.')
      return
    }
    setSavingRole(true)
    setRoleError('')
    try {
      if (editingRole) {
        await apiRequest(`/admin/roles/${editingRole.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ label, description, permissions }),
        })
      } else {
        await apiRequest('/admin/roles', {
          method: 'POST',
          body: JSON.stringify({ id, label, description, permissions }),
        })
      }
      setRoleModalOpen(false)
      if (await loadData()) {
        setMessageType('success')
        setMessage(editingRole ? 'El rol se actualizó.' : 'El rol se creó.')
      }
    } catch (error) {
      setRoleError(error.message)
    } finally {
      setSavingRole(false)
    }
  }

  const deleteRole = async (role) => {
    if (['superadmin', 'admin', 'editor', 'user'].includes(role.id)) {
      setMessageType('error')
      setMessage('Los roles base del sistema no pueden eliminarse.')
      return
    }
    try {
      await apiRequest(`/admin/roles/${role.id}`, { method: 'DELETE' })
      if (await loadData()) {
        setMessageType('success')
        setMessage('El rol fue eliminado.')
      }
    } catch (error) {
      setMessageType('error')
      setMessage(error.message)
    }
  }

  const requestRoleDelete = (role) => {
    if (['superadmin', 'admin', 'editor', 'user'].includes(role.id)) {
      deleteRole(role)
      return
    }
    setConfirmation({
      title: '¿Eliminar este rol?',
      message: `Se eliminará el rol “${role.label}”. Esta acción no se puede deshacer.`,
      confirmLabel: 'Eliminar rol',
      danger: true,
      onConfirm: () => deleteRole(role),
    })
  }

  if (!currentUser) return null

  const canManageSuperadmin = currentUser.role === 'superadmin'
  const roleOptions = roles.filter((role) => canManageSuperadmin || role.id !== 'superadmin')
  const selectedEditRole = roles.find((role) => role.id === editForm?.role)
  const sectionTitles = {
    overview: ['Panel general', 'Resumen de actividad y cuentas.'],
    users: ['Usuarios', 'Busca, edita, activa y administra los roles de las cuentas.'],
    roles: ['Roles y permisos', 'Consulta el alcance de cada rol y asigna roles desde la edición de una cuenta.'],
    services: ['Servicios', 'Administra los servicios y experiencias publicados en el sitio.'],
    commerce: ['Productos y pedidos', 'Administra el catálogo, las compras y los ingresos confirmados.'],
  }
  const [sectionTitle, sectionDescription] = sectionTitles[activeSection]

  const renderUserActions = (user) => {
    const isSelf = user.id === currentUser.id
    const protectedSuperadmin = user.role === 'superadmin' && !canManageSuperadmin
    const protectedAdministrator = ['admin', 'superadmin'].includes(user.role) && !canManageSuperadmin
    const busy = pendingUser === user.id

    return (
      <div className="flex flex-wrap gap-1.5">
        <button
          className={subtleButtonClass}
          type="button"
          onClick={() => beginEdit(user)}
          disabled={busy || protectedSuperadmin}
          title={protectedSuperadmin ? 'Solo un superadministrador puede modificar esta cuenta.' : 'Editar datos y rol'}
        >
          Editar
        </button>
        <button
          className={subtleButtonClass}
          type="button"
          onClick={() => requestUserAction(user, 'status')}
          disabled={busy || isSelf || protectedSuperadmin}
          title={isSelf ? 'No puedes desactivar tu propia cuenta.' : undefined}
        >
          {user.active ? 'Desactivar' : 'Activar'}
        </button>
        <button
          className={`${subtleButtonClass} border-red-200 text-red-800 hover:bg-red-50`}
          type="button"
          onClick={() => requestUserAction(user, 'delete')}
          disabled={busy || isSelf || protectedAdministrator}
          title={isSelf ? 'No puedes eliminar tu propia cuenta.' : protectedAdministrator ? 'Solo un superadministrador puede eliminar administradores.' : undefined}
        >
          Eliminar
        </button>
        <button
          className={subtleButtonClass}
          type="button"
          onClick={() => openPasswordReset(user)}
          disabled={busy || protectedSuperadmin}
          title={protectedSuperadmin ? 'Solo un superadministrador puede cambiar esta contraseña.' : 'Restablecer contraseña sin enviar correo'}
        >
          Restablecer
        </button>
      </div>
    )
  }

  const renderUserIdentity = (user) => (
    <div className="flex min-w-0 items-center gap-3">
      <span className={avatarClass} aria-hidden="true">{user.firstName.slice(0, 1).toUpperCase()}</span>
      <span className="grid min-w-0 gap-0.5">
        <strong className="truncate text-sm text-brand-ink">{user.firstName} {user.lastName}</strong>
        <small className="truncate text-xs text-gray-500">ID {user.id}</small>
      </span>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#f5f7f3] text-brand-ink md:flex">
      {mobileMenuOpen && (
        <button
          className="fixed inset-0 z-[1070] border-0 bg-brand-forest/40 md:hidden"
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Cerrar navegación de administración"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-[1080] flex w-[264px] max-w-[85vw] flex-col border-r border-gray-200 bg-white px-4 py-6 shadow-2xl transition-transform md:sticky md:top-0 md:h-screen md:shrink-0 md:self-start md:overflow-y-auto md:translate-x-0 md:shadow-none ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Navegación de administración"
      >
        <Link className="flex min-h-14 items-center gap-2 px-2 font-bold text-brand-forest no-underline" to="/" aria-label="Wild & Rooted, sitio principal">
          <img className="h-14 w-14 object-contain" src={logo} alt="" />
          <span>Wild <span aria-hidden="true">&amp;</span> Rooted</span>
        </Link>
        <p className="mb-2 mt-8 ml-3 text-[0.68rem] font-extrabold uppercase tracking-[0.12em] text-gray-400">Administración</p>
        <nav className="grid gap-1" aria-label="Secciones">
          <button type="button" aria-pressed={activeSection === 'overview'} className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-bold transition ${activeSection === 'overview' ? 'bg-brand-sage text-brand-forest' : 'text-gray-600 hover:bg-gray-50'}`} onClick={() => selectSection('overview')}>
            <span aria-hidden="true">⌂</span> Panel general
          </button>
          <button type="button" aria-pressed={activeSection === 'users'} className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-bold transition ${activeSection === 'users' ? 'bg-brand-sage text-brand-forest' : 'text-gray-600 hover:bg-gray-50'}`} onClick={() => selectSection('users')}>
            <span aria-hidden="true">♙</span> Usuarios
            <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-xs text-brand-forest">{users.length}</span>
          </button>
          <button type="button" aria-pressed={activeSection === 'services'} className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-bold transition ${activeSection === 'services' ? 'bg-brand-sage text-brand-forest' : 'text-gray-600 hover:bg-gray-50'}`} onClick={() => selectSection('services')}>
            <span aria-hidden="true">✦</span> Servicios
          </button>
          <button type="button" aria-pressed={activeSection === 'commerce'} className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-bold transition ${activeSection === 'commerce' ? 'bg-brand-sage text-brand-forest' : 'text-gray-600 hover:bg-gray-50'}`} onClick={() => selectSection('commerce')}>
            <span aria-hidden="true">▣</span> Productos y pedidos
          </button>
          <button type="button" aria-pressed={activeSection === 'roles'} className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-bold transition ${activeSection === 'roles' ? 'bg-brand-sage text-brand-forest' : 'text-gray-600 hover:bg-gray-50'}`} onClick={() => selectSection('roles')}>
            <span aria-hidden="true">⚙</span> Roles y permisos
          </button>
        </nav>
        <div className="mt-auto grid gap-2 border-t border-gray-100 px-1 pt-3">
          <Link to="/" className="rounded-lg px-2 py-2 text-sm text-gray-600 no-underline hover:bg-gray-50 hover:text-brand-forest">← Volver al sitio</Link>
          <div className="flex min-w-0 items-center gap-2 px-1 py-2">
            <span className={avatarClass} aria-hidden="true">{currentUser.firstName.slice(0, 1).toUpperCase()}</span>
            <span className="grid min-w-0 gap-0.5">
              <strong className="truncate text-xs text-brand-ink">{currentUser.firstName} {currentUser.lastName}</strong>
              <small className="truncate text-xs text-gray-500">{roleLabel(currentUser.role)}</small>
            </span>
          </div>
          <button className="rounded-lg px-2 py-2 text-left text-sm font-semibold text-gray-600 hover:bg-gray-50 hover:text-brand-forest" type="button" onClick={logout}>Cerrar sesión</button>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flexmin-h-[68px] items-center justify-between gap-3 border-b border-gray-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6">
          <button
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-gray-200 bg-white text-xl text-brand-forest md:hidden"
            type="button"
            onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
          >
            <span aria-hidden="true">{mobileMenuOpen ? '×' : '☰'}</span>
          </button>
          <div className="min-w-0 flex-1">
            <p className="mb-0.5 text-[0.68rem] font-extrabold uppercase tracking-[0.1em] text-brand-moss">Wild &amp; Rooted</p>
            <h1 className="truncate text-base font-bold text-brand-forest">{sectionTitle}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-2 border-l border-gray-200 pl-3">
            <span className={`${avatarClass} h-9 w-9 text-sm`} aria-hidden="true">{currentUser.firstName.slice(0, 1).toUpperCase()}</span>
            <span className="hidden max-w-36 sm:grid">
              <strong className="truncate text-xs text-brand-ink">{currentUser.firstName}</strong>
              <small className="truncate text-xs text-gray-500">{roleLabel(currentUser.role)}</small>
            </span>
          </div>
        </header>

        <main className="mx-auto w-[calc(100%-2rem)]max-w-[1440px] flex-1 py-6 sm:py-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <p className="mb-1 text-[0.7rem] font-extrabold uppercase tracking-[0.1em] text-brand-moss">{activeSection === 'users' ? 'Gestión de cuentas' : 'Centro de control'}</p>
              <h2 className="text-2xl font-extrabold tracking-tight text-brand-forest sm:text-3xl">{sectionTitle}</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-gray-600 sm:text-base">{sectionDescription}</p>
            </div>
            <button type="button" className={primaryButtonClass} onClick={loadData} disabled={loading}>
              {loading ? 'Actualizando…' : '↻ Actualizar'}
            </button>
          </div>

          {message && (
            <p className={`mb-5 rounded-xl border p-3 text-sm ${messageType === 'error' ? 'border-red-200 bg-red-50 text-red-800' : messageType === 'success' ? 'border-green-200 bg-green-50 text-green-800' : 'border-gray-200 bg-white text-gray-700'}`} role={messageType === 'error' ? 'alert' : 'status'}>
              {message}
            </p>
          )}

          {activeSection === 'overview' && (
            <>
              <section className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Resumen de cuentas">
                <article className="grid min-h-32 grid-cols-[1fr_auto] content-start gap-x-3 gap-y-2 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5"><span className="self-center text-sm font-semibold text-gray-600">Total de cuentas</span><span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-sage text-brand-forest">♙</span><strong className="col-span-2 text-3xl font-extrabold text-brand-forest">{summary.total}</strong><small className="col-span-2 text-xs text-gray-500">Registradas en el sistema</small></article>
                <article className="grid min-h-32 grid-cols-[1fr_auto] content-start gap-x-3 gap-y-2 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5"><span className="self-center text-sm font-semibold text-gray-600">Cuentas activas</span><span className="grid h-9 w-9 place-items-center rounded-lg bg-green-50 text-green-800">✓</span><strong className="col-span-2 text-3xl font-extrabold text-brand-forest">{summary.active}</strong><small className="col-span-2 text-xs text-gray-500">Con acceso habilitado</small></article>
                <article className="grid min-h-32 grid-cols-[1fr_auto] content-start gap-x-3 gap-y-2 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5"><span className="self-center text-sm font-semibold text-gray-600">Cuentas inactivas</span><span className="grid h-9 w-9 place-items-center rounded-lg bg-amber-50 text-amber-800">◷</span><strong className="col-span-2 text-3xl font-extrabold text-brand-forest">{summary.inactive}</strong><small className="col-span-2 text-xs text-gray-500">Acceso suspendido</small></article>
                <article className="grid min-h-32 grid-cols-[1fr_auto] content-start gap-x-3 gap-y-2 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5"><span className="self-center text-sm font-semibold text-gray-600">Administradores</span><span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-sage text-brand-forest">◇</span><strong className="col-span-2 text-3xl font-extrabold text-brand-forest">{summary.administrators}</strong><small className="col-span-2 text-xs text-gray-500">Con control de gestión</small></article>
              </section>

              <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                <div className="flex items-center justify-between gap-4 border-b border-gray-100 px-5 py-4">
                  <div><h3 className="font-bold text-brand-forest">Cuentas recientes</h3><p className="mt-1 text-xs text-gray-500">Últimos registros disponibles</p></div>
                  <button type="button" className="text-sm font-bold text-brand-forest hover:underline" onClick={() => selectSection('users')}>Ver usuarios →</button>
                </div>
                {loading ? <p className="p-8 text-center text-sm text-gray-500">Cargando actividad…</p> : users.length === 0 ? <p className="p-8 text-center text-sm text-gray-500">Aún no hay cuentas registradas.</p> : (
                  <div className="px-5">
                    {[...users].slice(-5).reverse().map((user) => (
                      <div className="flex min-h-16 items-center gap-3 border-b border-gray-100 last:border-b-0" key={user.id}>
                        <span className={avatarClass}>{user.firstName.slice(0, 1).toUpperCase()}</span>
                        <span className="grid min-w-0 flex-1 gap-0.5"><strong className="truncate text-sm text-brand-ink">{user.firstName} {user.lastName}</strong><small className="truncate text-xs text-gray-500">{user.email}</small></span>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${user.active ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>{user.active ? 'Activo' : 'Inactivo'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {activeSection === 'users' && (
            <section aria-label="Administrar usuarios">
              <div className="mb-4 grid grid-cols-2 items-end gap-3 md:grid-cols-[minmax(0,1fr)_190px_190px]">
                <label className={`${labelClass} col-span-2 md:col-span-1`}>
                  <span>Buscar</span>
                  <input
                    className={inputClass}
                    type="search"
                    value={search}
                    onChange={(event) => { setSearch(event.target.value); setCurrentPage(1) }}
                    placeholder="Nombre, correo o teléfono"
                  />
                </label>
                <label className={labelClass}>
                  <span>Estado</span>
                  <select className={inputClass} value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setCurrentPage(1) }}>
                    <option value="all">Todos</option>
                    <option value="active">Activos</option>
                    <option value="inactive">Inactivos</option>
                  </select>
                </label>
                <label className={labelClass}>
                  <span>Rol</span>
                  <select className={inputClass} value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setCurrentPage(1) }}>
                    <option value="all">Todos los roles</option>
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>{roleLabel(role.id)}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="hidden overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm md:block">
                <table className="min-w-[900px]w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-gray-100 bg-gray-50 text-left text-xs font-extrabold uppercase tracking-wide text-gray-500"><th className="px-4 py-3" scope="col">Usuario</th><th className="px-4 py-3" scope="col">Contacto</th><th className="px-4 py-3" scope="col">Rol y permisos</th><th className="px-4 py-3" scope="col">Estado</th><th className="px-4 py-3" scope="col">Acciones</th></tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {loading ? (
                      <tr><td colSpan="5" className="p-8 text-center text-sm text-gray-500">Cargando usuarios…</td></tr>
                    ) : visibleUsers.length === 0 ? (
                      <tr><td colSpan="5" className="p-8 text-center text-sm text-gray-500">No se encontraron cuentas con esos filtros.</td></tr>
                    ) : visibleUsers.map((user) => {
                      return (
                        <tr className="transition hover:bg-gray-50/70" key={user.id}>
                          <td className="px-4 py-3">{renderUserIdentity(user)}</td>
                          <td className="px-4 py-3"><span className="block max-w-56 truncate text-sm text-gray-700">{user.email}</span><small className="mt-1 block text-xs text-gray-500">{user.phone}</small></td>
                          <td className="px-4 py-3"><span className="rounded-full bg-brand-sage px-2.5 py-1 text-xs font-bold text-brand-forest">{roleLabel(user.role)}</span></td>
                          <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${user.active ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>{user.active ? 'Activo' : 'Inactivo'}</span></td>
                          <td className="min-w-64 px-4 py-3">{renderUserActions(user)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-3 md:hidden">
                {loading ? <p className="rounded-xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">Cargando usuarios…</p> : visibleUsers.length === 0 ? <p className="rounded-xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">No se encontraron cuentas con esos filtros.</p> : visibleUsers.map((user) => (
                  <article className="grid gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm" key={user.id}>
                    <div className="flex items-center justify-between gap-2">
                      {renderUserIdentity(user)}
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${user.active ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>{user.active ? 'Activo' : 'Inactivo'}</span>
                    </div>
                    <div className="grid gap-1 border-y border-gray-100 py-3 text-sm">
                      <span className="break-all text-gray-700">{user.email}</span>
                      <span className="text-gray-500">{user.phone}</span>
                      <span className="mt-1 w-fit rounded-full bg-brand-sage px-2.5 py-1 text-xs font-bold text-brand-forest">{roleLabel(user.role)}</span>
                    </div>
                    {renderUserActions(user)}
                  </article>
                ))}
              </div>
              <div className="flex flex-col items-start justify-between gap-3 py-4 text-xs text-gray-500 sm:flex-row sm:items-center">
                <span>{filteredUsers.length === 0 ? '0 cuentas' : `${(safePage - 1) * pageSize + 1}–${Math.min(safePage * pageSize, filteredUsers.length)} de ${filteredUsers.length}`}</span>
                <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
                  <button className={subtleButtonClass} type="button" onClick={() => setCurrentPage(Math.max(1, safePage - 1))} disabled={safePage === 1}>Anterior</button>
                  <span>Página {safePage} de {pageCount}</span>
                  <button className={subtleButtonClass} type="button" onClick={() => setCurrentPage(Math.min(pageCount, safePage + 1))} disabled={safePage >= pageCount}>Siguiente</button>
                </div>
              </div>
            </section>
          )}

          {activeSection === 'roles' && (
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-2" aria-label="Roles y permisos">
              {canManageSuperadmin && (
                <div className="lg:col-span-2 flex justify-end">
                  <button type="button" className={primaryButtonClass} onClick={() => openRoleModal()}>
                    Crear rol
                  </button>
                </div>
              )}
              {roles.map((role) => (
                <article className="flex min-h-60 flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-sm" key={role.id}>
                  <div className="flex items-center justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-sage text-lg text-brand-forest" aria-hidden="true">{role.id === 'superadmin' ? '✦' : role.id === 'admin' ? '◇' : role.id === 'editor' ? '✎' : '♙'}</span>
                    <span className="text-xs font-semibold text-gray-500">{role.users} cuentas</span>
                  </div>
                  <h3 className="mb-1 mt-4 font-bold text-brand-forest">{roleLabel(role.id)}</h3>
                  <p className="text-sm leading-6 text-gray-600">{role.description}</p>
                  <div className="mt-3 rounded-lg bg-gray-50 p-3 text-xs leading-5 text-gray-600">
                    {role.id === 'superadmin'
                      ? 'Puede asignar todos los roles y administrar otras cuentas.'
                      : role.id === 'admin'
                        ? 'Puede gestionar cuentas y roles, excepto las restricciones de superadministrador.'
                        : role.id === 'editor'
                        ? 'Puede administrar servicios según los permisos que el administrador configure para cada empleado.'
                          : 'Cuenta estándar de cliente, sin acceso al panel administrativo.'}
                  </div>
                  <details className="mt-3 rounded-lg border border-brand-forest/10 px-3 py-2">
                    <summary className="cursor-pointer text-sm font-bold text-brand-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest">
                      Ver permisos efectivos
                    </summary>
                    <ul className="mt-2 grid gap-2 pl-5 text-sm leading-5 text-gray-600">
                      {(role.permissions || []).map((permission) => (
                        <li key={permission}>{permission}</li>
                      ))}
                    </ul>
                  </details>
                  <div className="mt-auto flex flex-wrap justify-between gap-2 pt-4">
                    <button type="button" className="text-sm font-bold text-brand-forest hover:underline" onClick={() => { setRoleFilter(role.id); setCurrentPage(1); selectSection('users') }}>
                      Ver cuentas con este rol →
                    </button>
                    {canManageSuperadmin && (
                      <div className="flex gap-2">
                        <button type="button" className={subtleButtonClass} onClick={() => openRoleModal(role)}>Editar</button>
                        {!['superadmin', 'admin', 'editor', 'user'].includes(role.id) && (
                          <button type="button" className={`${subtleButtonClass} border-red-200 text-red-800 hover:bg-red-50`} onClick={() => requestRoleDelete(role)}>Eliminar</button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              ))}
              <aside className="grid gap-1 rounded-xl border border-brand-border bg-brand-sage/50 p-4 text-sm text-gray-700 lg:col-span-2">
                <strong className="text-brand-forest">El servidor valida cada permiso.</strong>
                <span>Los cambios de rol, las restricciones de autoeliminación y la protección de superadministradores también se comprueban en la API.</span>
              </aside>
            </section>
          )}
          {activeSection === 'services' && (
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <ServiceManagement isAdmin reloadKey={serviceReloadKey} />
            </section>
          )}
          {activeSection === 'commerce' && <CommerceManagement />}
        </main>
      </div>

      {roleModalOpen && (
        <div className="fixed inset-0 z-[1200] grid place-items-center overflow-y-auto bg-brand-forest/55 p-4" role="dialog" aria-modal="true" aria-labelledby="role-modal-title">
          <form className="max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl sm:p-7" onSubmit={saveRole}>
            <div className="flex items-center justify-between gap-4">
              <h2 id="role-modal-title" className="text-xl font-bold text-brand-forest">{editingRole ? 'Editar rol' : 'Crear rol'}</h2>
              <button type="button" className="grid h-9 w-9 place-items-center rounded-lg border border-gray-200 text-xl text-gray-600 hover:bg-gray-50" onClick={() => setRoleModalOpen(false)} aria-label="Cerrar">×</button>
            </div>
            <div className="mt-5 grid gap-3">
              <label className={labelClass}>Identificador
                <input className={inputClass} value={roleForm.id} disabled={Boolean(editingRole)} maxLength={40} onChange={(event) => setRoleForm((current) => ({ ...current, id: event.target.value }))} placeholder="auditor" />
              </label>
              <label className={labelClass}>Nombre
                <input className={inputClass} value={roleForm.label} maxLength={80} onChange={(event) => setRoleForm((current) => ({ ...current, label: event.target.value }))} placeholder="Auditor" />
              </label>
              <label className={labelClass}>Descripción
                <textarea className={`${inputClass} min-h-20 resize-y`} value={roleForm.description} maxLength={300} onChange={(event) => setRoleForm((current) => ({ ...current, description: event.target.value }))} />
              </label>
              <label className={labelClass}>Permisos, uno por línea
                <textarea className={`${inputClass} min-h-28 resize-y`} value={roleForm.permissions} maxLength={3000} onChange={(event) => setRoleForm((current) => ({ ...current, permissions: event.target.value }))} placeholder={'Consultar información\nGenerar reportes'} />
              </label>
            </div>
            {roleError && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{roleError}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className="inline-flex min-h-10 items-center justify-center rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-bold text-gray-600" onClick={() => setRoleModalOpen(false)}>Cancelar</button>
              <button type="submit" className={primaryButtonClass} disabled={savingRole}>{savingRole ? 'Guardando…' : 'Guardar rol'}</button>
            </div>
          </form>
        </div>
      )}

      {resettingUser && (
        <div className="fixed inset-0 z-[1200] grid place-items-center overflow-y-auto bg-brand-forest/55 p-4" role="dialog" aria-modal="true" aria-labelledby="reset-password-title">
          <form className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl sm:p-7" onSubmit={savePasswordReset}>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="mb-1 text-[0.68rem] font-extrabold uppercase tracking-[0.1em] text-brand-moss">Recuperación sin correo</p>
                <h2 id="reset-password-title" className="text-xl font-bold text-brand-forest">Restablecer contraseña</h2>
              </div>
              <button type="button" className="grid h-9 w-9 place-items-center rounded-lg border border-gray-200 text-xl text-gray-600 hover:bg-gray-50" onClick={() => setResettingUser(null)} aria-label="Cerrar">×</button>
            </div>
            <p className="mt-3 text-sm text-gray-600">
              Asigna una nueva contraseña a {resettingUser.firstName} {resettingUser.lastName}. Entregasela directamente al usuario.
            </p>
            <div className="mt-5 grid gap-3">
              <label className={labelClass}>Nueva contraseña
                <input
                  className={inputClass}
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  value={resetPasswordForm.password}
                  onChange={(event) => setResetPasswordForm((current) => ({ ...current, password: event.target.value }))}
                />
              </label>
              <label className={labelClass}>Confirmar contraseña
                <input
                  className={inputClass}
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  value={resetPasswordForm.confirmation}
                  onChange={(event) => setResetPasswordForm((current) => ({ ...current, confirmation: event.target.value }))}
                />
              </label>
            </div>
            <ul className="mt-4 grid gap-1 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
              {passwordRequirements(resetPasswordForm.password).map((requirement) => (
                <li key={requirement.label} className={requirement.valid ? 'text-green-700' : ''}>
                  {requirement.valid ? '✓' : '○'} {requirement.label}
                </li>
              ))}
            </ul>
            {resetPasswordError && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{resetPasswordError}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className="inline-flex min-h-10 items-center justify-center rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-bold text-gray-600" onClick={() => setResettingUser(null)}>Cancelar</button>
              <button type="submit" className={primaryButtonClass} disabled={savingPassword}>{savingPassword ? 'Guardando…' : 'Restablecer contraseña'}</button>
            </div>
          </form>
        </div>
      )}

      {editingUser && editForm && (
        <div className="fixed inset-0 z-[1200] grid place-items-center overflow-y-auto bg-brand-forest/55 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-user-title">
          <form className="max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl sm:p-7" onSubmit={saveUser}>
            <div className="flex items-center justify-between gap-4">
              <div><p className="mb-1 text-[0.68rem] font-extrabold uppercase tracking-[0.1em] text-brand-moss">Gestión de cuentas</p><h2 id="edit-user-title" className="text-xl font-bold text-brand-forest">Editar usuario</h2></div>
              <button type="button" className="grid h-9 w-9 place-items-center rounded-lg border border-gray-200 text-xl text-gray-600 hover:bg-gray-50" onClick={() => { setEditingUser(null); setEditForm(null) }} aria-label="Cerrar">×</button>
            </div>
            <p className="mb-5 mt-3 text-sm text-gray-600">Actualiza los datos de {editingUser.firstName} {editingUser.lastName}.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className={labelClass}>Nombre<input className={inputClass} name="firstName" required minLength={2} maxLength={60} value={editForm.firstName} onChange={updateEditField} /></label>
              <label className={labelClass}>Apellido<input className={inputClass} name="lastName" required minLength={2} maxLength={60} value={editForm.lastName} onChange={updateEditField} /></label>
              <label className={labelClass}>Correo electrónico<input className={inputClass} name="email" type="email" required minLength={6} maxLength={254} value={editForm.email} onChange={updateEditField} /></label>
              <label className={labelClass}>Teléfono<input className={inputClass} name="phone" type="tel" required maxLength={22} value={editForm.phone} onChange={updateEditField} /></label>
              <label className={`${labelClass} sm:col-span-2`}>Rol y permisos
                <select className={inputClass} name="role" value={editForm.role} onChange={updateEditField} disabled={editingUser.id === currentUser.id}>
                  {roleOptions.map((role) => <option key={role.id} value={role.id}>{roleLabel(role.id)}</option>)}
                </select>
              </label>
            </div>
            {editForm.role === 'editor' && (
              <fieldset className="mt-4 rounded-lg border border-brand-forest/10 p-3">
                <legend className="px-1 text-sm font-bold text-brand-forest">Permisos de servicios para este empleado</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {SERVICE_PERMISSION_OPTIONS.map(({ id, label }) => (
                    <label className="flex items-center gap-2 text-sm text-gray-700" key={id}>
                      <input
                        type="checkbox"
                        checked={editForm.servicePermissions.includes(id)}
                        onChange={(event) => {
                          const checked = event.target.checked
                          setEditForm((current) => ({
                            ...current,
                            servicePermissions: checked
                              ? [...current.servicePermissions, id]
                              : current.servicePermissions.filter((permission) => permission !== id),
                          }))
                          setEditError('')
                        }}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {selectedEditRole && (
              <details className="mt-4 rounded-lg border border-brand-forest/10 px-3 py-2">
                <summary className="cursor-pointer text-sm font-bold text-brand-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest">
                  Permisos del rol seleccionado
                </summary>
                <ul className="mt-2 grid gap-2 pl-5 text-sm leading-5 text-gray-600">
                  {(selectedEditRole.permissions || []).map((permission) => (
                    <li key={permission}>{permission}</li>
                  ))}
                </ul>
              </details>
            )}
            {editError && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{editError}</p>}
            {editingUser.id === currentUser.id && <p className="mt-3 text-xs text-gray-500">No puedes cambiar tu propio rol desde esta cuenta.</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className="inline-flex min-h-10 items-center justify-center rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-50" onClick={() => { setEditingUser(null); setEditForm(null) }}>Cancelar</button>
              <button type="submit" className={primaryButtonClass} disabled={savingEdit}>{savingEdit ? 'Guardando…' : 'Guardar cambios'}</button>
            </div>
          </form>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(confirmation)}
        title={confirmation?.title}
        message={confirmation?.message}
        confirmLabel={confirmation?.confirmLabel}
        danger={confirmation?.danger}
        onConfirm={() => confirmation?.onConfirm()}
        onCancel={() => setConfirmation(null)}
      />
    </div>
  )
}

const AdminPanel = () => {
  const { user } = useAuth()
  return user?.role === 'editor' ? <EmployeeWorkspace /> : <AdminDashboard />
}

export default AdminPanel
