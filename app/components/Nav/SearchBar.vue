<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { Search, Loader2, Folder, Tag } from 'lucide-vue-next'
import { Input } from '../ui/input'
import { useLocale } from '../../stores/locale'
import { Product } from '@/models/Product'
import { useCategoryStore } from '@/stores/category.store'
import { useProductFilters } from '@/composables/useProductFilters'
import { getProductBrands } from '@/services/productBrand'

const { t } = useLocale()
const router = useRouter()
const route = useRoute()
const categoryStore = useCategoryStore()
// The results page also filters on the chosen car, so the suggestions do the same and say so
const { brands, carLabel, apiFilters } = useProductFilters()

const searchQuery = ref((route.query.search as string) || '')
const results = ref<any[]>([])
const total = ref(0)
let request = 0
const isOpen = ref(false)
const isLoading = ref(false)
const activeIndex = ref(-1)
const wrapperRef = ref<HTMLElement | null>(null)
const dropdownRef = ref<HTMLElement | null>(null)

let debounceTimer: ReturnType<typeof setTimeout> | null = null

async function fetchResults(query: string) {
  if (query.trim().length < 2) {
    results.value = []
    isOpen.value = false
    return
  }

  const current = ++request
  isLoading.value = true
  isOpen.value = true
  if (brands.value.length === 0) getProductBrands().then((list) => { brands.value = list }).catch(() => {})

  try {
    const { car_variants, car_model } = apiFilters.value
    const response = await new Product()
      .filter({ search: query.trim(), ...(car_variants ? { car_variants } : {}), ...(car_model ? { car_model } : {}) })
      .limit(4)
      .all()
    // Typing goes on while the answer is on its way: only the newest question counts
    if (current !== request) return
    total.value = (response as any)?.meta?.total ?? 0
    const items: any[] = Array.isArray(response) ? response : (response as any)?.data ?? []
    results.value = items.map((p: any) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      oemNumber: p.is_oem ? (p.sku ?? null) : null,
      productNumber: p.product_number ?? null,
      price: p.discounted_price ?? p.price,
      originalPrice: p.has_discount ? p.price : null,
      image: p.image?.thumbnail_url ?? p.image?.original_url ?? p.image?.thumbnail ?? p.image?.original ?? null,
    }))
  } catch {
    if (current !== request) return
    results.value = []
    total.value = 0
  } finally {
    if (current === request) isLoading.value = false
  }
}

// ─── Categories and brands that match what is typed ──────────────────────────
const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

interface Suggestion { key: string; label: string; hint: string; icon: any; query: Record<string, string> }

const suggestions = computed<Suggestion[]>(() => {
  const term = plain(searchQuery.value.trim())
  if (term.length < 2) return []

  const found: Suggestion[] = []
  for (const brand of brands.value) {
    if (plain(brand.name).startsWith(term)) found.push({ key: `b-${brand.id}`, label: brand.name, hint: 'Merk', icon: Tag, query: { brand: brand.id } })
  }
  const add = (key: string, label: string, hint: string, query: Record<string, string>) => {
    // A word of the name has to start with what is typed
    if (plain(label).split(/[^a-z0-9]+/).some(word => word.startsWith(term))) found.push({ key, label, hint, icon: Folder, query })
  }
  for (const main of categoryStore.mainCategories) {
    add(`m-${main.id}`, main.name, 'Categorie', { main_category: main.id })
    for (const category of main.categories ?? []) {
      add(`p-${category.id}`, category.name, `Categorie in ${main.name}`, { product_category: category.id })
      for (const sub of category.subcategories ?? []) add(`s-${sub.id}`, sub.name, `Categorie in ${category.name}`, { subcategory: sub.slug })
    }
  }
  return found.slice(0, 3)
})

// Keyboard order: categories and brands, products, "all results"
const itemCount = computed(() => suggestions.value.length + results.value.length + (results.value.length ? 1 : 0))

function selectSuggestion(suggestion: Suggestion) {
  close()
  searchQuery.value = ''
  router.push({ path: '/producten', query: suggestion.query })
}

function close() {
  isOpen.value = false
  activeIndex.value = -1
  if (debounceTimer) clearTimeout(debounceTimer)
  request++
  isLoading.value = false
}

// The field follows the search of the results page, without opening the suggestions
let fromAddress = false
watch(() => route.query.search, (value) => {
  const next = (value as string) || ''
  if (next === searchQuery.value) return
  fromAddress = true
  searchQuery.value = next
})

watch(searchQuery, (val) => {
  activeIndex.value = -1
  if (debounceTimer) clearTimeout(debounceTimer)
  if (fromAddress) {
    fromAddress = false
    results.value = []
    isOpen.value = false
    return
  }
  if (!val || val.trim().length < 2) {
    results.value = []
    isOpen.value = false
    return
  }
  debounceTimer = setTimeout(() => fetchResults(val), 300)
})

function goToResults() {
  if (!searchQuery.value.trim()) return
  close()
  router.push({ path: '/producten', query: { search: searchQuery.value.trim() } })
}

function selectProduct(slug: string) {
  close()
  searchQuery.value = ''
  results.value = []
  router.push(`/producten/${slug}`)
}

function onSubmit() {
  const index = activeIndex.value
  const suggestion = suggestions.value[index]
  const product = results.value[index - suggestions.value.length]
  if (isOpen.value && suggestion) selectSuggestion(suggestion)
  else if (isOpen.value && product) selectProduct(product.slug)
  else goToResults()
}

function onKeydown(e: KeyboardEvent) {
  if (!isOpen.value) return

  const max = itemCount.value - 1
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    activeIndex.value = activeIndex.value < max ? activeIndex.value + 1 : 0
    scrollToActive()
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    activeIndex.value = activeIndex.value > 0 ? activeIndex.value - 1 : max
    scrollToActive()
  } else if (e.key === 'Escape') {
    close()
  }
}

function scrollToActive() {
  nextTick(() => {
    const el = dropdownRef.value?.querySelector('[data-active="true"]')
    el?.scrollIntoView({ block: 'nearest' })
  })
}

function onClickOutside(e: MouseEvent) {
  if (wrapperRef.value && !wrapperRef.value.contains(e.target as Node)) {
    isOpen.value = false
    activeIndex.value = -1
  }
}

function formatPrice(price: number | string | null): string {
  if (price === null || price === undefined) return ''
  const num = typeof price === 'string' ? parseFloat(price) : price
  if (isNaN(num)) return ''
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(num)
}

onMounted(() => {
  document.addEventListener('click', onClickOutside)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onClickOutside)
  if (debounceTimer) clearTimeout(debounceTimer)
})
</script>

<template>
  <div ref="wrapperRef" class="relative w-full">
    <form role="search" @submit.prevent="onSubmit" class="relative w-full">
      <Input
        v-model="searchQuery"
        type="text"
        :placeholder="t('search.placeholder')"
        class="h-10 lg:h-12 pl-4 pr-12 lg:pr-14 rounded-full text-[15px] text-gray-900 placeholder-gray-500 w-full bg-gray-50 border-gray-300"
        autocomplete="off"
        @keydown="onKeydown"
        @focus="searchQuery.trim().length >= 2 && results.length > 0 && (isOpen = true)"
      />
      <button
        type="submit"
        class="absolute flex items-center justify-center w-8 h-8 lg:w-10 lg:h-10 rounded-full right-1 top-1 bg-transparent text-gray-400 hover:text-gray-600"
      >
        <Loader2 v-if="isLoading" class="w-5 h-5 animate-spin" />
        <Search v-else class="w-5 h-5" />
      </button>
    </form>

    <!-- Dropdown -->
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 -translate-y-1"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-1"
    >
      <div
        v-if="isOpen && searchQuery.trim().length >= 2"
        ref="dropdownRef"
        class="absolute z-50 left-0 right-0 mt-1 bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden max-h-[calc(100vh-var(--header-h,65px)-1rem)] overflow-y-auto [scrollbar-width:thin]"
      >
        <p v-if="carLabel" class="border-b border-gray-100 bg-gray-50 px-4 py-2 text-xs text-gray-600">Resultaten voor jouw {{ carLabel }}</p>

        <button
          v-for="(suggestion, idx) in suggestions"
          :key="suggestion.key"
          type="button"
          :data-active="idx === activeIndex"
          class="flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-left hover:bg-gray-50"
          :class="{ 'bg-gray-50': idx === activeIndex }"
          @click="selectSuggestion(suggestion)"
          @mouseenter="activeIndex = idx"
        >
          <span class="flex h-9 w-12 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-stripe-dark">
            <component :is="suggestion.icon" class="h-4 w-4" aria-hidden="true" />
          </span>
          <span class="min-w-0">
            <span class="block truncate text-sm font-semibold text-gray-900">{{ suggestion.label }}</span>
            <span class="block truncate text-xs text-gray-500">{{ suggestion.hint }}</span>
          </span>
        </button>
        <div v-if="suggestions.length" class="border-t border-gray-100" />

        <!-- Loading skeleton -->
        <div v-if="isLoading && results.length === 0" class="p-4 space-y-3">
          <div v-for="i in 3" :key="i" class="flex items-center gap-3 animate-pulse">
            <div class="w-12 h-12 bg-gray-200 rounded-lg shrink-0" />
            <div class="flex-1 space-y-2">
              <div class="h-3.5 bg-gray-200 rounded w-3/4" />
              <div class="h-3 bg-gray-200 rounded w-1/3" />
            </div>
          </div>
        </div>

        <!-- No results -->
        <div v-else-if="!isLoading && results.length === 0" class="px-4 py-6 text-center text-sm text-gray-500">
          {{ t('search.noResults') }}
          <p class="mt-1 text-xs">Controleer de spelling, zoek op een deel van het artikelnummer of <NuxtLink to="/contact" class="underline" @click="close">neem contact op</NuxtLink>.</p>
        </div>

        <!-- Results -->
        <template v-else>
          <button
            v-for="(product, idx) in results"
            :key="product.id"
            :data-active="suggestions.length + idx === activeIndex"
            class="flex items-center gap-3 w-full px-4 py-2.5 text-left hover:bg-gray-50 transition-colors cursor-pointer"
            :class="{ 'bg-gray-50': suggestions.length + idx === activeIndex }"
            @click="selectProduct(product.slug)"
            @mouseenter="activeIndex = suggestions.length + idx"
          >
            <img
              :src="product.image || '/images/placeholder-product.svg'"
              :alt="product.name"
              class="w-12 h-12 object-contain rounded-lg bg-gray-100 shrink-0"
            />
            <div class="flex-1 min-w-0">
              <p class="text-sm font-medium text-gray-900 truncate">{{ product.name }}</p>
              <p v-if="product.oemNumber" class="flex items-center gap-1.5 text-xs text-gray-500 truncate">
                <span :class="skuMatchesQuery(product.oemNumber, searchQuery) ? 'rounded bg-orange-100 px-1.5 py-0.5 font-semibold text-zinc-900' : ''">OEM: {{ product.oemNumber }}</span>
                <span v-if="skuMatchesQuery(product.oemNumber, searchQuery)" class="text-[11px] font-medium text-orange-700">OEM-nummer gevonden</span>
              </p>
              <p v-else-if="skuMatchesQuery(product.productNumber, searchQuery)" class="flex items-center gap-1.5 text-xs text-gray-500 truncate">
                <span class="rounded bg-orange-100 px-1.5 py-0.5 font-semibold text-zinc-900">Art.nr. {{ product.productNumber }}</span>
                <span class="text-[11px] font-medium text-orange-700">Artikelnummer gevonden</span>
              </p>
              <div class="flex items-center gap-2">
                <span class="text-sm font-semibold text-orange-600">{{ formatPrice(product.price) }}</span>
                <span v-if="product.originalPrice" class="text-xs text-gray-400 line-through">
                  {{ formatPrice(product.originalPrice) }}
                </span>
              </div>
            </div>
          </button>

          <!-- View all results -->
          <button
            :data-active="activeIndex === suggestions.length + results.length"
            class="flex items-center justify-center gap-2 w-full px-4 py-3 text-sm font-medium text-orange-600 hover:bg-orange-50 border-t border-gray-100 transition-colors cursor-pointer"
            :class="{ 'bg-orange-50': activeIndex === suggestions.length + results.length }"
            @click="goToResults"
            @mouseenter="activeIndex = suggestions.length + results.length"
          >
            <Search class="w-4 h-4" />
            {{ total > results.length ? `Alle ${total} resultaten bekijken` : t('search.viewAll') }}
          </button>
        </template>
      </div>
    </Transition>
  </div>
</template>
