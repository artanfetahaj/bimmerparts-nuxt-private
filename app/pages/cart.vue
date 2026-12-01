<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Trash2 } from 'lucide-vue-next'
import { useCart } from '@/stores/cart'
import { useLocale } from '@/stores/locale'
import { useCarVariantStore } from '@/stores/car-variant.store'
import productService from '../services/product'
import ordersService from '../services/orders'

const router = useRouter()
const productLink = (item: { slug?: string }) => (item.slug ? `/producten/${item.slug}` : '/producten')
const { cartItems, removeFromCart, updateQuantity, totalPrice } = useCart()
const { t } = useLocale()

// Shipping depends on the country and the weight. The cart shows what it costs to the Netherlands; the checkout
// works it out for the country the customer fills in.
const shippingEstimate = ref<number | null>(null)
let estimateSeq = 0
const loadShippingEstimate = async () => {
  if (typeof window === 'undefined') return
  if (cartItems.value.length === 0) {
    shippingEstimate.value = null
    return
  }
  const seq = ++estimateSeq
  try {
    const q = await ordersService.getShippingQuote(
      'Netherlands',
      cartItems.value.map((i: any) => ({ product_id: i.product_id, quantity: i.quantity })),
    )
    if (seq === estimateSeq) shippingEstimate.value = q.shipping_cost
  } catch {
    if (seq === estimateSeq) shippingEstimate.value = null
  }
}
watch(() => cartItems.value.map((i: any) => `${i.product_id}:${i.quantity}`).join(','), loadShippingEstimate, { immediate: true })

const promoCode = ref('')
const promoCodeApplied = ref(false)

const togglePromoCode = () => {
  promoCodeApplied.value = !promoCodeApplied.value
}

const handleQuantityInput = (item: any, event: Event) => {
  const input = event.target as HTMLInputElement
  const value = parseInt(input.value) || 0
  const maxQuantity = item.max_quantity || 999
  if (value > maxQuantity) {
    item.quantity = maxQuantity
    input.value = maxQuantity.toString()
  } else if (value < 1) {
    item.quantity = 1
    input.value = '1'
  }
}

const handleQuantityChange = async (item: any) => {
  const maxQuantity = item.max_quantity || 999
  if (item.quantity > maxQuantity) item.quantity = maxQuantity
  else if (item.quantity < 1) item.quantity = 1
  try {
    await updateQuantity(item.id, item.quantity, item.max_quantity)
  } catch (error: any) {
    console.error('Failed to update quantity:', error)
  }
}

// Frequently bought together — powered by Apriori / market basket analysis.
// Only what fits the car the visitor chose (or fits every car); a different car reloads them.
const carStore = useCarVariantStore()
const basketRecommendations = ref<any[]>([])
const isLoadingRecommendations = ref(false)

const loadBasketRecommendations = async () => {
  const items = cartItems.value
  if (!Array.isArray(items) || items.length === 0) {
    basketRecommendations.value = []
    return
  }
  isLoadingRecommendations.value = true
  try {
    // The cart API returns product_id as the product UUID (backend always
    // exposes uuid as id in responses — see CartController).
    const uniqueUuids: string[] = Array.from(
      new Set(
        items
          .map((item: any) => item.product_id ?? null)
          .filter((v): v is string => Boolean(v))
      )
    )

    if (uniqueUuids.length === 0) {
      basketRecommendations.value = []
      return
    }

    basketRecommendations.value = await productService.getBasketRecommendations(uniqueUuids, 5, {
      variantId: carStore.selectedVariant?.id,
      modelId: carStore.selectedModel?.id,
    })
  } catch (error) {
    console.error('Failed to load basket recommendations:', error)
    basketRecommendations.value = []
  } finally {
    isLoadingRecommendations.value = false
  }
}

watch(cartItems, () => { loadBasketRecommendations() }, { immediate: true, deep: true })
watch(() => [carStore.selectedVariant?.id, carStore.selectedModel?.id], () => { loadBasketRecommendations() })
</script>

<template>
  <div class="min-h-screen bg-white">
    <div class="container mx-auto px-6 py-8">
      <div class="mb-8">
        <h1 class="text-3xl font-bold text-gray-900">{{ t('cart.title') }}</h1>
      </div>

      <!-- Cart Content -->
      <div v-if="cartItems.length > 0" class="border border-gray-200 rounded-lg p-3 sm:p-6">
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <!-- Products -->
          <div class="lg:col-span-2">
            <!-- Table header — hidden on mobile -->
            <div class="hidden sm:grid text-sm font-medium text-gray-700 mb-4 px-6" style="grid-template-columns: 4fr 0.8fr 0.4fr 0.4fr; gap: 0 2rem;">
              <div class="text-left">{{ t('cart.product') }}</div>
              <div class="text-right flex justify-end">{{ t('cart.price') }}</div>
              <div class="text-center">{{ t('cart.quantity') }}</div>
              <div class="text-right flex justify-end">{{ t('cart.total') }}</div>
            </div>
            <div class="bg-white rounded-lg overflow-hidden">
              <div
                v-for="item in cartItems"
                :key="item.id"
                class="border-b border-gray-200 last:border-b-0 px-3 sm:px-6 py-4"
              >
                <!-- Mobile layout: stacked -->
                <div class="flex gap-3 sm:hidden">
                  <NuxtLink :to="productLink(item)" tabindex="-1" aria-hidden="true" class="block w-20 h-20 bg-gray-50 rounded-lg overflow-hidden flex-shrink-0">
                    <img :src="item.image" :alt="item.title" class="w-full h-full object-contain p-1" />
                  </NuxtLink>
                  <div class="flex-1 min-w-0">
                    <NuxtLink
                      :to="productLink(item)"
                      class="text-sm font-medium text-gray-900 hover:text-orange-500 transition-colors line-clamp-2 block"
                    >{{ item.title }}</NuxtLink>
                    <div v-if="item.attributes && Object.keys(item.attributes).length > 0" class="text-xs text-gray-500 mt-0.5 space-y-0.5">
                      <span v-for="(val, key) in item.attributes" :key="key" class="block">{{ key }}: {{ val }}</span>
                    </div>
                    <div class="flex items-center justify-between mt-2">
                      <input
                        v-model.number="item.quantity"
                        @change="handleQuantityChange(item)"
                        @input="handleQuantityInput(item, $event)"
                        type="number"
                        :min="1"
                        :max="item.max_quantity || 999"
                        class="border border-gray-300 rounded text-center text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                        style="width: 64px; height: 32px; border-radius: 10px; padding: 0 8px;"
                      />
                      <span class="text-sm font-semibold text-gray-900">€{{ (item.price * item.quantity).toFixed(2).replace('.', ',') }}</span>
                    </div>
                    <button
                      type="button"
                      @click="removeFromCart(item.id)"
                      :aria-label="t('cart.delete')"
                      :title="t('cart.delete')"
                      class="mt-1 -ml-2 inline-flex h-9 w-9 items-center justify-center rounded-full text-stripe-dark hover:bg-gray-100 transition-colors cursor-pointer"
                    >
                      <Trash2 class="h-[18px] w-[18px]" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <!-- Desktop layout: table row -->
                <div class="hidden sm:grid items-center text-sm" style="grid-template-columns: 4fr 1fr 0.4fr 0.4fr; gap: 0 2rem;">
                  <div class="flex items-center space-x-3">
                    <NuxtLink :to="productLink(item)" tabindex="-1" aria-hidden="true" class="block w-16 h-16 bg-gray-50 rounded-lg overflow-hidden flex-shrink-0">
                      <img :src="item.image" :alt="item.title" class="w-full h-full object-contain p-1" />
                    </NuxtLink>
                    <div class="flex-1">
                      <NuxtLink
                        :to="productLink(item)"
                        class="text-sm font-medium text-gray-900 mb-1 hover:text-orange-500 transition-colors line-clamp-2"
                      >{{ item.title }}</NuxtLink>
                      <div v-if="item.attributes && Object.keys(item.attributes).length > 0" class="text-xs text-gray-500 mt-0.5 space-y-0.5">
                        <span v-for="(val, key) in item.attributes" :key="key" class="block">{{ key }}: {{ val }}</span>
                      </div>
                      <button
                        type="button"
                        @click="removeFromCart(item.id)"
                        :aria-label="t('cart.delete')"
                        :title="t('cart.delete')"
                        class="mt-1 -ml-2 inline-flex h-9 w-9 items-center justify-center rounded-full text-stripe-dark hover:bg-gray-100 transition-colors cursor-pointer"
                      >
                        <Trash2 class="h-[18px] w-[18px]" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div class="text-right flex justify-end">
                    <span class="text-sm font-medium text-gray-900">€{{ item.price.toFixed(2).replace('.', ',') }}</span>
                  </div>
                  <div class="text-center">
                    <input
                      v-model.number="item.quantity"
                      @change="handleQuantityChange(item)"
                      @input="handleQuantityInput(item, $event)"
                      type="number"
                      :min="1"
                      :max="item.max_quantity || 999"
                      class="border border-gray-300 rounded text-center text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                      style="width: 80px; height: 37px; border-radius: 12px; padding: 0 16px;"
                    />
                  </div>
                  <div class="text-right flex justify-end">
                    <span class="text-sm font-medium text-gray-900">€{{ (item.price * item.quantity).toFixed(2).replace('.', ',') }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Order Summary -->
          <div class="lg:col-span-1">
            <div class="bg-white rounded-lg p-6 sticky top-[calc(var(--header-h)+1rem)]">
              <div class="mb-6">
                <div class="relative">
                  <input
                    v-model="promoCode"
                    type="text"
                    :placeholder="t('cart.promoCode')"
                    class="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <button
                    @click="togglePromoCode"
                    class="absolute right-2 top-1/2 transform -translate-y-1/2 w-6 h-6 border border-gray-300 rounded flex items-center justify-center hover:bg-gray-50"
                  >
                    <svg v-if="promoCodeApplied" class="w-4 h-4 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                      <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/>
                    </svg>
                  </button>
                </div>
              </div>
              <div class="space-y-3 mb-6">
                <div class="flex justify-between">
                  <span class="text-gray-600">{{ t('cart.subtotal') }}</span>
                  <span class="font-medium">€{{ totalPrice.toFixed(2).replace('.', ',') }}</span>
                </div>
                <div class="flex justify-between text-sm">
                  <span class="text-gray-600">Verzendkosten</span>
                  <span class="font-medium text-gray-500">
                    <template v-if="shippingEstimate !== null">€{{ shippingEstimate.toFixed(2).replace('.', ',') }}*</template>
                    <template v-else>Bij afrekenen</template>
                  </span>
                </div>
                <p class="text-xs text-gray-400 -mt-1">* Verzendkosten voor Nederland. Het bedrag hangt af van het land en het gewicht en wordt bij het afrekenen berekend. Gratis bij montage door ons.</p>
                <div class="border-t border-gray-200 pt-3">
                  <div class="flex justify-between text-lg font-bold">
                    <span>{{ t('cart.total') }}</span>
                    <span>€{{ (totalPrice + (shippingEstimate ?? 0)).toFixed(2).replace('.', ',') }}*</span>
                  </div>
                </div>
              </div>
              <NuxtLink
                to="/kassa"
                class="block w-full bg-orange-500 text-zinc-900 py-3 px-6 rounded-lg font-medium hover:bg-orange-600 transition-colors text-center"
              >
                {{ t('cart.continue') }}
              </NuxtLink>
            </div>
          </div>
        </div>
      </div>

      <!-- Frequently Bought Together (Basket Analysis / Apriori) -->
      <div v-if="cartItems.length > 0" class="mt-16">
        <div class="mb-8">
          <h2 class="text-2xl font-bold text-gray-900">{{ t('cart.frequentlyBoughtTogether') }}</h2>
          <p class="text-sm text-gray-500 mt-1">{{ t('cart.frequentlyBoughtTogetherSubtitle') }}</p>
        </div>

        <!-- Loading skeletons -->
        <div v-if="isLoadingRecommendations" class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
          <div v-for="n in 5" :key="n" class="bg-gray-100 rounded-lg animate-pulse h-64" />
        </div>

        <!-- Results -->
        <div v-else-if="basketRecommendations.length > 0" class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
          <NuxtLink
            v-for="product in basketRecommendations"
            :key="product.id"
            :to="product.slug ? `/producten/${product.slug}` : '#'"
            class="block"
          >
            <ProductCard :product="product" />
          </NuxtLink>
        </div>

        <!-- Empty state — only show when not loading -->
        <div v-else class="text-center py-8">
          <p class="text-gray-400 text-sm">{{ t('productDetail.noRelatedProducts') || 'Geen aanbevelingen gevonden' }}</p>
        </div>
      </div>

      <!-- Empty Cart -->
      <div v-else class="text-center py-16">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" class="h-24 w-24 text-gray-300 mx-auto mb-4">
          <path d="M16 11V7a4 4 0 0 0-8 0v4M5 9h14l1 12H4L5 9z"/>
        </svg>
        <h2 class="text-2xl font-bold text-gray-900 mb-2">{{ t('cart.empty') }}</h2>
        <p class="text-gray-600 mb-6">{{ t('cart.emptyMessage') }}</p>
        <NuxtLink to="/producten" class="bg-orange-500 text-zinc-900 px-6 py-3 rounded-lg hover:bg-orange-600 transition-colors">
          {{ t('cart.startShopping') }}
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
