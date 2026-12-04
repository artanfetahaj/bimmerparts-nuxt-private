<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { ChevronLeft, ChevronRight, Package, Check, Search, Download, ExternalLink } from 'lucide-vue-next'
import ordersService, { type CustomerOrder, type OrderFilter } from '../../services/orders'
import authService from '../../services/auth'
import { useLocale } from '../../stores/locale'
import {
  toneClass, orderTone, paymentTone, orderStatusKey, paymentStatusKey, orderNextKey, orderTimeline,
} from '../../utils/orderStatus'

const { t, currentLocale } = useLocale()
const route = useRoute()
const router = useRouter()

// ── List ────────────────────────────────────────────────────────────────────
const filters: OrderFilter[] = ['all', 'open', 'shipped', 'completed', 'cancelled']
const orders = ref<CustomerOrder[]>([])
const filter = ref<OrderFilter>('all')
const query = ref('')
const page = ref(1)
const lastPage = ref(1)
const isLoading = ref(true)
const listFailed = ref(false)
let listRequest = 0
const emailVerified = ref(true)
const mailState = ref<'idle' | 'sending' | 'sent' | 'failed'>('idle')

const sendVerification = async () => {
  mailState.value = 'sending'
  try {
    await authService.sendEmailVerification()
    mailState.value = 'sent'
  } catch {
    mailState.value = 'failed'
  }
}

const loadOrders = async (nextPage = 1) => {
  const request = ++listRequest
  isLoading.value = true
  listFailed.value = false
  try {
    const result = await ordersService.list({ page: nextPage, filter: filter.value, search: query.value.trim() })
    // A newer filter or search has been asked for in the meantime
    if (request !== listRequest) return
    orders.value = nextPage === 1 ? result.orders : [...orders.value, ...result.orders]
    page.value = result.currentPage
    lastPage.value = result.lastPage
    emailVerified.value = result.emailVerified
  } catch {
    if (request === listRequest) listFailed.value = true
  } finally {
    if (request === listRequest) isLoading.value = false
  }
}

const reload = () => {
  orders.value = []
  loadOrders(1)
}

const setFilter = (value: OrderFilter) => {
  filter.value = value
  reload()
}

watch(query, useDebounceFn(reload, 350))

const isFiltered = computed(() => filter.value !== 'all' || query.value.trim() !== '')

// ── Detail: the order in the address bar, so it can be bookmarked and the back button works ──
const selected = computed(() => (typeof route.query.order === 'string' ? route.query.order : ''))
const detail = ref<CustomerOrder | null>(null)
const detailFailed = ref(false)

const loadDetail = async (orderNumber: string) => {
  detail.value = null
  detailFailed.value = false
  invoiceFailed.value = false
  if (!orderNumber) return
  try {
    const result = await ordersService.getDetail(orderNumber)
    if (selected.value === orderNumber) detail.value = result
  } catch {
    if (selected.value === orderNumber) detailFailed.value = true
  }
}

const openOrder = (orderNumber: string) => router.push({ query: { tab: 'orders', order: orderNumber } })
const backToList = () => router.push({ query: { tab: 'orders' } })

const timeline = computed(() => (detail.value ? orderTimeline(detail.value) : []))

// ── Invoice ─────────────────────────────────────────────────────────────────
const isDownloading = ref(false)
const invoiceFailed = ref(false)

const downloadInvoice = async (orderNumber: string) => {
  isDownloading.value = true
  invoiceFailed.value = false
  try {
    await ordersService.downloadInvoice(orderNumber)
  } catch {
    invoiceFailed.value = true
  } finally {
    isDownloading.value = false
  }
}

watch(selected, (orderNumber) => {
  loadDetail(orderNumber)
  window.scrollTo({ top: 0, behavior: 'smooth' })
})

onMounted(() => {
  loadOrders()
  loadDetail(selected.value)
})

// ── Helpers ─────────────────────────────────────────────────────────────────
const formatDate = (value: string | null, long = true) =>
  value
    ? new Date(value).toLocaleDateString(currentLocale.value === 'nl' ? 'nl-NL' : 'en-GB', {
        day: 'numeric', month: long ? 'long' : 'short', ...(long ? { year: 'numeric' as const } : {}),
      })
    : ''

const formatPrice = (value: number | string) => '€ ' + (Number(value) || 0).toFixed(2).replace('.', ',')

const paymentMethodLabel = (method: string | null) => {
  const names: Record<string, string> = {
    ideal: 'iDEAL', creditcard: 'Creditcard', credit_card: 'Creditcard', bancontact: 'Bancontact',
    banktransfer: 'Bankoverschrijving', bank_transfer: 'Bankoverschrijving', paypal: 'PayPal',
    klarna: 'Klarna', applepay: 'Apple Pay', googlepay: 'Google Pay', sofort: 'SOFORT',
    cash_on_delivery: 'Rembours',
  }
  return method ? (names[method] ?? method) : '-'
}

const itemCount = (order: CustomerOrder) => order.order_items.reduce((sum, item) => sum + item.quantity, 0)

const itemSummary = (order: CustomerOrder) => {
  const first = order.order_items[0]?.product_name ?? ''
  const rest = order.order_items.length - 1
  return rest > 0 ? `${first} +${rest}` : first
}

const firstImage = (order: CustomerOrder) => order.order_items.find(item => item.product?.image)?.product?.image ?? null
</script>

<template>
  <div class="bg-white rounded-xl border border-gray-200 p-4 sm:p-6">

    <!-- ── One order ─────────────────────────────────────────────────────── -->
    <div v-if="selected">
      <button type="button" class="flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900 mb-4" @click="backToList">
        <ChevronLeft class="w-4 h-4" />
        {{ t('orders.back') }}
      </button>

      <div v-if="detailFailed" class="py-8 text-center text-sm">
        <p class="text-red-600 mb-3">{{ t('orders.detailError') }}</p>
        <button type="button" class="font-semibold text-orange-600 hover:underline" @click="loadDetail(selected)">{{ t('orders.retry') }}</button>
      </div>
      <p v-else-if="!detail" class="py-8 text-center text-sm text-gray-500">{{ t('orders.loading') }}</p>

      <div v-else class="space-y-6">
        <div>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 class="text-lg font-semibold text-gray-900 break-all">{{ t('orders.order') }} {{ detail.order_number }}</h1>
            <span class="px-2 py-0.5 rounded-full text-xs font-medium" :class="toneClass[orderTone(detail.status)]">
              {{ t(orderStatusKey(detail.status)) }}
            </span>
          </div>
          <p class="text-sm text-gray-500 mt-1">{{ t('orders.date') }} {{ formatDate(detail.created_at) }}</p>
        </div>

        <!-- Where is my order -->
        <div class="rounded-xl border border-gray-200 bg-gray-50 p-4 sm:p-5">
          <p class="text-sm sm:text-base font-medium text-gray-900">{{ t(orderNextKey(detail)) }}</p>

          <ol v-if="timeline.length" class="mt-4 flex flex-col gap-3 sm:flex-row sm:gap-0">
            <li
              v-for="(step, index) in timeline"
              :key="step.key"
              class="relative flex items-center gap-3 sm:flex-1 sm:flex-col sm:gap-2 sm:text-center"
              :aria-current="step.state === 'current' ? 'step' : undefined"
            >
              <span
                v-if="index > 0"
                class="hidden sm:block absolute top-3.5 right-1/2 w-full h-0.5"
                :class="step.state === 'todo' ? 'bg-gray-200' : 'bg-orange-500'"
              />
              <span
                class="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold"
                :class="{
                  'bg-orange-500 border-orange-500 text-zinc-900': step.state === 'done',
                  'bg-white border-orange-500 text-gray-900': step.state === 'current',
                  'bg-white border-gray-200 text-gray-400': step.state === 'todo',
                }"
              >
                <Check v-if="step.state === 'done'" class="h-4 w-4" />
                <template v-else>{{ index + 1 }}</template>
              </span>
              <span class="text-xs">
                <span class="block font-medium" :class="step.state === 'todo' ? 'text-gray-400' : 'text-gray-900'">{{ t(step.key) }}</span>
                <span v-if="step.date" class="block text-gray-500">{{ formatDate(step.date, false) }}</span>
              </span>
            </li>
          </ol>

          <div v-if="detail.tracking_links.length" class="mt-5 space-y-3">
            <div
              v-for="(link, index) in detail.tracking_links"
              :key="link.code"
              class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-gray-200 bg-white p-3"
            >
              <div class="text-sm min-w-0">
                <p class="font-medium text-gray-900">
                  {{ detail.tracking_links.length > 1 ? `${t('orders.parcel')} ${index + 1}: ` : '' }}{{ link.carrier_label }}
                </p>
                <p class="text-gray-500 break-all">{{ link.code }}</p>
              </div>
              <a
                v-if="link.url"
                :href="link.url"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-600 px-4 py-2.5 text-sm font-semibold text-zinc-900"
              >
                {{ t('orders.tracking') }}
                <ExternalLink class="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>

        <!-- Items -->
        <div>
          <h2 class="font-semibold text-gray-800 mb-3">{{ t('orders.products') }}</h2>
          <ul class="border border-gray-200 rounded-xl divide-y divide-gray-100">
            <li v-for="(item, index) in detail.order_items" :key="index" class="flex gap-3 p-3 sm:p-4 text-sm">
              <img v-if="item.product?.image" :src="item.product.image" alt="" class="w-16 h-16 object-contain rounded border border-gray-200 shrink-0" />
              <span v-else class="flex w-16 h-16 items-center justify-center rounded border border-gray-200 shrink-0">
                <Package class="w-6 h-6 text-gray-300" />
              </span>
              <div class="flex-1 min-w-0">
                <NuxtLink v-if="item.product?.slug" :to="`/producten/${item.product.slug}`" class="font-medium text-gray-900 hover:underline">
                  {{ item.product_name }}
                </NuxtLink>
                <p v-else class="font-medium text-gray-900">{{ item.product_name }}</p>
                <p v-for="(value, name) in item.selected_options || {}" :key="name" class="text-xs text-gray-500">{{ name }}: {{ value }}</p>
                <p class="text-xs text-gray-500 mt-1">{{ t('orders.quantity') }}: {{ item.quantity }} x {{ formatPrice(item.unit_price) }}</p>
              </div>
              <p class="font-medium text-gray-900 whitespace-nowrap">{{ formatPrice(item.total_price) }}</p>
            </li>
          </ul>
        </div>

        <!-- Details and totals -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <dl class="border border-gray-200 rounded-xl p-4 space-y-3">
            <div>
              <dt class="text-gray-500">{{ t('orders.delivery') }}</dt>
              <dd class="text-gray-900">{{ t(`orders.delivery.${detail.shipping_method === 'store' ? 'store' : 'post'}`) }}</dd>
            </div>
            <div v-if="detail.shipping_method !== 'store' && detail.shipping_address">
              <dt class="text-gray-500">{{ t('orders.shippingAddress') }}</dt>
              <dd class="text-gray-900 whitespace-pre-line">{{ detail.shipping_address }}</dd>
            </div>
            <div v-if="detail.billing_address && detail.billing_address !== detail.shipping_address">
              <dt class="text-gray-500">{{ t('orders.billingAddress') }}</dt>
              <dd class="text-gray-900 whitespace-pre-line">{{ detail.billing_address }}</dd>
            </div>
            <div>
              <dt class="text-gray-500">{{ t('orders.paymentMethod') }}</dt>
              <dd class="text-gray-900">{{ paymentMethodLabel(detail.payment_method) }}</dd>
            </div>
            <div>
              <dt class="text-gray-500">{{ t('orders.paymentStatus') }}</dt>
              <dd><span class="px-2 py-0.5 rounded-full text-xs font-medium" :class="toneClass[paymentTone(detail.payment_status)]">{{ t(paymentStatusKey(detail.payment_status)) }}</span></dd>
            </div>
          </dl>

          <div class="border border-gray-200 rounded-xl p-4 flex flex-col gap-1">
            <div class="flex justify-between gap-4 text-gray-600"><span>{{ t('orders.subtotal') }}</span><span>{{ formatPrice(detail.subtotal) }}</span></div>
            <div class="flex justify-between gap-4 text-gray-600"><span>{{ t('orders.vat') }}</span><span>{{ formatPrice(detail.tax_amount) }}</span></div>
            <div class="flex justify-between gap-4 text-gray-600">
              <span>{{ t('orders.shippingCost') }}</span>
              <span>{{ Number(detail.shipping_cost) === 0 ? t('orders.free') : formatPrice(detail.shipping_cost) }}</span>
            </div>
            <div class="flex justify-between gap-4 font-semibold text-gray-900 border-t pt-2 mt-1"><span>{{ t('orders.total') }}</span><span>{{ formatPrice(detail.total_amount) }}</span></div>
            <button
              v-if="detail.has_invoice"
              type="button"
              :disabled="isDownloading"
              class="mt-3 inline-flex items-center justify-center gap-2 rounded-xl border border-gray-300 px-4 py-2.5 font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-60"
              @click="downloadInvoice(detail.order_number)"
            >
              <Download class="w-4 h-4" />
              {{ isDownloading ? t('orders.invoiceBusy') : t('orders.invoice') }}
            </button>
            <p v-if="invoiceFailed" class="text-red-600">{{ t('orders.invoiceError') }}</p>
          </div>
        </div>

        <p class="text-sm text-gray-600">
          {{ t('orders.question') }}
          <NuxtLink to="/contact" class="font-semibold text-orange-600 hover:underline">{{ t('orders.contact') }}</NuxtLink>
        </p>
      </div>
    </div>

    <!-- ── All orders ────────────────────────────────────────────────────── -->
    <div v-else>
      <h1 class="text-lg font-semibold text-gray-900 mb-4">{{ t('orders.title') }}</h1>

      <div v-if="!emailVerified" class="mb-4 rounded-xl border border-yellow-200 bg-yellow-50 p-4 text-sm">
        <p class="font-semibold text-gray-900">{{ t('verify.noticeTitle') }}</p>
        <p class="text-gray-700 mt-1">{{ t('verify.noticeText') }}</p>
        <p v-if="mailState === 'sent'" class="mt-3 font-medium text-green-700" role="status">{{ t('verify.sent') }}</p>
        <button
          v-else
          type="button"
          :disabled="mailState === 'sending'"
          class="mt-3 rounded-xl bg-orange-500 hover:bg-orange-600 px-4 py-2 font-semibold text-zinc-900 disabled:opacity-60"
          @click="sendVerification"
        >
          {{ t('verify.send') }}
        </button>
        <p v-if="mailState === 'failed'" class="mt-2 text-red-600">{{ t('verify.sendFailed') }}</p>
      </div>

      <div class="relative mb-3 sm:max-w-xs">
        <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          v-model="query"
          type="search"
          :placeholder="t('orders.search')"
          :aria-label="t('orders.search')"
          class="w-full h-10 pl-9 pr-3 border border-gray-200 rounded-lg text-sm"
        />
      </div>

      <div class="flex gap-2 overflow-x-auto pb-1 mb-4">
        <button
          v-for="value in filters"
          :key="value"
          type="button"
          class="shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium"
          :class="filter === value ? 'bg-zinc-900 border-zinc-900 text-white' : 'border-gray-200 text-gray-700 hover:bg-gray-50'"
          :aria-pressed="filter === value"
          @click="setFilter(value)"
        >
          {{ t(`orders.filter.${value}`) }}
        </button>
      </div>

      <div class="space-y-3">
        <button
          v-for="order in orders"
          :key="order.id"
          type="button"
          class="w-full border border-gray-200 rounded-xl p-3 sm:p-4 flex items-center gap-3 sm:gap-4 text-left hover:border-orange-300 hover:bg-orange-50 transition-colors"
          @click="openOrder(order.order_number)"
        >
          <img v-if="firstImage(order)" :src="firstImage(order)!" alt="" class="w-16 h-16 object-contain rounded border border-gray-200 bg-white shrink-0" />
          <span v-else class="flex w-16 h-16 items-center justify-center rounded border border-gray-200 bg-white shrink-0">
            <Package class="w-6 h-6 text-gray-300" />
          </span>
          <span class="flex-1 min-w-0 text-sm">
            <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="px-2 py-0.5 rounded-full text-xs font-medium" :class="toneClass[orderTone(order.status)]">{{ t(orderStatusKey(order.status)) }}</span>
              <span class="text-gray-500">{{ formatDate(order.created_at) }}</span>
            </span>
            <span class="block font-medium text-gray-900 truncate mt-1">{{ itemSummary(order) }}</span>
            <span class="block text-gray-500">
              {{ itemCount(order) }} {{ itemCount(order) === 1 ? t('orders.item') : t('orders.items') }}, {{ formatPrice(order.total_amount) }}
            </span>
            <span class="block text-xs text-gray-400 truncate">{{ order.order_number }}</span>
          </span>
          <ChevronRight class="w-4 h-4 text-gray-400 shrink-0" />
        </button>
      </div>

      <p v-if="isLoading" class="py-4 text-center text-sm text-gray-500">{{ t('orders.loading') }}</p>
      <div v-else-if="listFailed" class="py-6 text-center text-sm">
        <p class="text-red-600 mb-3">{{ t('orders.loadError') }}</p>
        <button type="button" class="font-semibold text-orange-600 hover:underline" @click="loadOrders(orders.length ? page + 1 : 1)">{{ t('orders.retry') }}</button>
      </div>
      <div v-else-if="!orders.length" class="py-8 text-center text-sm text-gray-600">
        <p>{{ isFiltered ? t('orders.emptyFiltered') : t('orders.empty') }}</p>
        <NuxtLink v-if="!isFiltered" to="/producten" class="inline-block mt-2 font-semibold text-orange-600 hover:underline">{{ t('orders.shop') }}</NuxtLink>
      </div>
      <div v-else-if="page < lastPage" class="pt-4 text-center">
        <button type="button" class="rounded-xl border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-900 hover:bg-gray-50" @click="loadOrders(page + 1)">
          {{ t('orders.loadMore') }}
        </button>
      </div>
    </div>
  </div>
</template>
