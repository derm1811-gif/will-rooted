export const SERVICE_PERMISSION_OPTIONS = [
  { id: 'view', label: 'Ver servicios' },
  { id: 'create', label: 'Crear servicios' },
  { id: 'edit', label: 'Editar servicios' },
  { id: 'delete', label: 'Eliminar servicios' },
]

export const DEFAULT_SERVICE_PERMISSIONS = SERVICE_PERMISSION_OPTIONS.map(({ id }) => id)
