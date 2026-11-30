<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch, computed } from 'vue'
import { SlidersHorizontal, X } from 'lucide-vue-next'
import ProductCard from '@/components/ProductCard.vue'
import ProductFilterSidebar from '@/components/ProductFilterSidebar.vue'
import ActiveFilters from '@/components/filters/ActiveFilters.vue'
import SortSelect from '@/components/filters/SortSelect.vue'
import { useProductFilters } from '@/composables/useProductFilters'
import { useProductFacets } from '@/composables/useProductFacets'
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

const siteUrl = useSiteConfig().url.replace(/\/$/, '')
const ogImage = `${siteUrl}/images/hero.jpg`

// ─── URL query param sync ─────────────────────────────────────────────────────
const route = useRoute()
const router = useRouter()

const currentPage = ref(Number(route.query.page) || 1)
const searchQuery = computed(() => (route.query.search as string) || '')
const { activeFilters, clearAll, clearCar, carLabel, apiFilters, withBrandIds, apiSort, sort, sortOptions, setSort } = useProductFilters()
const { fetchFacets } = useProductFacets()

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
  const query = (key: string) => (route.query[key] as string) || ''
  if (query('subcategory')) return categoryStore.getSubcategoryBySlug(query('subcategory'))?.name ?? query('subcategory')
  if (query('product_category')) return categoryStore.getProductCategoryById(query('product_category'))?.name ?? ''
  if (query('main_category')) return categoryStore.getMainCategoryById(query('main_category'))?.name ?? ''
  return ''
})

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
  return !!(q.search || q.price_min || q.price_max || q.car || q.oem || q.sort || String(q.brand ?? '').includes(',') || activeCount > 1)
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

// While the filter panel covers the screen, the page behind it does not scroll; Escape closes it
const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') showMobileFilters.value = false }
watch(showMobileFilters, (open) => {
  if (!import.meta.client) return
  document.documentElement.style.overflow = open ? 'hidden' : ''
  if (open) window.addEventListener('keydown', closeOnEscape)
  else window.removeEventListener('keydown', closeOnEscape)
})
onBeforeUnmount(() => {
  document.documentElement.style.overflow = ''
  window.removeEventListener('keydown', closeOnEscape)
})

const getCacheKey = (page: number) => JSON.stringify([page, apiSort.value, apiFilters.value])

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
    const sortKey = apiSort.value
    const model = new Product()
      .filter(await withBrandIds(apiFilters.value))
      .include([ProductIncludes.IMAGE, ProductIncludes.BRAND])
      .page(page)
      .limit(50)
    if (sortKey) model.sort(sortKey.replace('!', ''), sortKey.startsWith('!') ? 'DESC' : 'ASC')

    const response = await model.all()

    const newProducts: ProductType[] = Array.isArray(response) ? response : response?.data ?? []
    const newMeta = response?.meta ?? meta.value

    cache.set(cacheKey, { products: newProducts, meta: newMeta })

    // Only show the answer that belongs to the filters as they are now: an older request can finish later
    if (cacheKey === getCacheKey(currentPage.value)) {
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
// One watcher for page, order and filters (address and chosen car)
watch(() => getCacheKey(Number(route.query.page) || 1), () => {
  // Leaving the page also changes the address; there is nothing to load then
  if (route.path !== '/producten') return
  currentPage.value = Number(route.query.page) || 1
  cache.clear()
  loadProducts(currentPage.value)
})

// Another car starts at the first page again
watch(() => [carVariantStore.selectedVariant, carVariantStore.selectedModel], () => {
  if (route.query.page) router.replace({ query: { ...route.query, page: undefined } })
})

// The counts in the filter panel follow the filters
watch(() => JSON.stringify(apiFilters.value), async () => {
  fetchFacets(await withBrandIds(apiFilters.value))
})

watch(products, () => {
  if (!isLoading.value) prefetchAdjacentPages()
})

// Initial listing is fetched during SSR (query-param filters only; a selected car lives in
// client-side store state) so product links are in the initial HTML for crawlers.
const initialKey = `products-${route.fullPath}`
const { data: initial } = await useAsyncData(initialKey, async () => {
  await fetchProducts(currentPage.value, getCacheKey(currentPage.value), false)
  // Plain objects only: the payload serializer rejects class instances
  return JSON.parse(JSON.stringify({ products: products.value, meta: meta.value }))
})

// On hydration the handler doesn't re-run, so restore its result from the payload.
if (initial.value) {
  products.value = initial.value.products
  meta.value = initial.value.meta
  cache.set(getCacheKey(currentPage.value), { products: initial.value.products, meta: initial.value.meta })
  isLoading.value = false
  isInitialLoad.value = false
}

onMounted(async () => {
  // A car chosen client-side (store) changes the filter, so refetch if we have one.
  if (carVariantStore.selectedVariant || carVariantStore.selectedModel) loadProducts(currentPage.value)
  fetchFacets(await withBrandIds(apiFilters.value))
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
          <div class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3 lg:gap-4">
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
        <aside class="hidden lg:block w-64 shrink-0 h-fit">
          <ProductFilterSidebar />
        </aside>

        <!-- ── Product Grid ── -->
        <main class="flex-1 min-w-0">
          <h1 class="text-xl sm:text-2xl font-bold text-gray-900 mb-3">
            {{ searchQuery ? `Zoekresultaten voor “${searchQuery}”` : activeCategoryLabel || 'BMW & MINI onderdelen' }}
          </h1>

          <!-- Phone: the filter button stays in reach while scrolling -->
          <div class="lg:hidden sticky top-[var(--header-h,65px)] z-20 -mx-3 px-3 sm:-mx-6 sm:px-6 py-2 bg-gray-50 flex items-center justify-between gap-3">
            <button
              type="button"
              aria-haspopup="dialog"
              class="flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-stripe-dark px-5 text-sm font-semibold text-white"
              @click="showMobileFilters = true"
            >
              <SlidersHorizontal class="w-4 h-4" aria-hidden="true" />
              Filters<template v-if="activeFilters.length"> ({{ activeFilters.length }})</template>
            </button>
            <SortSelect :model-value="sort" :options="sortOptions" class="min-w-0" @update:model-value="setSort" />
          </div>

          <ActiveFilters />

          <div class="mb-3 flex items-center justify-between gap-3">
            <p class="text-sm text-gray-500">
              {{ meta.total }} {{ meta.total === 1 ? 'resultaat' : 'resultaten' }}
              <span v-if="meta.total > meta.per_page" class="hidden sm:inline">({{ meta.from }}–{{ meta.to }} getoond)</span>
            </p>
            <SortSelect :model-value="sort" :options="sortOptions" label="Sorteren op" class="hidden lg:flex" @update:model-value="setSort" />
          </div>
          <!-- Error -->
          <div v-if="apiError" class="text-center py-12 text-red-500 text-sm">{{ apiError }}</div>

          <!-- Empty -->
          <div v-else-if="!isLoading && products.length === 0" class="text-center py-16 text-gray-500 text-sm">
            <template v-if="searchQuery && activeFilters.length === 1">
              <p class="font-medium text-gray-700">Geen producten gevonden voor "{{ searchQuery }}".</p>
              <p class="mt-1">Controleer de spelling of het artikelnummer, of zoek op een deel ervan.</p>
              <NuxtLink to="/contact" class="mt-3 inline-block text-orange-700 underline">Niet gevonden wat je zoekt? Neem contact met ons op</NuxtLink>
            </template>
            <template v-else>Geen producten gevonden.</template>
            <div v-if="activeFilters.length" class="mt-4 flex flex-wrap justify-center gap-3">
              <button v-if="carLabel" type="button" class="min-h-11 cursor-pointer rounded-full bg-stripe-dark px-5 font-semibold text-white hover:bg-[#3a464d]" @click="clearCar">Zoek zonder je auto</button>
              <button type="button" class="min-h-11 cursor-pointer rounded-full border border-gray-300 bg-white px-5 font-semibold text-gray-800 hover:border-stripe-dark" @click="clearAll">Alle filters wissen</button>
            </div>
          </div>

          <!-- Cards -->
          <div
            class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3 lg:gap-4 transition-opacity duration-150"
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
              <PaginationContent v-slot="{ items }" class="flex-wrap justify-center">
                <PaginationFirst aria-label="Eerste pagina" class="hidden sm:inline-flex" />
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
                <PaginationLast aria-label="Laatste pagina" class="hidden sm:inline-flex" />
              </PaginationContent>
            </Pagination>
          </div>
        </main>
      </div>

    </div>

    <!-- Phone: full screen filter panel -->
    <Teleport to="body">
      <Transition name="slide-up">
        <div
          v-if="showMobileFilters"
          role="dialog"
          aria-modal="true"
          aria-label="Filters"
          class="fixed inset-0 z-[100] lg:hidden bg-white flex flex-col"
        >
          <div class="flex items-center justify-between border-b border-gray-200 px-4 py-2">
            <h2 class="text-lg font-bold text-gray-900">Filters</h2>
            <button
              type="button"
              aria-label="Filters sluiten"
              class="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-gray-600 hover:bg-gray-100"
              @click="showMobileFilters = false"
            >
              <X class="w-5 h-5" />
            </button>
          </div>

          <div class="flex-1 overflow-y-auto overscroll-contain px-4 pb-6">
            <ProductFilterSidebar sheet @choose-car="showMobileFilters = false" />
          </div>

          <div class="flex items-center gap-3 border-t border-gray-200 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <button
              v-if="activeFilters.length"
              type="button"
              class="min-h-12 cursor-pointer px-2 text-sm font-semibold text-gray-800 underline underline-offset-4"
              @click="clearAll"
            >
              Wissen
            </button>
            <button
              type="button"
              class="min-h-12 flex-1 cursor-pointer rounded-full bg-orange-500 px-5 text-base font-bold text-zinc-900 hover:bg-orange-600"
              @click="showMobileFilters = false"
            >
              {{ isLoading ? 'Producten laden...' : `Toon ${meta.total} ${meta.total === 1 ? 'product' : 'producten'}` }}
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.slide-up-enter-active, .slide-up-leave-active { transition: transform 0.25s ease; }
.slide-up-enter-from, .slide-up-leave-to { transform: translateY(100%); }
</style>
