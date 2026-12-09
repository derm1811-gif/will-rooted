export const getPlanDiscount = (planType) => (
  planType === 'couple' ? 10 : planType === 'home' ? 30 : 0
)

export const getDiscountedUnitPrice = (priceCop, planType) => (
  Math.floor((priceCop * (100 - getPlanDiscount(planType)) + 50) / 100)
)

export const getPlanTotal = (priceCop, planType, quantity) => (
  getDiscountedUnitPrice(priceCop, planType) * quantity
)
