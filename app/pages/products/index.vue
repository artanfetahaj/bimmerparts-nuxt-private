<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue'
import { SlidersHorizontal, X } from 'lucide-vue-next'
import ProductCard from '@/components/ProductCard.vue'
import ProductFilterSidebar from '@/components/ProductFilterSidebar.vue'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationFirst,
  PaginationItem,
  PaginationLast,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import { Product, ProductIncludes, ProductFilterKey } from '@/models/Product'
import type { Product as ProductType } from '@/models/Product'
import { useCarVariantStore } from '@/stores/car-variant.store'
import { useCategoryStore } from '@/stores/category.store'
import { RouteName } from '@/enums/RouteName'
import { getProductBrands } from '@/services/productBrand'

const siteUrl = useSiteConfig().url.replace(/\/$/, '')
const ogImage = `${siteUrl}/images/hero.jpg`

// ─── URL query param sync ─────────────────────────────────────────────────────
const route = useRoute()
const router = useRouter()

const currentPage = ref(Number(route.query.page) || 1)
const searchQuery = ref<string>((route.query.search as string) || '')
const mainCategoryFilter = ref<string>((route.query.main_category as string) || '')
const productCategoryFilter = ref<string>((route.query.product_category as string) || '')
const subcategoryFilter = ref<string>((route.query.subcategory as string) || '')
const brandFilter = ref<string>((route.query.brand as string) || '')
const carModelFilter = ref<string>((route.query.car_model as string) || '')
const priceMinFilter = ref<number | null>(route.query.price_min ? Number(route.query.price_min) : null)
const priceMaxFilter = ref<number | null>(route.query.price_max ? Number(route.query.price_max) : null)

// ─── State ────────────────────────────────────────────────────────────────────
const products = ref<ProductType[]>([])
const isLoading = ref(true)
const isInitialLoad = ref(true)
const apiError = ref<string | null>(null)
const meta = ref({
  current_page: 1,
  last_page: 1,
  per_page: 50,
  total: 0,
  from: 0,
  to: 0,
})

// ─── Category filter label (resolved from store — no extra fetch needed) ──────
const categoryStore = useCategoryStore()

const activeCategoryLabel = computed(() => {
  if (subcategoryFilter.value) {
    return categoryStore.getSubcategoryBySlug(subcategoryFilter.value)?.name ?? subcategoryFilter.value
  }
  if (productCategoryFilter.value) {
    return categoryStore.getProductCategoryById(productCategoryFilter.value)?.name ?? productCategoryFilter.value
  }
  if (mainCategoryFilter.value) {
    return categoryStore.getMainCategoryById(mainCategoryFilter.value)?.name ?? mainCategoryFilter.value
  }
  return ''
})

const hasCategoryFilter = computed(() => !!(mainCategoryFilter.value || productCategoryFilter.value || subcategoryFilter.value))

function clearCategoryFilter() {
  const query = { ...route.query }
  delete query.main_category
  delete query.product_category
  delete query.subcategory
  delete query.page
  router.replace({ query })
}

// ─── SEO ──────────────────────────────────────────────────────────────────────
// Category pages are indexable with a canonical that keeps only that single filter (+ page).
// Search, price and combined-filter URLs are near-duplicates, so they are noindexed.
await callOnce('categories', () => categoryStore.fetchCategories())

const SINGLE_INDEXABLE_FILTERS = ['main_category', 'product_category', 'subcategory', 'brand', 'car_model'] as const

const seoFilter = computed(() => {
  const active = SINGLE_INDEXABLE_FILTERS.filter(k => route.query[k])
  return active.length === 1 ? { key: active[0], value: String(route.query[active[0]]) } : null
})

const isThinPage = computed(() => {
  const q = route.query
  const activeCount = SINGLE_INDEXABLE_FILTERS.filter(k => q[k]).length
  return !!(q.search || q.price_min || q.price_max || q.car || activeCount > 1)
})

const canonicalUrl = computed(() => {
  const params = new URLSearchParams()
  if (!isThinPage.value && seoFilter.value) params.set(seoFilter.value.key, seoFilter.value.value)
  if (!isThinPage.value && currentPage.value > 1) params.set('page', String(currentPage.value))
  const qs = params.toString()
  return `${siteUrl}/producten${qs ? `?${qs}` : ''}`
})

const seoTitle = computed(() => {
  const base = activeCategoryLabel.value
    ? `${activeCategoryLabel.value} kopen`
    : 'BMW & MINI onderdelen'
  return `${base}${currentPage.value > 1 ? ` – pagina ${currentPage.value}` : ''} | BimmerParts`
})

const seoDescription = computed(() =>
  activeCategoryLabel.value
    ? `${activeCategoryLabel.value} voor BMW en MINI. Originele en aftermarket onderdelen, snel geleverd door BimmerParts.`
    : 'Ontdek ons uitgebreide assortiment originele en aftermarket BMW en MINI onderdelen. Filter op model, categorie of merk.',
)

useSeoMeta({
  title: seoTitle,
  description: seoDescription,
  ogTitle: seoTitle,
  ogDescription: seoDescription,
  ogImage,
  twitterImage: ogImage,
  robots: () => (isThinPage.value ? 'noindex, follow' : 'index, follow'),
})
useHead({ link: [{ rel: 'canonical', href: () => canonicalUrl.value, key: 'canonical' }] })

// ─── Cache ────────────────────────────────────────────────────────────────────
const cache = new Map<string, { products: ProductType[]; meta: typeof meta.value }>()

const carVariantStore = useCarVariantStore()
const showMobileFilters = ref(false)

const getCacheKey = (page: number) =>
  JSON.stringify({
    page,
    variant: carVariantStore.selectedVariant?.id ?? null,
    model: carVariantStore.selectedModel?.id ?? null,
    search: searchQuery.value || null,
    main_category: mainCategoryFilter.value || null,
    product_category: productCategoryFilter.value || null,
    subcategory: subcategoryFilter.value || null,
    brand: brandFilter.value || null,
    car_model: carModelFilter.value || null,
    price_min: priceMinFilter.value ?? null,
    price_max: priceMaxFilter.value ?? null,
  })

// ─── Load ─────────────────────────────────────────────────────────────────────
const loadProducts = async (page: number = 1) => {
  const cacheKey = getCacheKey(page)

  if (cache.has(cacheKey)) {
    const cached = cache.get(cacheKey)!
    products.value = cached.products
    meta.value = cached.meta
    currentPage.value = page
    isLoading.value = false
    isInitialLoad.value = false
    fetchProducts(page, cacheKey, /* silent */ true)
    return
  }

  isLoading.value = true
  apiError.value = null
  await fetchProducts(page, cacheKey, false)
}

const fetchProducts = async (page: number, cacheKey: string, silent: boolean) => {
  if (!silent) {
    isLoading.value = true
    apiError.value = null
  }

  try {
    const model = new Product()
      .filter({
        car_variants: carVariantStore.selectedVariant?.id ? [carVariantStore.selectedVariant.id] : undefined,
        car_model: carVariantStore.selectedModel?.id || carModelFilter.value || undefined,
        search: searchQuery.value || undefined,
        main_category: mainCategoryFilter.value || undefined,
        product_category: productCategoryFilter.value || undefined,
        subcategory: subcategoryFilter.value || undefined,
        brand: brandFilter.value || undefined,
        price_min: priceMinFilter.value ?? undefined,
        price_max: priceMaxFilter.value ?? undefined,
      })
      .include([ProductIncludes.IMAGE, ProductIncludes.BRAND])
      .page(page)
      .limit(50)

    const response = await model.all()

    const newProducts: ProductType[] = Array.isArray(response) ? response : response?.data ?? []
    const newMeta = response?.meta ?? meta.value

    cache.set(cacheKey, { products: newProducts, meta: newMeta })

    if (page === currentPage.value) {
      products.value = newProducts
      meta.value = newMeta
    }
  } catch (err) {
    if (!silent) {
      console.error('Failed to load products:', err)
      apiError.value = 'Failed to load products. Please try again later.'
    }
  } finally {
    if (!silent) {
      isLoading.value = false
      isInitialLoad.value = false
    }
  }
}

// ─── Prefetch adjacent pages ──────────────────────────────────────────────────
const prefetchAdjacentPages = () => {
  const next = currentPage.value + 1
  const prev = currentPage.value - 1
  if (next <= meta.value.last_page && !cache.has(getCacheKey(next))) {
    fetchProducts(next, getCacheKey(next), true)
  }
  if (prev >= 1 && !cache.has(getCacheKey(prev))) {
    fetchProducts(prev, getCacheKey(prev), true)
  }
}

// ─── Pagination ───────────────────────────────────────────────────────────────
const goToPage = (page: number) => {
  if (page < 1 || page > meta.value.last_page || page === currentPage.value) return
  router.replace({ query: { ...route.query, page: page === 1 ? undefined : page } })
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

// ─── Watchers ────────────────────────────────────────────────────────────────
watch(() => route.query.page, (val) => {
  const page = Number(val) || 1
  if (page !== currentPage.value) {
    currentPage.value = page
    loadProducts(page)
  }
})

watch(() => route.query.search, (val) => {
  const newSearch = (val as string) || ''
  if (newSearch !== searchQuery.value) {
    searchQuery.value = newSearch
    cache.clear()
    currentPage.value = 1
    loadProducts(1)
  }
})

watch(
  () => [route.query.main_category, route.query.product_category, route.query.subcategory],
  ([newMainCat, newProdCat, newSubcat]) => {
    const mc = (newMainCat as string) || ''
    const pc = (newProdCat as string) || ''
    const sc = (newSubcat as string) || ''
    if (mc !== mainCategoryFilter.value || pc !== productCategoryFilter.value || sc !== subcategoryFilter.value) {
      mainCategoryFilter.value = mc
      productCategoryFilter.value = pc
      subcategoryFilter.value = sc
      cache.clear()
      currentPage.value = 1
      loadProducts(1)
    }
  },
)

watch(
  () => [route.query.brand, route.query.car_model, route.query.price_min, route.query.price_max],
  async ([newBrand, newCarModel, newPriceMin, newPriceMax]) => {
    const b = (newBrand as string) || ''
    const cm = (newCarModel as string) || ''
    const pMin = newPriceMin ? Number(newPriceMin) : null
    const pMax = newPriceMax ? Number(newPriceMax) : null
    if (
      b !== brandFilter.value ||
      cm !== carModelFilter.value ||
      pMin !== priceMinFilter.value ||
      pMax !== priceMaxFilter.value
    ) {
      brandFilter.value = b
      carModelFilter.value = cm
      priceMinFilter.value = pMin
      priceMaxFilter.value = pMax
      await resolveBrandFilter()
      cache.clear()
      currentPage.value = 1
      loadProducts(1)
    }
  },
)

watch(() => carVariantStore.selectedVariant, () => {
  cache.clear()
  router.replace({ query: { ...route.query, page: undefined } })
  currentPage.value = 1
  loadProducts(1)
})

watch(() => carVariantStore.selectedModel, () => {
  cache.clear()
  currentPage.value = 1
  loadProducts(1)
})

watch(products, () => {
  if (!isLoading.value) prefetchAdjacentPages()
})

// ─── Brand name → UUID resolution ────────────────────────────────────────────
// Marketing pages (e.g. /eventuri) link with ?brand=BrandName. The API filter
// expects a UUID, so we resolve the name/slug to an id before the first load.
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function resolveBrandFilter(): Promise<void> {
  const raw = brandFilter.value
  if (!raw || ID_RE.test(raw)) return

  try {
    const brands = await getProductBrands()
    const match = brands.find(
      b => b.name.toLowerCase() === raw.toLowerCase() || b.slug.toLowerCase() === raw.toLowerCase(),
    )
    if (match) brandFilter.value = match.id
  } catch {
    // silently fall through — filter stays as-is and API will return nothing
  }
}

// Initial listing is fetched during SSR (query-param filters only; a selected car lives in
// client-side store state) so product links are in the initial HTML for crawlers.
const initialKey = `products-${route.fullPath}`
const { data: initial } = await useAsyncData(initialKey, async () => {
  await resolveBrandFilter()
  await fetchProducts(currentPage.value, getCacheKey(currentPage.value), false)
  // Plain objects only: the payload serializer rejects class instances
  return JSON.parse(JSON.stringify({ products: products.value, meta: meta.value, brand: brandFilter.value }))
})

// On hydration the handler doesn't re-run, so restore its result from the payload.
if (initial.value) {
  products.value = initial.value.products
  meta.value = initial.value.meta
  brandFilter.value = initial.value.brand
  cache.set(getCacheKey(currentPage.value), { products: initial.value.products, meta: initial.value.meta })
  isLoading.value = false
  isInitialLoad.value = false
}

onMounted(() => {
  // A car chosen client-side (store) changes the filter, so refetch if we have one.
  if (carVariantStore.selectedVariant || carVariantStore.selectedModel) loadProducts(currentPage.value)
})
</script>

<template>
  <div class="min-h-screen bg-gray-50">
    <div class="container mx-auto px-3 sm:px-6 py-2 sm:py-4">

      <!-- ── Skeleton (initial load only) ── -->
      <div v-if="isLoading && isInitialLoad" class="flex gap-8">
        <aside class="hidden lg:block w-64 shrink-0">
          <div class="bg-white rounded-lg shadow-sm p-5">
            <Skeleton class="h-6 w-24 mb-4" />
            <Skeleton class="h-px w-full mb-4" />
            <Skeleton class="h-5 w-16 mb-3" />
            <Skeleton class="h-6 w-full mb-2" />
            <Skeleton class="h-4 w-full mb-4" />
            <Skeleton class="h-px w-full mb-4" />
            <Skeleton class="h-5 w-16 mb-3" />
            <Skeleton class="h-px w-full mb-4" />
            <Skeleton class="h-5 w-20 mb-3" />
            <Skeleton class="h-px w-full mb-4" />
            <Skeleton class="h-5 w-16" />
          </div>
        </aside>
        <main class="flex-1 min-w-0">
          <Skeleton class="h-4 w-40 mb-3" />
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3 lg:gap-4">
            <div v-for="n in 12" :key="n" class="bg-white rounded-lg shadow-sm overflow-hidden">
              <Skeleton class="w-full h-40" />
              <div class="p-3 space-y-2">
                <Skeleton class="h-4 w-full" />
                <Skeleton class="h-4 w-3/4" />
                <Skeleton class="h-5 w-1/2 mt-3" />
              </div>
            </div>
          </div>
        </main>
      </div>

      <!-- ── Content ── -->
      <div v-else class="flex gap-3 lg:gap-8">

        <!-- ── Sidebar ── -->
        <aside class="hidden lg:block w-64 shrink-0 h-fit sticky top-[calc(var(--header-h)+1rem)]">
          <ProductFilterSidebar />
        </aside>

        <!-- ── Product Grid ── -->
        <main class="flex-1 min-w-0">
          <h1 class="text-xl sm:text-2xl font-bold text-gray-900 mb-3">
            {{ activeCategoryLabel || 'BMW & MINI onderdelen' }}
          </h1>

          <!-- Search Query Display -->
          <div v-if="searchQuery" class="mb-4 flex items-center gap-2 text-sm">
            <span class="text-gray-600">Zoekresultaten voor:</span>
            <span class="font-medium text-gray-900">"{{ searchQuery }}"</span>
            <span class="text-gray-500">&middot; {{ meta.total }} {{ meta.total === 1 ? 'resultaat' : 'resultaten' }}</span>
            <button
              @click="router.push({ name: RouteName.PRODUCTS })"
              class="text-orange-600 hover:text-orange-700 underline"
            >
              Zoekopdracht wissen
            </button>
          </div>

          <!-- Category Filter Display -->
          <div v-if="hasCategoryFilter" class="mb-4 flex items-center gap-2 text-sm">
            <span class="text-gray-600">Categorie:</span>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 font-medium">
              {{ activeCategoryLabel }}
              <button @click="clearCategoryFilter" class="hover:text-orange-900" aria-label="Categorie filter wissen">
                &times;
              </button>
            </span>
          </div>
          <div class="flex items-center justify-between mb-3">
            <p class="text-sm text-gray-500">
              {{ meta.total }} resultaten
              <span v-if="meta.total > meta.per_page">({{ meta.from }}–{{ meta.to }} getoond)</span>
            </p>
            <button
              @click="showMobileFilters = true"
              class="lg:hidden flex items-center gap-2 px-4 py-2 rounded-full border border-gray-300 text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 transition-colors"
            >
              <SlidersHorizontal class="w-4 h-4" />
              Filters
            </button>
          </div>
          <!-- Error -->
          <div v-if="apiError" class="text-center py-12 text-red-500 text-sm">{{ apiError }}</div>

          <!-- Empty -->
          <div v-else-if="!isLoading && products.length === 0" class="text-center py-16 text-gray-500 text-sm">
            <template v-if="searchQuery">
              <p class="font-medium text-gray-700">Geen producten gevonden voor "{{ searchQuery }}".</p>
              <p class="mt-1">Controleer de spelling of het artikelnummer, of zoek op een deel ervan.</p>
              <NuxtLink to="/contact" class="mt-3 inline-block text-orange-700 underline">Niet gevonden wat u zoekt? Neem contact met ons op</NuxtLink>
            </template>
            <template v-else>Geen producten gevonden.</template>
          </div>

          <!-- Cards -->
          <div
            class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3 lg:gap-4 transition-opacity duration-150"
            :class="isLoading && !isInitialLoad ? 'opacity-50 pointer-events-none' : 'opacity-100'"
          >
            <NuxtLink
              v-for="product in products"
              :key="product.id"
              :to="product.slug ? `/producten/${product.slug}` : '#'"
              class="block"
            >
              <ProductCard :product="product" />
            </NuxtLink>
          </div>

          <!-- ── Pagination ── -->
          <div v-if="meta.last_page > 1" class="mt-8">
            <Pagination
              :total="meta.total"
              :items-per-page="meta.per_page"
              :page="currentPage"
              :sibling-count="1"
              show-edges
              @update:page="goToPage"
            >
              <PaginationContent v-slot="{ items }">
                <PaginationFirst aria-label="Eerste pagina" />
                <PaginationPrevious aria-label="Vorige pagina" />
                <template v-for="item in items" :key="item.type === 'page' ? item.value : `ellipsis-${item.key}`">
                  <PaginationItem
                    v-if="item.type === 'page'"
                    :value="item.value"
                    :is-active="item.value === currentPage"
                    :aria-label="`Pagina ${item.value}`"
                  >
                    {{ item.value }}
                  </PaginationItem>
                  <PaginationEllipsis v-else />
                </template>
                <PaginationNext aria-label="Volgende pagina" />
                <PaginationLast aria-label="Laatste pagina" />
              </PaginationContent>
            </Pagination>
          </div>
        </main>
      </div>

    </div>

    <!-- Mobile filter drawer -->
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="showMobileFilters"
          class="fixed inset-0 z-[99] bg-black/40 lg:hidden"
          @click="showMobileFilters = false"
        />
      </Transition>
      <Transition name="slide-right">
        <div
          v-if="showMobileFilters"
          class="fixed top-0 right-0 bottom-0 z-[100] lg:hidden bg-white w-[85vw] max-w-sm flex flex-col"
        >
          <div class="flex items-center justify-between px-5 pt-4 pb-3 border-b border-gray-100">
            <span class="text-base font-bold text-gray-900">Filters</span>
            <button
              @click="showMobileFilters = false"
              class="w-8 h-8 flex items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 transition-colors"
            >
              <X class="w-5 h-5" />
            </button>
          </div>
          <div class="overflow-y-auto flex-1 px-2 pb-6">
            <ProductFilterSidebar />
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity 0.25s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.slide-right-enter-active, .slide-right-leave-active { transition: transform 0.3s ease; }
.slide-right-enter-from, .slide-right-leave-to { transform: translateX(100%); }
</style>
