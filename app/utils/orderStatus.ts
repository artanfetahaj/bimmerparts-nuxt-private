import type { CustomerOrder } from '../services/orders'

export type StatusTone = 'wait' | 'busy' | 'done' | 'problem'

export const toneClass: Record<StatusTone, string> = {
  wait: 'bg-yellow-50 text-yellow-800',
  busy: 'bg-blue-50 text-blue-700',
  done: 'bg-green-50 text-green-700',
  problem: 'bg-red-50 text-red-700',
}

const ORDER_TONES: Record<string, StatusTone> = {
  new: 'busy',
  processing: 'busy',
  waiting_for_supplier: 'busy',
  backorder: 'busy',
  waiting_for_payment: 'wait',
  ready_for_pickup: 'done',
  shipped: 'busy',
  completed: 'done',
  cancelled: 'problem',
}

const PAYMENT_TONES: Record<string, StatusTone> = {
  pending: 'wait',
  paid: 'done',
  failed: 'problem',
  refunded: 'busy',
}

export const orderTone = (status: string): StatusTone => ORDER_TONES[status] ?? 'busy'
export const paymentTone = (status: string): StatusTone => PAYMENT_TONES[status] ?? 'wait'

const isPickup = (order: CustomerOrder) => order.shipping_method === 'store'

/** Translation key of the short status name. */
export const orderStatusKey = (status: string) => `orders.status.${status}`
export const paymentStatusKey = (status: string) => `orders.payment.${status}`

/** Translation key of the sentence that says what happens next. */
export function orderNextKey(order: CustomerOrder): string {
  if (order.status === 'waiting_for_payment' && order.payment_status === 'failed') return 'orders.next.paymentFailed'
  if (order.status === 'shipped' && order.tracking_links.length) return 'orders.next.shippedTracked'
  if (isPickup(order) && ['processing', 'waiting_for_supplier', 'backorder'].includes(order.status)) {
    return `orders.next.${order.status}Pickup`
  }
  return `orders.next.${order.status}`
}

export interface TimelineStep {
  key: string
  date: string | null
  state: 'done' | 'current' | 'todo'
}

/** The way of an order from placed to delivered (or picked up). Empty for a cancelled order. */
export function orderTimeline(order: CustomerOrder): TimelineStep[] {
  if (order.status === 'cancelled') return []

  const completed = order.status === 'completed'
  const sent = completed || ['shipped', 'ready_for_pickup'].includes(order.status)
  const paid = completed || ['paid', 'refunded'].includes(order.payment_status)

  const steps = [
    { key: 'orders.step.ordered', date: order.created_at, done: true },
    { key: 'orders.step.paid', date: order.paid_at, done: paid },
    { key: 'orders.step.processing', date: null, done: sent },
    { key: isPickup(order) ? 'orders.step.readyForPickup' : 'orders.step.shipped', date: order.shipped_at, done: sent },
    { key: isPickup(order) ? 'orders.step.pickedUp' : 'orders.step.delivered', date: order.delivered_at, done: completed },
  ]
  const current = steps.findIndex(step => !step.done)

  return steps.map((step, index) => ({
    key: step.key,
    date: step.done ? step.date : null,
    state: step.done ? 'done' : index === current ? 'current' : 'todo',
  }))
}
