import api from './api'

export interface CustomerOrderItem {
  product_name: string
  product_sku?: string | null
  unit_price: number | string
  quantity: number
  total_price: number | string
  selected_options?: Record<string, string> | null
  product: { id: string; slug: string | null; image: string | null } | null
}

export interface TrackingLink {
  carrier: string
  carrier_label: string
  code: string
  url: string | null
}

export interface CustomerOrder {
  id: string
  order_number: string
  status: string
  payment_status: string
  payment_method: string | null
  shipping_method: string | null
  shipping_address: string | null
  billing_address: string | null
  subtotal: number | string
  tax_amount: number | string
  shipping_cost: number | string
  total_amount: number | string
  created_at: string | null
  paid_at: string | null
  shipped_at: string | null
  delivered_at: string | null
  has_invoice: boolean
  tracking_links: TrackingLink[]
  order_items: CustomerOrderItem[]
}

export type OrderFilter = 'all' | 'open' | 'shipped' | 'completed' | 'cancelled'

export interface CustomerOrderPage {
  orders: CustomerOrder[]
  currentPage: number
  lastPage: number
  /** Without a confirmed address, orders placed without an account are not listed */
  emailVerified: boolean
}

export interface CreateOrderPayload {
  customer_name: string
  customer_email: string
  customer_phone?: string
  shipping_address: string
  billing_address?: string
  address_street?: string
  address_house_number?: string
  address_house_number_addition?: string | null
  address_postcode?: string
  address_city?: string
  address_country_code?: string
  /** Mollie payment method: ideal | creditcard | bancontact */
  payment_method: string
  shipping_method?: string
  installation_requested?: boolean
  items: { product_id: string; quantity: number; install?: boolean; attributes?: Record<string, string> }[]
}

export interface CreateOrderResponse {
  order_number: string
  order_access_token: string
}

export interface PaymentMethodOption {
  /** Mollie method id */
  id: string
  label: string
  hint?: string | null
  image?: string | null
}

export interface ShippingQuote {
  /** false when we do not ship to that country under our carrier contract */
  supported: boolean
  /** Including VAT; null when not supported */
  shipping_cost: number | null
}

export interface InitiatePaymentResponse {
  checkout_url: string
  payment_id: string
}

class OrdersService {
  async list(params: { page?: number; filter?: OrderFilter; search?: string } = {}): Promise<CustomerOrderPage> {
    const res = await api.get('/customer/orders', {
      params: {
        page: params.page || 1,
        filter: params.filter && params.filter !== 'all' ? params.filter : undefined,
        search: params.search || undefined,
      },
    })
    return {
      orders: res.data?.data || [],
      currentPage: res.data?.pagination?.current_page || 1,
      lastPage: res.data?.pagination?.last_page || 1,
      emailVerified: res.data?.email_verified !== false,
    }
  }

  async createOrder(payload: CreateOrderPayload): Promise<CreateOrderResponse> {
    const res = await api.post('/orders', payload)
    return res.data?.data || res.data || { order_number: '', order_access_token: '' }
  }

  /** What sending these items to a country costs. The order is priced again on the server. */
  async getShippingQuote(
    country: string,
    items: { product_id: string; quantity: number; install?: boolean }[],
  ): Promise<ShippingQuote> {
    const res = await api.post('/shipping-quote', { country, items })
    const data = res.data?.data
    return {
      supported: data?.supported !== false,
      shipping_cost: data?.shipping_cost === null || data?.shipping_cost === undefined ? null : Number(data.shipping_cost),
    }
  }

  /** The methods enabled for the shop that can pay this amount. */
  async getPaymentMethods(amount: number): Promise<PaymentMethodOption[]> {
    const res = await api.get('/payment-methods', { params: { amount: amount.toFixed(2) } })
    return res.data?.data || []
  }

  /** Without a method the API uses the one chosen for the order, which is what "pay again" needs. */
  async initiatePayment(orderNumber: string, orderToken: string, method?: string): Promise<InitiatePaymentResponse> {
    const res = await api.post(
      `/orders/${orderNumber}/payment`,
      { method },
      { headers: { 'X-Order-Token': orderToken } },
    )
    return res.data?.data || res.data || { checkout_url: '', payment_id: '' }
  }

  async getPaymentStatus(orderNumber: string, orderToken?: string): Promise<{ payment_status: string; order_status: string; payment_method?: string }> {
    const headers: Record<string, string> = {}
    if (orderToken) headers['X-Order-Token'] = orderToken
    const res = await api.get(`/orders/${orderNumber}/payment/status`, { headers })
    return res.data || { payment_status: 'pending', order_status: 'pending' }
  }

  async getDetail(orderNumber: string): Promise<CustomerOrder> {
    const res = await api.get(`/customer/orders/${orderNumber}`)
    return res.data?.data || null
  }

  async downloadInvoice(orderNumber: string): Promise<void> {
    const res = await api.get(`/customer/orders/${orderNumber}/invoice/download`, { responseType: 'blob' })
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `factuur_${orderNumber}.pdf`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }
}

export default new OrdersService()
