export const getPlanDiscount = (planType) => (
  planType === 'couple' ? 10 : planType === 'home' ? 30 : 0
)

export const getPlanLabel = (planType) => (
  planType === 'individual' ? 'individual' : planType === 'couple' ? 'pareja' : 'hogar'
)

export const getPlanDiscountLabel = (planType) => {
  const discount = getPlanDiscount(planType)
  return discount ? `${discount}% de descuento` : 'Sin descuento'
}

export const getDiscountedUnitPrice = (priceCop, planType) => (
  Math.floor((priceCop * (100 - getPlanDiscount(planType)) + 50) / 100)
)

export const getPlanTotal = (priceCop, planType, quantity) => (
  getDiscountedUnitPrice(priceCop, planType) * quantity
)
