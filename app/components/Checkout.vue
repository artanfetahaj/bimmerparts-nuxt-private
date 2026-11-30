<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { CircleCheck, Package, Store } from 'lucide-vue-next'
import { useCart } from '../stores/cart'
import { useLocale } from '../stores/locale'
import SiteFooter from './SiteFooter.vue'
import ordersService from '../services/orders'
import type { CreateOrderPayload, PaymentMethodOption } from '../services/orders'
import authService from '../services/auth'
import { autocompleteAddress } from '../services/geocode'

const router = useRouter()

const { cartItems, totalPrice, removeFromCart, updateQuantity } = useCart()
const { t } = useLocale()

const productLink = (item: { slug?: string }) => (item.slug ? `/producten/${item.slug}` : '/producten')

// Form data
const formData = ref({
  firstName: '',
  lastName: '',
  company: '',
  city: '',
  address: '',
  address2: '',
  houseNumber: '',
  postCode: '',
  country: 'Netherlands',
  email: '',
  phone: '',
})

// ─── Address autocomplete ─────────────────────────────────────────────────────
const isGeocoding = ref(false)
// Street, city and country only show when the lookup cannot fill them (or the customer wants to change them)
const showManualAddress = ref(false)
const showCompany = ref(false)

async function onAddressLookup() {
  if (!formData.value.postCode || !formData.value.houseNumber) return

  isGeocoding.value = true
  try {
    const result = await autocompleteAddress({
      postcode: formData.value.postCode,
      house_number: formData.value.houseNumber,
    })

    if (result) {
      formData.value.address = result.street
      formData.value.city = result.city
      formData.value.country = result.country
      validationErrors.value.address = ''
      validationErrors.value.city = ''
      validationErrors.value.country = ''
    } else {
      showManualAddress.value = true
    }
  } catch (e) {
    console.error('[Checkout] Address lookup failed:', e)
    showManualAddress.value = true
  } finally {
    isGeocoding.value = false
  }
}

// Load customer profile data if authenticated
const loadCustomerData = async () => {
  if (!authService.isAuthenticated()) {
    return
  }

  try {
    const profile = await authService.getProfile()
    
    // Only fill in fields that have values (don't overwrite with empty/null)
    if (profile.first_name) formData.value.firstName = profile.first_name
    if (profile.last_name) formData.value.lastName = profile.last_name
    if (profile.email) formData.value.email = profile.email
    if (profile.phone) formData.value.phone = profile.phone
    if (profile.address) formData.value.address = profile.address
    if (profile.city) formData.value.city = profile.city
    if (profile.zip_code) formData.value.postCode = profile.zip_code
    if (profile.country) formData.value.country = profile.country
    // Note: company and address2 are not in customer profile, so they remain empty
  } catch (error) {
    console.error('Failed to load customer profile:', error)
    // Don't show error to user, just silently fail - they can still fill form manually
  }
}

// Load customer data when component mounts
onMounted(() => {
  loadCustomerData()
})

// Shipping and payment methods
const selectedShippingMethod = ref<'store' | 'post'>('post')
const shippingOptions = [
  { id: 'post', label: 'checkout.viaPost', icon: Package },
  { id: 'store', label: 'checkout.atOurStore', icon: Store },
] as const
const selectedPaymentMethod = ref('ideal')
const acceptTerms = ref(false)
// Off by default: a paid extra (EUR 20 reservation fee) must be chosen explicitly, never pre-selected.
const installationRequested = ref(false)

// Per-item installation opt-out map (true = install this item, false = ship it)
const itemInstallMap = ref<Record<string, boolean>>({})

// When installation is toggled on, reset all items to "install"
watch(installationRequested, (val) => {
  if (val) {
    cartItems.value.forEach(item => {
      itemInstallMap.value[item.id] = true
    })
  }
})

// Initialise map when cart loads
watch(() => cartItems.value, (items) => {
  items.forEach(item => {
    if (!(item.id in itemInstallMap.value)) {
      itemInstallMap.value[item.id] = true
    }
  })
}, { immediate: true })

const itemsBeingInstalled = computed(() =>
  installationRequested.value
    ? cartItems.value.filter(item => itemInstallMap.value[item.id] !== false)
    : []
)

const itemsNeedingShipping = computed(() =>
  installationRequested.value
    ? cartItems.value.filter(item => itemInstallMap.value[item.id] === false)
    : cartItems.value
)

const needsShipping = computed(() => itemsNeedingShipping.value.length > 0)
const reservationFee = computed(() => itemsBeingInstalled.value.length > 0 ? 20 : 0)

const showTermsError = ref(false)

// Validation state
const validationErrors = ref<Record<string, string>>({})
const isSubmitting = ref(false)
const orderError = ref('')

// Required fields
const requiredFields = ['firstName', 'lastName', 'city', 'address', 'postCode', 'country', 'email', 'phone']

const countries = [
  { value: 'Netherlands',     label: 'Nederland' },
  { value: 'Belgium',         label: 'België' },
  { value: 'Germany',         label: 'Duitsland' },
  { value: 'France',          label: 'Frankrijk' },
  { value: 'Luxembourg',      label:  'Luxemburg' },
  { value: 'United Kingdom',  label:  'Verenigd Koninkrijk' },
  { value: 'Austria',         label: 'Oostenrijk' },
  { value: 'Switzerland',     label: 'Zwitserland' },
  { value: 'Spain',           label: 'Spanje' },
  { value: 'Italy',           label: 'Italië' },
  { value: 'Portugal',        label: 'Portugal' },
  { value: 'Denmark',         label: 'Denemarken' },
  { value: 'Sweden',          label: 'Zweden' },
  { value: 'Norway',          label: 'Noorwegen' },
  { value: 'Finland',         label: 'Finland' },
  { value: 'Poland',          label: 'Polen' },
  { value: 'United States',   label: 'Verenigde Staten' },
  { value: 'Other',           label: 'Overig' },
]

// Computed values
const subtotal = computed(() => totalPrice.value)
// Shipping depends on the country and the weight, so the API works it out. The order is priced again on the server.
const shippingQuote = ref<{ loading: boolean; supported: boolean; cost: number | null; failed: boolean }>({
  loading: false, supported: true, cost: null, failed: false,
})
const sendsByPost = computed(() => needsShipping.value && selectedShippingMethod.value === 'post')
const countryNotServed = computed(() => sendsByPost.value && !shippingQuote.value.supported)
// No order while the amount is unknown or cannot be shipped
const shippingBlocked = computed(() =>
  sendsByPost.value && (shippingQuote.value.loading || shippingQuote.value.failed || countryNotServed.value || shippingQuote.value.cost === null),
)
const countryLabel = computed(() => countries.find(c => c.value === formData.value.country)?.label || formData.value.country)
const deliveryFee = computed(() => (sendsByPost.value ? shippingQuote.value.cost ?? 0 : 0))

let quoteTimer: ReturnType<typeof setTimeout> | undefined
let quoteSeq = 0
const refreshShippingQuote = async () => {
  if (!sendsByPost.value || !formData.value.country || cartItems.value.length === 0) {
    shippingQuote.value = { loading: false, supported: true, cost: null, failed: false }
    return
  }
  const seq = ++quoteSeq
  shippingQuote.value = { ...shippingQuote.value, loading: true, failed: false }
  try {
    const q = await ordersService.getShippingQuote(
      formData.value.country,
      cartItems.value.map(ci => ({
        product_id: ci.product_id,
        quantity: ci.quantity,
        ...(installationRequested.value ? { install: itemInstallMap.value[ci.id] !== false } : {}),
      })),
    )
    if (seq !== quoteSeq) return
    shippingQuote.value = { loading: false, supported: q.supported, cost: q.shipping_cost, failed: false }
  } catch {
    if (seq !== quoteSeq) return
    shippingQuote.value = { loading: false, supported: true, cost: null, failed: true }
  }
}
watch(
  [
    () => formData.value.country,
    () => cartItems.value.map(ci => `${ci.product_id}:${ci.quantity}`).join(','),
    installationRequested,
    () => JSON.stringify(itemInstallMap.value),
    selectedShippingMethod,
  ],
  () => {
    if (typeof window === 'undefined') return
    clearTimeout(quoteTimer)
    quoteTimer = setTimeout(refreshShippingQuote, 250)
  },
  { immediate: true },
)
// Prices include VAT: this is the part of the item prices that is VAT, it is not added to the total
const btwAmount = computed(() => subtotal.value - subtotal.value / 1.21)
const orderTotal = computed(() => subtotal.value + deliveryFee.value + reservationFee.value)

// Which methods can be offered depends on what is enabled at Mollie and on the amount. If that list cannot be
// fetched, the checkout offers the basic methods so ordering keeps working.
// Official logo as Mollie serves it
const IDEAL_WERO_LOGO = 'https://www.mollie.com/external/icons/payment-methods/ideal.svg'
const FALLBACK_METHODS: PaymentMethodOption[] = [
  { id: 'ideal', label: 'iDEAL | Wero', image: IDEAL_WERO_LOGO },
  { id: 'creditcard', label: 'Creditcard / debitcard' },
  { id: 'bancontact', label: 'Bancontact' },
]
const paymentMethods = ref<PaymentMethodOption[]>(FALLBACK_METHODS)

// Apple Pay only works on Apple devices that have it set up; asking throws on an insecure page. During local
// development (http://localhost) it is always listed, so the checkout can be looked at; production builds do the check.
const canUseApplePay = () => {
  if (import.meta.dev) return true
  try {
    return !!(window as any).ApplePaySession?.canMakePayments()
  } catch {
    return false
  }
}

watch(orderTotal, async (total) => {
  if (total <= 0) return
  try {
    const methods = (await ordersService.getPaymentMethods(total))
      .filter(method => method.id !== 'applepay' || canUseApplePay())
    if (total !== orderTotal.value) return // a newer amount is already being asked
    paymentMethods.value = methods.length > 0 ? methods : FALLBACK_METHODS
  } catch {
    paymentMethods.value = FALLBACK_METHODS
  }
  if (!paymentMethods.value.some(method => method.id === selectedPaymentMethod.value)) {
    selectedPaymentMethod.value = paymentMethods.value[0]!.id
  }
}, { immediate: true })

// Watch for empty cart and redirect to products
// Guard: don't redirect when we just completed an order
const isOrderComplete = ref(false)
watch(() => cartItems.value.length, (newLength, oldLength) => {
  if (isOrderComplete.value) return
  if (newLength === 0 && oldLength !== undefined && oldLength > 0) {
    router.push('/producten')
  }
})

// Navigation handlers
const handleNavigateToProducts = () => router.push('/producten')
const handleNavigateToProduct  = (productId: string) => router.push(`/producten/${productId}`)
const handleNavigateToAbout    = () => router.push('/over-ons')
const handleNavigateToContact  = () => router.push('/contact')
const handleNavigateToWishlist = () => router.push('/wishlist')
const handleNavigateToAccount  = () => router.push('/account')

  // Validation function
const validateForm = () => {
  const errors: Record<string, string> = {}
  
  requiredFields.forEach(field => {
    const value = formData.value[field as keyof typeof formData.value]
    if (!value || value.trim() === '') {
      errors[field] = t('checkout.fieldRequired')
    }
  })
  
  // Email validation
  if (formData.value.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.value.email)) {
    errors.email = t('checkout.validEmail')
  }

  validationErrors.value = errors
  if (errors.address || errors.city || errors.country) showManualAddress.value = true
  return Object.keys(errors).length === 0
}

const handleOrderNow = async () => {
  if (!validateForm()) return
  if (shippingBlocked.value) return

  if (!acceptTerms.value) {
    showTermsError.value = true
    return
  }

  showTermsError.value = false
  orderError.value = ''
  isSubmitting.value = true

  // The chosen options go along; the API prices them from the product
  const itemsPayload: CreateOrderPayload['items'] = cartItems.value.map(ci => ({
    product_id: ci.product_id,
    quantity: ci.quantity,
    ...(ci.attributes && Object.keys(ci.attributes).length > 0 ? { attributes: ci.attributes } : {}),
    ...(installationRequested.value ? { install: itemInstallMap.value[ci.id] !== false } : {}),
  }))

  const customerEmail = authService.isAuthenticated()
    ? (authService.getCurrentCustomer()?.email || formData.value.email)
    : formData.value.email

  const addressStr = `${formData.value.address} ${formData.value.houseNumber}, ${formData.value.postCode} ${formData.value.city}, ${formData.value.country}`

  try {
    const result = await ordersService.createOrder({
      customer_name: `${formData.value.firstName} ${formData.value.lastName}`.trim(),
      customer_email: customerEmail,
      customer_phone: formData.value.phone,
      shipping_address: addressStr,
      billing_address: addressStr,
      address_street: formData.value.address,
      address_house_number: formData.value.houseNumber,
      address_house_number_addition: formData.value.address2 || null,
      address_postcode: formData.value.postCode,
      address_city: formData.value.city,
      address_country_code: formData.value.country,
      payment_method: selectedPaymentMethod.value,
      shipping_method: selectedShippingMethod.value,
      installation_requested: installationRequested.value,
      items: itemsPayload,
    })

    // Store order access token keyed by order number (needed by thank-you page to poll status)
    sessionStorage.setItem(`order_token_${result.order_number}`, result.order_access_token)

    // Step 2: initiate Mollie payment and get checkout URL
    const payment = await ordersService.initiatePayment(
      result.order_number,
      result.order_access_token,
      selectedPaymentMethod.value,
    )

    if (!payment.checkout_url) {
      orderError.value = 'Payment provider did not return a checkout URL. Please try again.'
      isSubmitting.value = false
      return
    }

    // The cart is cleared by the return page once the payment succeeded, so a failed payment keeps it
    isOrderComplete.value = true
    window.location.href = payment.checkout_url
  } catch (e: any) {
    const data = e?.response?.data || e
    if (e?.response?.status === 429) {
      const retryMsg = data?.retry_after ? ` Probeer het over ${data.retry_after} seconden opnieuw.` : ''
      orderError.value = data?.message || `Te veel pogingen. Probeer het over een paar minuten opnieuw.${retryMsg}`
    } else {
      orderError.value = data?.message || e?.message || 'Failed to place order. Please try again.'
    }
    isSubmitting.value = false
  }
}

</script>

<template>
  <div class="min-h-screen bg-gray-50">
    <!-- Main Content -->
    <div class="container mx-auto px-4 md:px-6 py-8">
      <!-- Page title, with the way back next to it: the page has no menu -->
      <div class="mb-8 flex flex-wrap items-center justify-between gap-x-3 gap-y-3">
        <h1 class="text-2xl sm:text-3xl font-bold text-gray-900">{{ t('checkout.title') }}</h1>
        <NuxtLink
          to="/winkelwagen"
          class="ml-auto inline-flex items-center gap-1.5 sm:gap-2 rounded-lg border border-gray-300 bg-white px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-gray-700 hover:border-orange-500 hover:text-orange-500 transition-colors"
        >
          <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-4 h-4 shrink-0">
            <path d="M19 12H5M12 19l-7-7 7-7"/>
          </svg>
          {{ t('checkout.backToCart') }}
        </NuxtLink>
      </div>

      <!-- Checkout Content -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <!-- Left Column: Secure Checkout & Your Cart -->
        <div class="space-y-8">
          <!-- Secure Checkout Form -->
          <div class="py-6 lg:pr-6">
            <h3 class="text-xl font-bold text-gray-900 mb-6">{{ t('checkout.secure') }}</h3>
            
            <form class="space-y-6">
              <!-- Row 1: First name | Last name -->
              <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div>
                  <label class="block text-sm font-medium text-gray-500 mb-2">
                    {{ t('checkout.firstName') }} <span class="text-red-500">*</span>
                  </label>
                  <input
                    v-model="formData.firstName"
                    @input="validationErrors.firstName = ''"
                    type="text"
                    :placeholder="t('checkout.enterFirstName')"
                    class="w-full text-base text-gray-900 border-0 border-b border-gray-300 pb-2 focus:outline-none focus:border-orange-500 bg-transparent"
                    :class="validationErrors.firstName ? 'border-red-500' : ''"
                  />
                  <p v-if="validationErrors.firstName" class="text-red-500 text-sm mt-1">{{ validationErrors.firstName }}</p>
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-500 mb-2">
                    {{ t('checkout.lastName') }} <span class="text-red-500">*</span>
                  </label>
                  <input
                    v-model="formData.lastName"
                    @input="validationErrors.lastName = ''"
                    type="text"
                    :placeholder="t('checkout.enterLastName')"
                    class="w-full text-base text-gray-900 border-0 border-b border-gray-300 pb-2 focus:outline-none focus:border-orange-500 bg-transparent"
                    :class="validationErrors.lastName ? 'border-red-500' : ''"
                  />
                  <p v-if="validationErrors.lastName" class="text-red-500 text-sm mt-1">{{ validationErrors.lastName }}</p>
                </div>
              </div>

              <!-- Row 2: Company (optional, behind a link) -->
              <div v-if="showCompany || formData.company" class="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div>
                  <label class="block text-sm font-medium text-gray-500 mb-2">{{ t('checkout.company') }}</label>
                  <input
                    v-model="formData.company"
                    type="text"
                    :placeholder="t('checkout.enterCompany')"
                    class="w-full text-base text-gray-900 border-0 border-b border-gray-300 pb-2 focus:outline-none focus:border-orange-500 bg-transparent"
                  />
                </div>
              </div>
              <div v-else>
                <button type="button" class="p-0 text-sm font-semibold text-orange-900 underline decoration-orange-500 decoration-2 underline-offset-4 transition-colors hover:decoration-orange-700" @click="showCompany = true">
                  Bestellen op bedrijfsnaam
                </button>
              </div>

              <!-- Row 3: Postcode | House number | Addition (postcode + number share a row on mobile) -->
              <div class="grid grid-cols-2 md:grid-cols-3 gap-x-5 gap-y-6 md:gap-8">
                <div>
                  <label class="block text-sm font-medium text-gray-500 mb-2">
                    {{ t('checkout.postCode') }} <span class="text-red-500">*</span>
                  </label>
                  <input
                    v-model="formData.postCode"
                    @input="validationErrors.postCode = ''"
                    @change="onAddressLookup"
                    type="text"
                    :placeholder="t('checkout.enterPostCode')"
                    class="w-full text-base text-gray-900 border-0 border-b border-gray-300 pb-2 focus:outline-none focus:border-orange-500 bg-transparent"
                    :class="validationErrors.postCode ? 'border-red-500' : ''"
                  />
                  <p v-if="validationErrors.postCode" class="text-red-500 text-sm mt-1">{{ validationErrors.postCode }}</p>
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-500 mb-2">
                    Huisnummer <span class="text-red-500">*</span>
                  </label>
                  <input
                    v-model="formData.houseNumber"
                    @change="onAddressLookup"
                    type="text"
                    placeholder="10"
                    class="w-full text-base text-gray-900 border-0 border-b border-gray-300 pb-2 focus:outline-none focus:border-orange-500 bg-transparent"
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-500 mb-2">{{ t('checkout.toevoeging') }}</label>
                  <input
                    v-model="formData.address2"
                    type="text"
                    :placeholder="t('checkout.enterAddress2')"
                    class="w-full text-base text-gray-900 border-0 border-b border-gray-300 pb-2 focus:outline-none focus:border-orange-500 bg-transparent"
                  />
                </div>
              </div>

              <!-- Address summary (filled from postcode + house number) -->
              <div v-if="!showManualAddress && formData.address && formData.city" class="flex items-baseline justify-between gap-4 border-b border-gray-300 pb-2">
                <p class="text-base text-gray-900">
                  {{ formData.address }} {{ formData.houseNumber }}{{ formData.address2 ? ' ' + formData.address2 : '' }}, {{ formData.postCode }} {{ formData.city }}
                </p>
                <button type="button" class="shrink-0 text-sm text-gray-500 underline decoration-gray-300 underline-offset-4 hover:text-gray-900" @click="showManualAddress = true">Wijzig</button>
              </div>
              <div v-else-if="!showManualAddress" class="flex flex-col items-start gap-2">
                <p class="text-sm text-gray-500">
                  {{ isGeocoding ? 'Adres ophalen...' : 'Straat en plaats vullen we in op basis van postcode en huisnummer.' }}
                </p>
                <button type="button" class="p-0 text-sm font-semibold text-orange-900 underline decoration-orange-500 decoration-2 underline-offset-4 transition-colors hover:decoration-orange-700" @click="showManualAddress = true">
                  Adres of land zelf invullen
                </button>
              </div>

              <template v-if="showManualAddress">
              <!-- Row 4: Street (auto-filled) | City (auto-filled) -->
                <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div class="relative">
                    <label class="block text-sm font-medium text-gray-500 mb-2">
                      {{ t('checkout.address') }} <span class="text-red-500">*</span>
                    </label>
                    <input
                      v-model="formData.address"
                      @input="validationErrors.address = ''"
                      type="text"
                      :placeholder="isGeocoding ? 'Ophalen...' : t('checkout.enterAddress')"
                      :disabled="isGeocoding"
                      class="w-full text-base text-gray-900 border-0 border-b border-gray-300 pb-2 focus:outline-none focus:border-orange-500 bg-transparent disabled:opacity-50"
                      :class="validationErrors.address ? 'border-red-500' : ''"
                    />
                    <p v-if="validationErrors.address" class="text-red-500 text-sm mt-1">{{ validationErrors.address }}</p>
                  </div>
                  <div>
                    <label class="block text-sm font-medium text-gray-500 mb-2">
                      {{ t('checkout.city') }} <span class="text-red-500">*</span>
                    </label>
                    <input
                      v-model="formData.city"
                      @input="validationErrors.city = ''"
                      type="text"
                      :placeholder="isGeocoding ? 'Ophalen...' : t('checkout.enterCity')"
                      :disabled="isGeocoding"
                      class="w-full text-base text-gray-900 border-0 border-b border-gray-300 pb-2 focus:outline-none focus:border-orange-500 bg-transparent disabled:opacity-50"
                      :class="validationErrors.city ? 'border-red-500' : ''"
                    />
                    <p v-if="validationErrors.city" class="text-red-500 text-sm mt-1">{{ validationErrors.city }}</p>
                  </div>
                </div>
  
                <!-- Row 5: Country -->
                <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div>
                    <label class="block text-sm font-medium text-gray-500 mb-2">
                      {{ t('checkout.country') }} <span class="text-red-500">*</span>
                    </label>
                    <select
                      v-model="formData.country"
                      @change="validationErrors.country = ''"
                      class="w-full text-base text-gray-900 border-0 border-b border-gray-300 pb-2 focus:outline-none focus:border-orange-500 bg-transparent appearance-none cursor-pointer"
                      :class="validationErrors.country ? 'border-red-500' : ''"
                    >
                      <option value="" disabled>{{ t('checkout.selectCountry') }}</option>
                      <option v-for="c in countries" :key="c.value" :value="c.value">{{ c.label }}</option>
                    </select>
                    <p v-if="validationErrors.country" class="text-red-500 text-sm mt-1">{{ validationErrors.country }}</p>
                  </div>
                </div>
              </template>

              <!-- Row 5: Email | Phone -->
              <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div>
                  <label class="block text-sm font-medium text-gray-500 mb-2">
                    {{ t('checkout.email') }} <span class="text-red-500">*</span>
                  </label>
                  <input
                    v-model="formData.email"
                    @input="validationErrors.email = ''"
                    type="email"
                    :placeholder="t('checkout.enterEmail')"
                    class="w-full text-base text-gray-900 border-0 border-b border-gray-300 pb-2 focus:outline-none focus:border-orange-500 bg-transparent"
                    :class="validationErrors.email ? 'border-red-500' : ''"
                  />
                  <p v-if="validationErrors.email" class="text-red-500 text-sm mt-1">{{ validationErrors.email }}</p>
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-500 mb-2">
                    {{ t('checkout.phone') }} <span class="text-red-500">*</span>
                  </label>
                  <input
                    v-model="formData.phone"
                    @input="validationErrors.phone = ''"
                    type="tel"
                    :placeholder="t('checkout.enterPhone')"
                    class="w-full text-base text-gray-900 border-0 border-b border-gray-300 pb-2 focus:outline-none focus:border-orange-500 bg-transparent"
                    :class="validationErrors.phone ? 'border-red-500' : ''"
                  />
                  <p v-if="validationErrors.phone" class="text-red-500 text-sm mt-1">{{ validationErrors.phone }}</p>
                </div>
              </div>
            </form>
          </div>

          <!-- Your Cart -->
          <div class="py-6 lg:pr-6">
            <h3 class="text-xl font-bold text-gray-900 mb-6">{{ t('checkout.yourCart') }}</h3>
            
            <div class="space-y-4">
              <div 
                v-for="item in cartItems" 
                :key="item.id"
                class="flex items-start space-x-4 p-4 bg-white border border-gray-200 rounded-lg relative"
              >
                <!-- Remove button -->
                <button 
                  @click="removeFromCart(item.id)"
                  class="absolute top-3 right-3 w-5 h-5 flex items-center justify-center text-gray-500 hover:text-red-500"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-4 h-4">
                    <path d="M18 6L6 18M6 6l12 12"/>
                  </svg>
                </button>
                
                <!-- Product Image -->
                <!-- Product links open in a new tab, so the filled in form is kept -->
                <NuxtLink :to="productLink(item)" target="_blank" tabindex="-1" aria-hidden="true" class="block w-20 h-20 bg-white border border-gray-200 rounded-lg overflow-hidden flex-shrink-0">
                  <img :src="item.image" :alt="item.title" class="w-full h-full object-contain p-2" />
                </NuxtLink>

                <!-- All product info stacked, like the HTML example -->
                <div class="flex-1 min-w-0 pr-6">
                  <h4 class="text-sm font-bold text-gray-900 leading-snug">
                    <NuxtLink :to="productLink(item)" target="_blank" class="hover:text-orange-500 transition-colors">{{ item.title }}</NuxtLink>
                  </h4>
                  <p v-for="(value, name) in item.attributes || {}" :key="name" class="text-xs text-gray-500 mt-0.5">{{ name }}: {{ value }}</p>
                  <div class="text-sm font-bold text-gray-900 mt-1.5">€ {{ item.price.toFixed(2).replace('.', ',') }}</div>
                  <div v-if="item.oldPrice < item.price" class="text-sm text-gray-400 line-through">€ {{ item.oldPrice.toFixed(2).replace('.', ',') }}</div>

                  <!-- Qty stepper -->
                  <div class="inline-flex items-center border border-gray-300 rounded-full mt-2.5">
                    <button
                      @click="updateQuantity(item.id, item.quantity - 1)"
                      class="w-[26px] h-[26px] flex items-center justify-center text-gray-500 hover:text-gray-800 text-sm"
                    >−</button>
                    <span class="w-[22px] text-center text-[13px] font-semibold text-gray-900">{{ item.quantity }}</span>
                    <button
                      @click="updateQuantity(item.id, item.quantity + 1)"
                      class="w-[26px] h-[26px] flex items-center justify-center text-gray-500 hover:text-gray-800 text-sm"
                    >+</button>
                  </div>

                  <!-- Per-item install toggle (only when service is on) -->
                  <Transition
                    enter-active-class="transition-all duration-150 ease-out overflow-hidden"
                    enter-from-class="opacity-0 max-h-0"
                    enter-to-class="opacity-100 max-h-16"
                    leave-active-class="transition-all duration-100 ease-in overflow-hidden"
                    leave-from-class="opacity-100 max-h-16"
                    leave-to-class="opacity-0 max-h-0"
                  >
                    <div v-if="installationRequested" class="flex items-center gap-1.5 mt-2.5">
                      <span class="text-[10.5px] font-semibold text-gray-400 uppercase tracking-[0.04em]">Montage:</span>
                      <label
                        class="inline-flex items-center gap-1.5 text-[12px] font-bold pl-[7px] pr-[11px] py-[5px] rounded-full border-[1.5px] cursor-pointer transition-[background,border-color,color] duration-150 select-none"
                        :class="itemInstallMap[item.id] !== false
                          ? 'bg-orange-50 border-orange-300 text-orange-700'
                          : 'bg-gray-100 border-gray-300 text-gray-500'"
                      >
                        <input
                          type="checkbox"
                          class="sr-only"
                          :checked="itemInstallMap[item.id] !== false"
                          @change="itemInstallMap[item.id] = ($event.target as HTMLInputElement).checked"
                        />
                        <span
                          class="w-[7px] h-[7px] rounded-full flex-shrink-0 transition-colors"
                          :class="itemInstallMap[item.id] !== false ? 'bg-orange-500' : 'bg-gray-400'"
                        ></span>
                        {{ itemInstallMap[item.id] !== false ? 'Wordt geïnstalleerd' : 'Wordt verzonden' }}
                      </label>
                    </div>
                  </Transition>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Right Column: Install hero + Order Summary + Payment -->
        <div class="space-y-5">

          <!-- ─── Installation service hero card ─── -->
          <div
            class="rounded-xl overflow-hidden transition-all duration-200"
            :class="installationRequested
              ? 'border border-orange-500'
              : 'border border-gray-200'"
          >
            <!-- Top band -->
            <div
              class="px-5 py-5 transition-colors duration-200"
              :class="installationRequested ? 'bg-white' : 'bg-gray-50'"
            >
              <!-- Main row: text + toggle -->
              <div class="flex items-start gap-4">
                <div class="flex-1 min-w-0">
                  <h3 class="font-bold text-gray-900 text-[17px] leading-tight">Laat het ons installeren</h3>
                  <p class="text-sm text-gray-500 mt-1 leading-snug">Onze BMW-monteurs monteren je onderdelen vakkundig, zonder gedoe.</p>
                </div>
                <!-- Toggle -->
                <label class="relative inline-block w-12 h-6 flex-shrink-0 mt-0.5 cursor-pointer">
                  <input v-model="installationRequested" type="checkbox" class="sr-only" />
                  <span
                    class="absolute inset-0 rounded-full transition-colors duration-200"
                    :class="installationRequested ? 'bg-orange-500' : 'bg-gray-300'"
                  ></span>
                  <span
                    class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform duration-200"
                    :class="installationRequested ? 'translate-x-6' : 'translate-x-0'"
                  ></span>
                </label>
              </div>
            </div>

            <!-- Benefits list -->
            <ul
              class="px-5 py-4 list-disc pl-10 space-y-1.5 marker:text-gray-400 transition-opacity duration-200"
              :class="installationRequested
                ? 'border-t border-orange-100 bg-white'
                : 'border-t border-gray-100 bg-white opacity-40'"
            >
              <li v-for="benefit in [
                'Geen verzendkosten voor geïnstalleerde onderdelen',
                'Vakkundige montage door onze specialisten',
                'Wij bellen je om een afspraak in te plannen',
              ]" :key="benefit" class="text-sm text-gray-700">
                {{ benefit }}
              </li>
            </ul>

            <!-- Status footer -->
            <div class="px-5 py-3 bg-gray-50 border-t border-gray-100 flex flex-col gap-2">
              <p
                class="text-[12.5px] font-semibold"
                :class="installationRequested ? 'text-gray-900' : 'text-gray-500'"
              >
                <template v-if="!installationRequested">
                  Alle producten worden verzonden, geen installatie.
                </template>
                <template v-else-if="itemsBeingInstalled.length === cartItems.length">
                  Alle {{ cartItems.length }} producten worden bij ons geïnstalleerd.
                </template>
                <template v-else-if="itemsBeingInstalled.length === 0">
                  Geen producten geselecteerd voor installatie, alles wordt verzonden.
                </template>
                <template v-else>
                  {{ itemsBeingInstalled.length }} van {{ cartItems.length }} producten wordt geïnstalleerd, de rest verzonden.
                </template>
              </p>
              <!-- Assembly fee notice — shown when at least one item will be installed -->
              <div v-if="itemsBeingInstalled.length > 0" class="rounded-lg border border-gray-300 bg-white p-3 flex flex-col gap-1.5 mt-1">
                <p class="text-[12.5px] font-bold text-gray-900">
                  Montageservice is betaald en op offerte
                </p>
                <ul class="text-xs text-gray-700 space-y-1 pl-0.5">
                  <li class="flex gap-1.5 items-start">
                    <span class="font-bold mt-px">1.</span>
                    <span>Je betaalt nu <strong>€20,- reserveringskosten</strong> om de afspraak vast te leggen.</span>
                  </li>
                  <li class="flex gap-1.5 items-start">
                    <span class="font-bold mt-px">2.</span>
                    <span>Wij bellen je op om de montage te bespreken en een <strong>offerte op maat</strong> op te stellen.</span>
                  </li>
                  <li class="flex gap-1.5 items-start">
                    <span class="font-bold mt-px">3.</span>
                    <span>Na akkoord op de offerte plannen we de montage in. De reserveringskosten worden verrekend.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <!-- ─── Order summary + payment card ─── -->
          <div class="bg-white rounded-lg shadow-sm p-6">
            <!-- Order Summary -->
            <h3 class="text-xl font-bold text-gray-900 mb-4">{{ t('checkout.orderSummary') }}</h3>

            <div class="space-y-2 mb-2">
              <div class="flex justify-between text-sm">
                <span class="text-gray-600">{{ t('checkout.bagTotal') }}</span>
                <span class="font-medium">€{{ subtotal.toFixed(2).replace('.', ',') }}</span>
              </div>
              <!-- Reservation fee row -->
              <div v-if="reservationFee > 0" class="flex justify-between text-sm">
                <span class="text-gray-600">Reserveringskosten montage</span>
                <span class="font-medium">€{{ reservationFee.toFixed(2).replace('.', ',') }}</span>
              </div>
              <p v-if="reservationFee > 0" class="text-xs text-gray-400 -mt-1">Wordt verrekend bij montage in de winkel.</p>
              <!-- Shipping row -->
              <div class="flex justify-between text-sm">
                <span class="text-gray-600">{{ t('checkout.deliveryFee') }}</span>
                <span class="font-medium">
                  <template v-if="!needsShipping && installationRequested">Gratis</template>
                  <template v-else-if="sendsByPost && shippingQuote.loading">...</template>
                  <template v-else-if="countryNotServed || (sendsByPost && shippingQuote.failed)">n.v.t.</template>
                  <template v-else>€{{ deliveryFee.toFixed(2).replace('.', ',') }}</template>
                </span>
              </div>
              <p v-if="!needsShipping && installationRequested" class="text-xs text-gray-400 -mt-1">Geen verzendkosten, alles wordt bij ons geïnstalleerd.</p>
              <p v-else-if="countryNotServed" class="text-xs text-red-600 -mt-1">
                Verzenden naar {{ countryLabel }} kan helaas niet via de webshop. Kies een ander land, haal je bestelling op in onze winkel of neem contact met ons op.
              </p>
              <p v-else-if="sendsByPost && shippingQuote.failed" class="text-xs text-red-600 -mt-1">
                De verzendkosten konden niet worden berekend. Controleer je verbinding en probeer het opnieuw.
              </p>
              <p v-else-if="sendsByPost" class="text-xs text-gray-400 -mt-1">Verzendkosten voor {{ countryLabel }}, op basis van het gewicht van je bestelling.</p>

              <!-- BTW row -->
              <div class="flex justify-between text-sm pt-1">
                <span class="text-gray-400">Waarvan BTW (21%)</span>
                <span class="text-dark">€{{ btwAmount.toFixed(2).replace('.', ',') }}</span>
              </div>

              <div class="flex justify-between text-lg font-bold text-orange-500 pt-2 border-t border-gray-100">
                <span>{{ t('checkout.orderTotal') }}</span>
                <span>€{{ orderTotal.toFixed(2).replace('.', ',') }}</span>
              </div>
            </div>

            <div class="border-t border-gray-200 my-4"></div>

            <!-- Shipping & Payment Method -->
            <div>
              <h3 class="text-lg font-medium text-gray-600 mb-5">{{ t('checkout.shippingPayment') }}</h3>

              <!-- Shipping method — only shown when some items need shipping -->
              <Transition
                enter-active-class="transition-all duration-200 ease-out overflow-hidden"
                enter-from-class="opacity-0 max-h-0"
                enter-to-class="opacity-100 max-h-96"
                leave-active-class="transition-all duration-150 ease-in overflow-hidden"
                leave-from-class="opacity-100 max-h-96"
                leave-to-class="opacity-0 max-h-0"
              >
                <div v-if="needsShipping" class="mb-6">
                  <h4 class="text-sm font-medium text-gray-700 mb-1">{{ t('checkout.selectShippingMethod') }}</h4>
                  <p v-if="installationRequested && itemsBeingInstalled.length > 0" class="text-xs text-gray-400 mb-3">
                    Alleen voor producten die niet geïnstalleerd worden.
                  </p>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <button
                      v-for="option in shippingOptions"
                      :key="option.id"
                      type="button"
                      :aria-pressed="selectedShippingMethod === option.id"
                      @click="selectedShippingMethod = option.id"
                      class="flex items-center gap-3 p-3 border-2 rounded-lg text-left transition-colors cursor-pointer"
                      :class="selectedShippingMethod === option.id ? 'border-stripe-dark bg-white' : 'border-gray-300 bg-white hover:border-gray-500'"
                    >
                      <span
                        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors"
                        :class="selectedShippingMethod === option.id ? 'bg-stripe-dark text-white' : 'bg-gray-100 text-stripe-dark'"
                      >
                        <component :is="option.icon" class="h-6 w-6" aria-hidden="true" />
                      </span>
                      <span class="text-sm font-semibold text-gray-900">{{ t(option.label) }}</span>
                      <CircleCheck v-if="selectedShippingMethod === option.id" class="ml-auto h-5 w-5 shrink-0 text-stripe-dark" aria-hidden="true" />
                    </button>
                  </div>

                  <!-- Pickup address info -->
                  <Transition
                    enter-active-class="transition-all duration-300 ease-out overflow-hidden"
                    enter-from-class="opacity-0 max-h-0"
                    enter-to-class="opacity-100 max-h-64"
                    leave-active-class="transition-all duration-200 ease-in overflow-hidden"
                    leave-from-class="opacity-100 max-h-64"
                    leave-to-class="opacity-0 max-h-0"
                  >
                    <div v-if="selectedShippingMethod === 'store'" class="mt-3 rounded-lg border border-orange-200 bg-orange-50 p-4">
                      <p class="text-sm font-semibold text-orange-700 mb-3">Afhaaladres</p>
                      <div class="flex gap-3 mb-3">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" class="w-5 h-5 text-orange-500 shrink-0 mt-0.5">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                          <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
                        </svg>
                        <div class="text-sm text-gray-700 leading-relaxed">
                          Noorddammerweg 35, Unit 11<br />1424NW De Kwakel
                        </div>
                      </div>
                      <div class="flex gap-3">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" class="w-5 h-5 text-orange-500 shrink-0 mt-0.5">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                        </svg>
                        <div class="text-sm text-gray-700 leading-relaxed space-y-0.5">
                          <div class="flex justify-between gap-6"><span>Maandag t/m vrijdag</span><span class="font-medium">09:00 – 17:00</span></div>
                          <div class="flex justify-between gap-6"><span>Zaterdag</span><span class="font-medium">Op afspraak</span></div>
                          <div class="flex justify-between gap-6"><span>Zondag</span><span class="font-medium text-gray-400">Gesloten</span></div>
                        </div>
                      </div>
                    </div>
                  </Transition>
                </div>
              </Transition>

              <!-- Payment method -->
              <div class="mb-6">
                <h4 class="text-sm font-medium text-gray-700 mb-3">{{ t('checkout.paymentMethod') }}</h4>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <button
                    v-for="method in paymentMethods"
                    :key="method.id"
                    type="button"
                    :aria-pressed="selectedPaymentMethod === method.id"
                    @click="selectedPaymentMethod = method.id"
                    class="flex items-center justify-center space-x-3 p-4 border-2 rounded-lg transition-colors"
                    :class="selectedPaymentMethod === method.id ? 'border-orange-500 bg-orange-50' : 'border-gray-200 hover:border-gray-300'">
                    <span v-if="method.id === 'creditcard'" class="flex items-center gap-1 shrink-0">
                      <img src="/images/mastercard.png" alt="Mastercard" class="h-7 w-auto" />
                      <img src="/images/visa.png" alt="Visa" class="h-5 w-auto" />
                    </span>
                    <span v-else-if="method.id === 'bancontact'" class="flex items-center justify-center w-10 h-10 rounded-md bg-[#005498]">
                      <span class="text-[10px] font-bold text-white leading-none text-center">Bancon<br>tact</span>
                    </span>
                    <img v-else-if="method.image" :src="method.image" alt="" class="h-8 w-auto" />
                    <span class="text-left">
                      <span class="block text-sm font-medium">{{ method.label }}</span>
                      <span v-if="method.hint" class="block text-xs text-gray-500">{{ method.hint }}</span>
                    </span>
                  </button>
                </div>
              </div>

              <!-- Fine print & terms -->
              <div class="mb-6">
                <label class="flex items-start space-x-3 cursor-pointer">
                  <input
                    v-model="acceptTerms"
                    @change="showTermsError = false"
                    type="checkbox"
                    class="terms-checkbox mt-1 flex-shrink-0"
                  />
                  <span class="text-sm text-gray-600">
                    <span>{{ t('checkout.acceptTermsText') || 'I accept the' }}</span>
                    <NuxtLink to="/terms" target="_blank" class="text-orange-500 hover:underline cursor-pointer font-medium ml-1" @click.stop>{{ t('checkout.terms') || 'Terms and Conditions' }}</NuxtLink>
                    <span class="ml-1 mr-1">{{ t('auth.and') || 'and' }}</span>
                    <NuxtLink to="/privacy" target="_blank" class="text-orange-500 hover:underline cursor-pointer font-medium" @click.stop>{{ t('checkout.privacy') || 'Privacy Policy' }}</NuxtLink>
                    <span class="text-red-500 ml-1">*</span>
                  </span>
                </label>
                <p v-if="showTermsError" class="text-red-500 text-sm mt-2">{{ t('checkout.termsError') }}</p>
              </div>

              <!-- Error -->
              <div v-if="orderError" class="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p class="text-sm text-red-600">{{ orderError }}</p>
              </div>

              <!-- Submit -->
              <button
                type="button"
                @click="handleOrderNow"
                :disabled="isSubmitting || shippingBlocked"
                class="w-full flex items-center justify-center gap-3 rounded-full bg-orange-500 px-6 py-4 text-lg font-bold text-zinc-900 cursor-pointer transition-colors hover:bg-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>{{ isSubmitting ? t('checkout.redirectingToPayment') : t('checkout.orderNow') }}</span>
                <span v-if="!isSubmitting" class="font-semibold opacity-80">€{{ orderTotal.toFixed(2).replace('.', ',') }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Footer -->
  </div>
</template>

<style scoped>
.terms-checkbox {
  appearance: none;
  -webkit-appearance: none;
  width: 1rem;
  height: 1rem;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  background-color: #ffffff;
  cursor: pointer;
  transition: background-color 0.15s, border-color 0.15s;
}

.terms-checkbox:checked {
  background-color: #d3ba74;
  border-color: #d3ba74;
  background-image: url("data:image/svg+xml,%3csvg viewBox='0 0 16 16' fill='white' xmlns='http://www.w3.org/2000/svg'%3e%3cpath d='M12.207 4.793a1 1 0 010 1.414l-5 5a1 1 0 01-1.414 0l-2-2a1 1 0 011.414-1.414L6.5 9.086l4.293-4.293a1 1 0 011.414 0z'/%3e%3c/svg%3e");
  background-size: 100% 100%;
  background-position: center;
  background-repeat: no-repeat;
}

.terms-checkbox:focus {
  outline: 2px solid #d3ba74;
  outline-offset: 2px;
}
</style>
