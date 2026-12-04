export const isValidEmail = (value) =>
  value.length >= 6 &&
  value.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())

export const passwordRequirements = (password) => [
  { label: 'Entre 12 y 128 caracteres', valid: password.length >= 12 && password.length <= 128 },
  { label: 'Al menos una letra mayúscula', valid: /[A-Z]/.test(password) },
  { label: 'Al menos una letra minúscula', valid: /[a-z]/.test(password) },
  { label: 'Al menos un número', valid: /\d/.test(password) },
  { label: 'Al menos un carácter especial', valid: /[^A-Za-z0-9]/.test(password) },
]

export const isValidPassword = (password) =>
  passwordRequirements(password).every((requirement) => requirement.valid)
