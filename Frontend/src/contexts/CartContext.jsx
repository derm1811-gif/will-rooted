import { useState } from 'react'
import { CartContext } from './cart-context'
import { getPlanTotal } from '../utils/servicePlans'

const STORAGE_KEY = 'wild-rooted-cart'
const readCart = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(saved)
      ? saved.filter((item) => (
        item
        && item.itemType === 'service'
        && Number.isInteger(item.itemId)
        && item.itemId > 0
        && typeof item.name === 'string'
        && Number.isFinite(item.priceCop)
        && item.priceCop > 0
        && ['individual', 'couple', 'home'].includes(item.planType)
        && Number.isInteger(item.quantity)
        && (item.planType === 'individual'
          ? item.quantity === 1
          : item.planType === 'couple'
            ? item.quantity === 2
            : item.quantity >= 3 && item.quantity <= 6)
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
        (entry) => entry.itemId === item.itemId && entry.planType === item.planType,
      )
      if (existing) {
        return current.map((entry) => (
          entry === existing
            ? { ...item }
            : entry
        ))
      }
      return [...current, item]
    })
  }

  const removeItem = (itemType, itemId, planType) => {
    updateItems((current) => current.filter(
      (entry) => !(
        entry.itemType === itemType
        && entry.itemId === itemId
        && entry.planType === planType
      ),
    ))
  }

  const clearCart = () => {
    localStorage.removeItem(STORAGE_KEY)
    setItems([])
  }

  const value = {
    items,
    addItem,
    removeItem,
    clearCart,
    count: items.reduce((total, item) => total + item.quantity, 0),
    subtotal: items.reduce(
      (total, item) => total + getPlanTotal(item.priceCop, item.planType, item.quantity),
      0,
    ),
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}
