import { useState } from 'react'
import { CartContext } from './cart-context'

const STORAGE_KEY = 'wild-rooted-cart'
const readCart = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(saved)
      ? saved.filter((item) => (
        item
        && ['product', 'service'].includes(item.itemType)
        && Number.isInteger(item.itemId)
        && item.itemId > 0
        && typeof item.name === 'string'
        && Number.isFinite(item.priceCop)
        && item.priceCop > 0
        && Number.isInteger(item.quantity)
        && item.quantity > 0
      ))
      : []
  } catch {
    return []
  }
}

export const CartProvider = ({ children }) => {
  const [items, setItems] = useState(readCart)

  const updateItems = (updater) => {
    setItems((current) => {
      const next = updater(current)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }

  const addItem = (item) => {
    updateItems((current) => {
      const existing = current.find(
        (entry) => entry.itemType === item.itemType && entry.itemId === item.itemId,
      )
      if (existing) {
        return current.map((entry) => (
          entry === existing
            ? { ...entry, quantity: Math.min(entry.quantity + 1, 100) }
            : entry
        ))
      }
      return [...current, { ...item, quantity: 1 }]
    })
  }

  const setQuantity = (itemType, itemId, quantity) => {
    updateItems((current) => quantity < 1
      ? current.filter((entry) => !(entry.itemType === itemType && entry.itemId === itemId))
      : current.map((entry) => (
        entry.itemType === itemType && entry.itemId === itemId
          ? { ...entry, quantity: Math.min(quantity, 100) }
          : entry
      )))
  }

  const removeItem = (itemType, itemId) => {
    updateItems((current) => current.filter(
      (entry) => !(entry.itemType === itemType && entry.itemId === itemId),
    ))
  }

  const clearCart = () => {
    localStorage.removeItem(STORAGE_KEY)
    setItems([])
  }

  const value = {
    items,
    addItem,
    setQuantity,
    removeItem,
    clearCart,
    count: items.reduce((total, item) => total + item.quantity, 0),
    subtotal: items.reduce((total, item) => total + item.priceCop * item.quantity, 0),
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}
