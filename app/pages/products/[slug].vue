<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onBeforeUnmount, watch } from 'vue'
import { ShoppingCart, Heart } from 'lucide-vue-next'
import ProductCard from '@/components/ProductCard.vue'
import ProductReviews from '@/components/ProductReviews/ProductReviews.vue'
import { Skeleton } from '@/components/ui/skeleton'
import { useCart } from '@/stores/cart'
import { useWishlist } from '@/stores/wishlist'
import { useLocale } from '@/stores/locale'
import { useCarVariantStore } from '@/stores/car-variant.store'
import authService from '@/services/auth'
import productService from '@/services/product'
import xss from 'xss'

const DESCRIPTION_ALLOW_TAGS = ['p', 'br', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'h2', 'h3', 'h4', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a']
const DESCRIPTION_ALLOW_ATTR = ['href', 'title', 'target', 'rel']

// Pure-JS filter (no DOM needed), so it behaves the same during SSR on Vercel and in the browser.
const descriptionFilter = new xss.FilterXSS({
  whiteList: Object.fromEntries(
    DESCRIPTION_ALLOW_TAGS.map((tag) => [tag, tag === 'a' ? DESCRIPTION_ALLOW_ATTR : []]),
  ),
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style'],
})

function sanitizeDescription(html: string): string {
  const clean = descriptionFilter.process(html)
  // Force noopener noreferrer on all links
  return clean.replace(/<a\s/gi, '<a rel="noopener noreferrer" ')
}

const { t, currentLocale } = useLocale()
const route = useRoute()
const router = useRouter()

// ─── State ────────────────────────────────────────────────────────────────────
// Fetched during SSR (keyed by slug) so the product content and meta are in the initial HTML.
const { data: fetchedProduct, pending: isLoading, error: fetchError } = await useAsyncData(
  () => `product-${route.params.slug}`,
  () => productService.getProductBySlug(route.params.slug as string),
  { watch: [() => route.params.slug] },
)
const product = computed<Record<string, any> | null>(() => (fetchedProduct.value as any)?.data || fetchedProduct.value || null)
const loadError = computed(() => !!fetchError.value || (!isLoading.value && !product.value))
if (import.meta.server && loadError.value) {
  // Only a genuine "not found" is a 404; an API outage must be a 503 so search engines retry instead of dropping the page
  const status = (fetchError.value as any)?.response?.status
  setResponseStatus(useRequestEvent()!, !fetchError.value || status === 404 ? 404 : 503)
}

// Cart & Wishlist
const { addToCart } = useCart()
const { toggleWishlist, items: wishlistItems } = useWishlist()
const isInWishlist = (productId: string) =>
  wishlistItems.value.some(item => String(item.id) === String(productId))

// Auth
const isAuthenticated = ref(authService.isAuthenticated())
const handleAuthChanged = () => { isAuthenticated.value = authService.isAuthenticated() }

// Image gallery
const currentImageIndex = ref(0)

// Tabs
const activeTab = ref('additional-info')
const tabs = computed(() => [
  { id: 'additional-info', label: t('productDetail.description') },
  { id: 'details', label: t('productDetail.specifications') },
  { id: 'fitment', label: t('productDetail.fitment') },
  { id: 'ratings', label: t('productDetail.reviews') },
])
const tabsEl = ref<HTMLElement | null>(null)
// Links higher up on the page ("Beoordelingen", "Bekijk de uitvoeringen") open their tab and bring it into view
const showTab = async (id: string) => {
  activeTab.value = id
  await nextTick()
  tabsEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// Quantity
const quantity = ref(1)

// Similar products
const similarProducts = ref<any[]>([])
const isLoadingSimilarProducts = ref(false)

// ─── Product Attributes ───────────────────────────────────────────────────────
interface AttributeValue {
  label: string
  price_adjustment: number
}
interface ProductAttribute {
  name: string
  values: AttributeValue[]
}

const attributes = ref<ProductAttribute[]>([])
// keyed by attribute name
const selectedAttributeValues = ref<Record<string, AttributeValue | null>>({})

const attributeSurcharge = computed(() =>
  Object.values(selectedAttributeValues.value).reduce(
    (sum, v) => sum + (v?.price_adjustment ?? 0),
    0,
  ),
)

const selectAttributeValue = (attr: ProductAttribute, e: Event) => {
  const label = (e.target as HTMLSelectElement).value
  const val = attr.values.find(v => v.label === label)
  selectedAttributeValues.value[attr.name] = val ?? null
}

const fetchAttributes = async () => {
  if (!product.value?.id) return
  try {
    const res = await productService.getProductAttributes(product.value.id)
    attributes.value = res ?? []
    for (const attr of attributes.value) {
      if (attr.values.length > 0) {
        selectedAttributeValues.value[attr.name] = attr.values[0]
      }
    }
  } catch {
    attributes.value = []
  }
}

// ─── Computed from raw API data ───────────────────────────────────────────────
// One entry per image: full-size url, small thumbnail and the backend alt text (falls back to the product name)
const productGallery = computed<{ url: string; thumb: string; alt: string }[]>(() => {
  const p = product.value
  if (!p) return []
  const name = p.name || ''
  const items: { url: string; thumb: string; alt: string }[] = []

  // images.all array (morphMany)
  if (Array.isArray(p.images?.all)) {
    for (const [i, img] of p.images.all.entries()) {
      const url = img.original_url || img.thumbnail_url || img.original || ''
      if (!url) continue
      items.push({
        url,
        thumb: img.thumbnail_url || img.thumbnail || url,
        alt: img.alt_text || (p.images.all.length > 1 ? `${name} ${i + 1}` : name),
      })
    }
  }
  // single image relation
  if (items.length === 0 && p.image) {
    const url = p.image.url || p.image.original || p.image.original_url
    if (url) items.push({ url, thumb: p.image.thumbnail || p.image.thumb_url || url, alt: p.image.alt_text || name })
  }
  if (items.length === 0 && p.image_url) items.push({ url: p.image_url, thumb: p.image_url, alt: name })
  // fallback placeholder
  if (items.length === 0) items.push({ url: '/images/placeholder-product.svg', thumb: '/images/placeholder-product.svg', alt: name })
  return items
})

const productImages = computed<string[]>(() => productGallery.value.map(i => i.url))

const currentImage = computed(() => productImages.value[currentImageIndex.value] || '')

const brandName = computed(() => {
  if (!product.value) return ''
  if (typeof product.value.brand === 'object' && product.value.brand?.name) return product.value.brand.name
  if (typeof product.value.brand === 'string') return product.value.brand
  return ''
})

const basePrice = computed(() => {
  if (!product.value) return 0
  const p = product.value
  if (p.has_discount && p.discounted_price != null) return parseFloat(p.discounted_price)
  return parseFloat(p.price) || 0
})

const price = computed(() => basePrice.value + attributeSurcharge.value)

const originalPrice = computed(() => {
  if (!product.value) return 0
  return parseFloat(product.value.price) || 0
})

const hasDiscount = computed(() => {
  if (!product.value) return false
  return product.value.has_discount === true && price.value < originalPrice.value
})

const discountPercent = computed(() => {
  if (!hasDiscount.value || !product.value) return 0
  const sale = parseFloat(product.value.sale_percentage)
  if (sale > 0) return Math.round(sale)
  if (originalPrice.value > 0 && price.value < originalPrice.value) {
    return Math.round(((originalPrice.value - price.value) / originalPrice.value) * 100)
  }
  return 0
})

const stockCount = computed(() => {
  if (!product.value) return 0
  const s = product.value.stock
  return typeof s === 'number' ? Math.max(0, s) : 0
})

const isOutOfStock = computed(() => stockCount.value <= 0)
const isLowStock = computed(() => stockCount.value > 0 && stockCount.value < 10)

// const stockStatusText = computed(() => {
//   if (isOutOfStock.value) return t('product.outOfStock')
//   if (isLowStock.value) {
//     return currentLocale.value === 'nl'
//       ? `Nog ${stockCount.value} op voorraad`
//       : `Only ${stockCount.value} left in stock`
//   }
//   return t('status.inStock')
// })

const stockStatusClass = computed(() => {
  if (isOutOfStock.value) return 'bg-red-100 text-red-600'
  if (isLowStock.value) return 'bg-orange-100 text-orange-600'
  return 'bg-orange-100 text-orange-600'
})

const productCode = computed(() => {
  if (!product.value) return ''
  return product.value.product_number || product.value.id?.slice(0, 8) || ''
})

const deliveryLabel = computed(() => {
  if (!product.value?.delivery_time) return ''
  const map: Record<string, string> = {
    'in-stock': 'Direct leverbaar',
    '1-2-days': '1-2 dagen',
    '2-5-days': '2-5 dagen',
    '5-10-days': '5-10 dagen',
    '1-2-weeks': '1-2 weken',
  }
  return map[product.value.delivery_time] || product.value.delivery_time
})

// ─── Format helpers ───────────────────────────────────────────────────────────
const formatPrice = (val: number) => val.toFixed(2).replace('.', ',')

// ─── Similar products ─────────────────────────────────────────────────────────
// Only what fits the car the visitor chose (or fits every car); a different car reloads them
const carStore = useCarVariantStore()
const chosenCar = computed(() => ({ variantId: carStore.selectedVariant?.id, modelId: carStore.selectedModel?.id }))
watch(chosenCar, () => loadSimilarProducts())

const loadSimilarProducts = async () => {
  if (!product.value) { similarProducts.value = []; return }
  isLoadingSimilarProducts.value = true
  try {
    similarProducts.value = await productService.getRelatedByProduct(product.value.id, 8, chosenCar.value)
  } catch {
    similarProducts.value = []
  } finally {
    isLoadingSimilarProducts.value = false
  }
}

// ─── Image gallery ────────────────────────────────────────────────────────────
const nextImage = () => {
  if (productImages.value.length > 1) {
    currentImageIndex.value = (currentImageIndex.value + 1) % productImages.value.length
  }
}
const prevImage = () => {
  if (productImages.value.length > 1) {
    currentImageIndex.value = currentImageIndex.value === 0 ? productImages.value.length - 1 : currentImageIndex.value - 1
  }
}
const selectImage = (index: number) => { currentImageIndex.value = index }

// Fullscreen image slider — click the main image to browse all product images full screen
const lightboxOpen = ref(false)
const openLightbox = () => { lightboxOpen.value = true }
const closeLightbox = () => { lightboxOpen.value = false }
const handleLightboxKeydown = (event: KeyboardEvent) => {
  if (!lightboxOpen.value) return
  if (event.key === 'Escape') closeLightbox()
  else if (event.key === 'ArrowRight') nextImage()
  else if (event.key === 'ArrowLeft') prevImage()
}

// ─── Quantity ─────────────────────────────────────────────────────────────────
const incrementQuantity = () => {
  quantity.value++
}
const decrementQuantity = () => {
  if (quantity.value > 1) quantity.value--
}

// ─── Cart actions ─────────────────────────────────────────────────────────────
const selectedAttributeLabels = computed<Record<string, string>>(() => {
  const result: Record<string, string> = {}
  for (const attr of attributes.value) {
    const val = selectedAttributeValues.value[attr.name]
    if (val) result[attr.name] = val.label
  }
  return result
})

const cartItem = computed(() => {
  if (!product.value) return null
  return {
    id: product.value.id,
    title: product.value.name,
    price: price.value,
    oldPrice: hasDiscount.value ? originalPrice.value : price.value,
    image: productImages.value[0],
    attributes: selectedAttributeLabels.value,
    price_adjustment: attributeSurcharge.value,
  }
})

const handleBuyNow = () => {
  if (!cartItem.value) return
  const qty = Math.max(1, quantity.value)
  quantity.value = qty
  addToCart(cartItem.value, qty, cartItem.value.attributes)
  router.push('/winkelwagen')
}

// ─── Wishlist ─────────────────────────────────────────────────────────────────
const handleToggleWishlist = async (e?: Event) => {
  e?.stopPropagation()
  e?.preventDefault()
  if (!product.value) return
  try {
    await toggleWishlist(product.value.id, {
      id: product.value.id,
      title: product.value.name,
      price: price.value,
      image: productImages.value[0],
    })
  } catch (error) {
    console.error('Failed to toggle wishlist:', error)
  }
}

// ─── Lifecycle ────────────────────────────────────────────────────────────────
onMounted(() => {
  window.addEventListener('auth-changed', handleAuthChanged as EventListener)
  window.addEventListener('storage', handleAuthChanged as EventListener)
  window.addEventListener('keydown', handleLightboxKeydown)
  // SSR-fetched product doesn't trigger the watcher below, so run its side effects once on mount
  if (product.value) onProductLoaded(product.value)
})

onBeforeUnmount(() => {
  window.removeEventListener('auth-changed', handleAuthChanged as EventListener)
  window.removeEventListener('storage', handleAuthChanged as EventListener)
  window.removeEventListener('keydown', handleLightboxKeydown)
})

// When product loads, fetch similar products and reset UI
const onProductLoaded = (p: Record<string, any> | null) => {
  if (p) {
    currentImageIndex.value = 0
    quantity.value = 1
    attributes.value = []
    selectedAttributeValues.value = {}
    loadSimilarProducts()
    fetchAttributes()
  }
}
watch(product, onProductLoaded)

// Absolute URLs in structured data (Google ignores relative offer URLs)
const siteOrigin = (useSiteConfig().url || useRequestURL().origin).replace(/\/$/, '')

useSchemaOrg([
  defineBreadcrumb({
    itemListElement: [
      { name: 'Home', item: '/' },
      { name: 'Producten', item: '/producten' },
      { name: () => product.value?.name || 'Product' },
    ],
  }),
  defineProduct({
    name: () => product.value?.name,
    description: () => (product.value?.short_description || product.value?.description || '').toString().replace(/<[^>]*>/g, '').slice(0, 5000) || undefined,
    image: () => productImages.value,
    sku: () => product.value?.product_number || product.value?.sku,
    mpn: () => (product.value?.is_oem ? product.value?.sku : undefined),
    gtin: () => product.value?.ean || undefined,
    brand: () => (brandName.value ? { '@type': 'Brand', name: brandName.value } : undefined),
    offers: () => ({
      price: basePrice.value.toFixed(2),
      priceCurrency: 'EUR',
      // While stock keeping is off the API sends no stock figure and every product on sale is orderable: InStock.
      // With stock keeping on, the figure decides.
      availability: typeof product.value?.stock !== 'number' || stockCount.value > 0
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      url: `${siteOrigin}/producten/${route.params.slug}`,
      // Shows the delivery cost under the price in Google (no delivery time is claimed)
      shippingDetails: typeof product.value?.shipping_cost_nl === 'number'
        ? {
            '@type': 'OfferShippingDetails',
            shippingRate: { '@type': 'MonetaryAmount', value: product.value.shipping_cost_nl.toFixed(2), currency: 'EUR' },
            shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'NL' },
          }
        : undefined,
    }),
  }),
])

// The enrichment writes page_title and meta_description (no stock or delivery claims in them).
// Fall back to the product name and the start of the description for products that have none.
const seoTitle = computed(() =>
  product.value?.page_title || (product.value ? `${product.value.name} | BimmerParts` : 'Product | BimmerParts'),
)
const seoDescription = computed(() =>
  product.value?.meta_description
  || (product.value?.short_description || product.value?.description || '').toString().replace(/<[^>]*>/g, '').slice(0, 160)
  || 'BMW & MINI onderdelen bij BimmerParts.',
)

// Mobile add-to-cart bar: visible while the main button is out of view, hidden again at the footer
const buyButtonEl = ref<HTMLButtonElement | null>(null)
const buyButtonVisible = ref(true)
const footerVisible = ref(false)
const showStickyBar = computed(() => !buyButtonVisible.value && !footerVisible.value)
let buyObserver: IntersectionObserver | null = null
let footerObserver: IntersectionObserver | null = null
watch(buyButtonEl, (el) => {
  buyObserver?.disconnect()
  if (!el || typeof IntersectionObserver === 'undefined') return
  buyObserver = new IntersectionObserver(([entry]) => { buyButtonVisible.value = entry.isIntersecting })
  buyObserver.observe(el)
})
onMounted(() => {
  const footer = document.querySelector('footer')
  if (!footer || typeof IntersectionObserver === 'undefined') return
  footerObserver = new IntersectionObserver(([entry]) => { footerVisible.value = entry.isIntersecting })
  footerObserver.observe(footer)
})
onBeforeUnmount(() => { buyObserver?.disconnect(); footerObserver?.disconnect() })

// The title already ends with the brand ("... | BimmerParts"), so the site's own title template must not add it again
useSeoMeta({
  titleTemplate: '%s',
  title: seoTitle,
  description: seoDescription,
  ogTitle: seoTitle,
  ogDescription: seoDescription,
  ogImage: () => productImages.value?.[0],
  // Without these, Twitter and others fall back to the site-wide default picture
  twitterTitle: seoTitle,
  twitterDescription: seoDescription,
  twitterImage: () => productImages.value?.[0],
})
</script>

<template>
  <div class="min-h-screen bg-white">

    <!-- Mobile: add-to-cart bar once the main button is out of view -->
    <ClientOnly>
      <Teleport to="body">
        <div
          v-if="product && showStickyBar"
          class="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] lg:hidden"
        >
          <div class="flex items-center gap-3">
            <div class="min-w-0 flex-1">
              <p class="truncate text-xs text-gray-500">{{ product.name }}</p>
              <p class="whitespace-nowrap text-lg font-bold leading-tight text-gray-900">&euro;{{ formatPrice(price) }}</p>
            </div>
            <button
              type="button"
              class="shrink-0 cursor-pointer rounded-full bg-orange-500 px-4 py-3 text-sm sm:px-6 sm:text-base font-semibold text-zinc-900 transition-colors hover:bg-orange-600"
              @click="buyButtonEl?.click()"
            >
              {{ t('productDetail.addToCart') }}
            </button>
          </div>
        </div>
      </Teleport>
    </ClientOnly>


    <!-- ── Loading Skeleton ── -->
    <div v-if="isLoading" class="container mx-auto px-3 sm:px-6 py-8">
      <!-- Breadcrumb skeleton -->
      <div class="mb-6 flex gap-2">
        <Skeleton class="h-4 w-12" />
        <Skeleton class="h-4 w-16" />
        <Skeleton class="h-4 w-40" />
      </div>
      <div class="border border-gray-200 rounded-lg p-3 sm:p-6">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-12">
          <!-- Image skeleton -->
          <div class="flex space-x-4">
            <div class="flex flex-col space-y-2">
              <Skeleton class="w-20 h-20 rounded-lg" />
              <Skeleton class="w-20 h-20 rounded-lg" />
              <Skeleton class="w-20 h-20 rounded-lg" />
            </div>
            <Skeleton class="flex-1 aspect-square rounded-lg" />
          </div>
          <!-- Info skeleton -->
          <div class="space-y-4">
            <Skeleton class="h-5 w-16" />
            <Skeleton class="h-8 w-3/4" />
            <Skeleton class="h-4 w-1/2" />
            <Skeleton class="h-10 w-32 mt-4" />
            <Skeleton class="h-4 w-48" />
            <Skeleton class="h-12 w-full mt-4" />
            <Skeleton class="h-12 w-full" />
          </div>
        </div>
      </div>
    </div>

    <!-- ── Error / Not Found ── -->
    <div v-else-if="loadError || !product" class="container mx-auto px-6 py-8 text-center">
      <h1 class="text-2xl font-bold text-gray-900 mb-4">{{ t('productDetail.productNotFound') }}</h1>
      <p class="text-gray-600 mb-6">{{ t('productDetail.productNotFoundDesc') }}</p>
      <NuxtLink to="/producten" class="bg-orange-500 text-zinc-900 px-6 py-3 rounded-lg hover:bg-orange-600 transition-colors">
        {{ t('common.backToProducts') }}
      </NuxtLink>
    </div>

    <!-- ── Product Content ── -->
    <div v-else class="container mx-auto px-3 sm:px-6 py-8">

      <!-- Breadcrumb -->
      <nav class="mb-6">
        <ol class="flex items-center space-x-2 text-sm text-gray-600">
          <li><NuxtLink to="/" class="hover:text-orange-500">{{ t('common.home') }}</NuxtLink></li>
          <li class="text-gray-400">/</li>
          <li><NuxtLink to="/producten" class="hover:text-orange-500">{{ t('common.products') }}</NuxtLink></li>
          <li class="text-gray-400">/</li>
          <li class="text-gray-900 truncate max-w-xs">{{ product.name }}</li>
        </ol>
      </nav>

      <!-- ════════════════════════════════════════════════════════════════════════
           Product Details Card
           ════════════════════════════════════════════════════════════════════════ -->
      <div class="border border-gray-200 rounded-lg p-3 sm:p-6 mb-16 overflow-hidden">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-12 min-w-0">

          <!-- ── Image Gallery ── -->
          <div class="flex space-x-4">
            <!-- Thumbnails -->
            <div class="flex flex-col items-center space-y-2">
              <button
                v-if="productImages.length > 1"
                @click="prevImage"
                class="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center hover:bg-gray-200 transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4 text-gray-600">
                  <path fill-rule="evenodd" d="M11.47 7.72a.75.75 0 011.06 0l7.5 7.5a.75.75 0 11-1.06 1.06L12 9.31l-6.97 6.97a.75.75 0 01-1.06-1.06l7.5-7.5z" clip-rule="evenodd"/>
                </svg>
              </button>
              <div class="flex flex-col space-y-2 max-h-80 overflow-y-auto scrollbar-hide">
                <button
                  v-for="(img, index) in productImages"
                  :key="index"
                  @click="selectImage(index)"
                  class="w-20 h-20 rounded-lg overflow-hidden border-2 transition-colors flex-shrink-0"
                  :class="currentImageIndex === index ? 'border-orange-500' : 'border-gray-200 hover:border-gray-300'"
                >
                  <img :src="productGallery[index]?.thumb || img" :alt="productGallery[index]?.alt || `${product.name} ${index + 1}`" loading="lazy" decoding="async" class="w-full h-full object-contain p-2" />
                </button>
              </div>
              <button
                v-if="productImages.length > 1"
                @click="nextImage"
                class="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center hover:bg-gray-200 transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4 text-gray-600">
                  <path fill-rule="evenodd" d="M12.53 16.28a.75.75 0 01-1.06 0l-7.5-7.5a.75.75 0 011.06-1.06L12 14.69l6.97-6.97a.75.75 0 111.06 1.06l-7.5 7.5z" clip-rule="evenodd"/>
                </svg>
              </button>
            </div>

            <!-- Main Image -->
            <button
              type="button"
              @click="openLightbox"
              class="relative aspect-square bg-gray-50 rounded-lg overflow-hidden flex-1 cursor-zoom-in group"
              :title="t('productDetail.viewFullscreen') || 'View fullscreen'"
            >
              <img :src="currentImage" :alt="productGallery[currentImageIndex]?.alt || product.name" fetchpriority="high" decoding="async" class="w-full h-full object-contain p-4 sm:p-6 md:p-8" />
              <span class="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-white/80 group-hover:bg-white flex items-center justify-center shadow-sm transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-4 h-4 text-gray-700">
                  <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                </svg>
              </span>
            </button>
          </div>

          <!-- ── Product Info ── -->
          <div class="space-y-6 min-w-0">

            <!-- Brand + Title + Meta -->
            <div class="min-w-0">
              <span class="text-lg font-normal text-gray-900 break-words">{{ brandName }}</span>
              <h1 class="text-2xl font-bold text-gray-900 -mt-2 mb-0 break-words">{{ product.name }}</h1>
              <div class="flex flex-col sm:flex-row sm:items-center mb-4 space-y-1 sm:space-y-0 min-w-0">
                <div class="flex flex-col min-[375px]:flex-row min-[375px]:items-center min-w-0 flex-wrap">
                  <button type="button" class="cursor-pointer text-left text-sm text-gray-900 underline break-words" @click="showTab('ratings')">{{ t('productDetail.reviews') }}</button>
                  <span class="text-sm text-gray-900 mx-1 hidden min-[375px]:inline">&bull;</span>
                  <span class="text-sm text-gray-900 hidden min-[375px]:inline break-words">{{ t('productDetail.brandOrigin') }}</span>
                  <img src="/images/Margin.png" alt="Flag" class="h-4 mx-1 hidden min-[375px]:inline flex-shrink-0" />
                </div>
                <div class="flex items-center min-[375px]:hidden min-w-0">
                  <span class="text-sm text-gray-900 break-words">{{ t('productDetail.brandOrigin') }}</span>
                  <img src="/images/Margin.png" alt="Flag" class="h-4 mx-1 flex-shrink-0" />
                </div>
                <div v-if="productCode" class=" flex items-center min-w-0">
                  <span class="text-sm text-gray-900 mx-1 sm:mx-1 flex-shrink-0">&bull;</span>
                  <span class="text-sm text-gray-900 font-bold underline ml-2 sm:ml-0 break-words">{{ t('productDetail.code') }}: #{{ productCode }}</span>
                </div>
                <div v-if="product.is_oem && product.sku" class="flex items-center min-w-0 ml-4">
                  <span class="text-sm text-gray-900 mx-1 sm:mx-1 flex-shrink-0">&bull;</span>
                  <span class="text-sm text-gray-500 ml-2 sm:ml-0 break-words">OEM: {{ product.sku }}</span>
                </div>
              </div>
            </div>

            <!-- Price -->
            <div class="space-y-2 min-w-0">
              <div v-if="hasDiscount" class="text-lg text-gray-500 line-through">{{ formatPrice(originalPrice) }}&euro;</div>
              <div class="flex items-baseline space-x-3 flex-wrap min-w-0">
                <span class="text-2xl font-bold text-gray-900">&euro;{{ formatPrice(price) }}</span>
                <span class="text-sm text-gray-600">{{ t('price.taxIncluded') }}</span>
              </div>
              <p v-if="hasDiscount" class="text-orange-500 flex flex-wrap items-center gap-2">
                <span>{{ t('price.youPay') }} {{ formatPrice(price) }} &euro;</span>
                <span class="border border-orange-300 rounded-lg px-2 py-1 bg-orange-50 whitespace-nowrap">-{{ discountPercent }}%</span>
              </p>
            </div>

            <!-- Fitment for the car chosen in the header -->
            <ProductFitment mode="status" :compatibility="product.compatibility" @show-list="showTab('fitment')" />

            <!-- Product Attributes -->
            <div v-if="attributes.length > 0" class="space-y-4">
              <div v-for="attr in attributes" :key="attr.name" class="space-y-1">
                <div class="flex items-center min-w-0">
                  <p class="text-sm text-gray-600 flex-shrink-0">{{ attr.name }}</p>
                  <div class="flex-1 border-t border-gray-200 ml-4 min-w-0"></div>
                </div>
                <select
                  :value="selectedAttributeValues[attr.name]?.label"
                  @change="(e) => selectAttributeValue(attr, e)"
                  class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                >
                  <option v-for="val in attr.values" :key="val.label" :value="val.label">
                    {{ val.price_adjustment > 0 ? `${val.label} (+€${val.price_adjustment.toFixed(2).replace('.', ',')})` : val.label }}
                  </option>
                </select>
              </div>
            </div>

            <!-- Quantity & Stock -->
            <div class="space-y-2 min-w-0">
              <div class="flex items-center min-w-0">
                <p class="text-sm text-gray-600 flex-shrink-0">{{ t('productDetail.quantity') }}</p>
                <div class="flex-1 border-t border-gray-200 ml-4 min-w-0"></div>
              </div>
              <div class="flex items-center space-x-4 min-w-0">
                <div class="flex items-center border border-gray-300 rounded-lg flex-shrink-0">
                  <button @click="decrementQuantity" class="px-3 py-2 hover:bg-gray-50">&minus;</button>
                  <input
                    v-model="quantity" type="number" min="1"
                    class="w-16 text-center border-0 focus:outline-none"
                  />
                  <button @click="incrementQuantity" class="px-3 py-2 hover:bg-gray-50">+</button>
                </div>
              </div>
            </div>


            <!-- Delivery Time -->
            <div v-if="deliveryLabel" class="flex items-center gap-2 text-sm text-gray-700">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" class="w-5 h-5 flex-shrink-0 text-orange-500">
                <path stroke-linecap="round" stroke-linejoin="round" d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
              </svg>
              <span>{{ currentLocale === 'nl' ? 'Levertijd' : 'Delivery time' }}: <strong>{{ deliveryLabel }}</strong></span>
            </div>

            <!-- Action Buttons -->
            <div class="flex flex-wrap gap-2 sm:gap-4">
              <button
                ref="buyButtonEl"
                @click="handleBuyNow"
                class="flex-1 min-w-0 bg-orange-500 text-zinc-900 py-2 px-3 sm:px-4 rounded-lg text-sm font-medium hover:bg-orange-600 transition-colors flex items-center justify-center space-x-1.5"
              >
                <ShoppingCart class="h-4 w-4 flex-shrink-0" />
                <span class="whitespace-nowrap">{{ t('productDetail.addToCart') }}</span>
              </button>
              <button
                @click="handleToggleWishlist($event)"
                type="button"
                class="px-3 sm:px-6 py-3 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 transition-colors flex items-center space-x-1 sm:space-x-2 flex-shrink-0 cursor-pointer"
                :class="isInWishlist(product.id) ? 'border-orange-500 bg-orange-50 text-orange-600' : 'hover:border-orange-300'"
                :title="isInWishlist(product.id) ? t('productDetail.removeFromWishlist') : t('productDetail.addToWishlist')"
              >
                <Heart
                  class="h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0"
                  :fill="isInWishlist(product.id) ? 'currentColor' : 'none'"
                />
              </button>
            </div>

          </div>
        </div>
      </div>

      <!-- ════════════════════════════════════════════════════════════════════════
           Product Tabs
           ════════════════════════════════════════════════════════════════════════ -->
      <div ref="tabsEl" class="border border-gray-200 rounded-lg p-3 sm:p-6 mb-16 overflow-hidden scroll-mt-[var(--header-h,65px)]">
        <!-- Tab Navigation -->
        <div class="border-b border-gray-200 overflow-x-auto">
          <nav class="flex space-x-4 sm:space-x-8 min-w-0">
            <button
              v-for="tab in tabs"
              :key="tab.id"
              @click="activeTab = tab.id"
              class="py-4 text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0"
              :class="activeTab === tab.id
                ? 'text-orange-500 border-b-2 border-orange-500'
                : 'text-gray-600 hover:text-gray-900'"
            >
              {{ tab.label }}
            </button>
          </nav>
        </div>

        <!-- Tab Content -->
        <div class="py-4 sm:py-8 min-w-0">
          <!-- Additional Information (HTML description) -->
          <div v-if="activeTab === 'additional-info'" class="prose max-w-none min-w-0">
            <div
              v-if="product.description"
              class="text-gray-700 leading-relaxed break-words"
              v-html="sanitizeDescription(product.description)"
            />
            <p v-else class="text-gray-500 italic">{{ t('productDetail.noDescription') }}</p>
          </div>

          <!-- Details / Specifications -->
          <div v-if="activeTab === 'details'" class="space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
              <div v-if="product.product_number" class="flex justify-between py-2 border-b border-gray-100 gap-2">
                <span class="font-medium text-gray-600">{{ t('productDetail.articleNumber') }}:</span>
                <span class="text-gray-900 text-right">{{ product.product_number }}</span>
              </div>
              <div v-if="product.is_oem && product.sku" class="flex justify-between py-2 border-b border-gray-100 gap-2">
                <span class="font-medium text-gray-600">OEM:</span>
                <span class="text-gray-900 text-right">{{ product.sku }}</span>
              </div>
              <div v-if="brandName" class="flex justify-between py-2 border-b border-gray-100 gap-2">
                <span class="font-medium text-gray-600">{{ t('productDetail.brand') }}:</span>
                <span class="text-gray-900 text-right">{{ brandName }}</span>
              </div>
              <div v-if="product.weight" class="flex justify-between py-2 border-b border-gray-100 gap-2">
                <span class="font-medium text-gray-600">{{ t('productDetail.weight') }}:</span>
                <span class="text-gray-900 text-right">{{ product.weight }} kg</span>
              </div>
              <div v-if="deliveryLabel" class="flex justify-between py-2 border-b border-gray-100 gap-2">
                <span class="font-medium text-gray-600">{{ t('productDetail.deliveryTime') }}:</span>
                <span class="text-gray-900 text-right">{{ deliveryLabel }}</span>
              </div>
              <div v-if="product.category?.name" class="flex justify-between py-2 border-b border-gray-100 gap-2">
                <span class="font-medium text-gray-600">{{ t('productDetail.category') }}:</span>
                <span class="text-gray-900 text-right">{{ product.category.name }}</span>
              </div>
              <div v-if="product.subcategory?.name" class="flex justify-between py-2 border-b border-gray-100 gap-2">
                <span class="font-medium text-gray-600">{{ t('productDetail.subcategory') }}:</span>
                <span class="text-gray-900 text-right">{{ product.subcategory.name }}</span>
              </div>
            </div>
            <div
              v-if="!product.product_number && !brandName && !product.weight && !product.sold_unit && !deliveryLabel"
              class="text-gray-500 italic"
            >
              {{ t('productDetail.noDetails') }}
            </div>
          </div>

          <!-- Fitment: hidden instead of left out, so the models stay in the server HTML for search engines -->
          <div v-show="activeTab === 'fitment'">
            <ProductFitment mode="list" :compatibility="product.compatibility" />
          </div>

          <!-- Ratings -->
          <div v-if="activeTab === 'ratings'">
            <ProductReviews :product-id="product.id" />
          </div>
        </div>
      </div>

      <!-- ════════════════════════════════════════════════════════════════════════
           Similar Products
           ════════════════════════════════════════════════════════════════════════ -->
      <div v-if="similarProducts.length > 0 || isLoadingSimilarProducts" class="mb-16 pt-10 border-t border-gray-200">
        <div class="flex items-center justify-between mb-6">
          <h2 class="text-xl font-bold text-gray-900">{{ t('productDetail.relatedProducts') }}</h2>
        </div>
        <div v-if="isLoadingSimilarProducts" class="text-center py-8">
          <p class="text-gray-600">{{ t('products.loading') }}</p>
        </div>
        <div v-else class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <NuxtLink
            v-for="sp in similarProducts"
            :key="sp.id"
            :to="sp.slug ? `/producten/${sp.slug}` : '#'"
            class="block"
          >
            <ProductCard :product="sp" />
          </NuxtLink>
        </div>
      </div>

    </div>

    <Teleport to="body">
      <div
        v-if="lightboxOpen"
        class="fixed inset-0 z-50 bg-black/90 flex items-center justify-center"
        @click.self="closeLightbox"
      >
        <button
          type="button"
          @click="closeLightbox"
          class="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          :aria-label="t('common.close') || 'Close'"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-6 h-6">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>

        <button
          v-if="productImages.length > 1"
          type="button"
          @click="prevImage"
          class="absolute left-2 sm:left-6 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          :aria-label="t('common.previous') || 'Previous'"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-6 h-6 sm:w-7 sm:h-7">
            <path d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <div class="flex flex-col items-center gap-4 max-w-3xl w-full px-16 sm:px-24">
          <img :src="currentImage" :alt="productGallery[currentImageIndex]?.alt || product?.name" class="max-h-[75vh] w-full object-contain" />
          <p v-if="productImages.length > 1" class="text-white/60 text-sm">{{ currentImageIndex + 1 }} / {{ productImages.length }}</p>
        </div>

        <button
          v-if="productImages.length > 1"
          type="button"
          @click="nextImage"
          class="absolute right-2 sm:right-6 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          :aria-label="t('common.next') || 'Next'"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-6 h-6 sm:w-7 sm:h-7">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </Teleport>

    <!-- Keeps the last content clear of the fixed mobile bar -->
    <div v-if="showStickyBar" class="h-20 lg:hidden" aria-hidden="true"></div>
  </div>
</template>

<style scoped>
.prose {
  color: #374151;
  line-height: 1.7;
}

.prose :deep(p) {
  margin-bottom: 1rem;
}

.prose :deep(ul) {
  list-style: disc;
  padding-left: 1.5rem;
  margin-bottom: 1rem;
}

.prose :deep(ol) {
  list-style: decimal;
  padding-left: 1.5rem;
  margin-bottom: 1rem;
}

.prose :deep(li) {
  margin-bottom: 0.25rem;
}

.prose :deep(strong) {
  font-weight: 600;
}

.prose :deep(a) {
  color: #d3ba74;
  text-decoration: underline;
}

.scrollbar-hide {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.scrollbar-hide::-webkit-scrollbar {
  display: none;
}
</style>
