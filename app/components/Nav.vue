<script setup lang="ts">
import { ref, watch, nextTick, onBeforeUnmount, onMounted } from 'vue'
import { useCart } from '../stores/cart'
import { useLocale } from '../stores/locale'
import { useCarVariantStore } from '../stores/car-variant.store'
import { useCategoryStore } from '../stores/category.store'
import WishlistPopover from './Nav/WishlistPopover.vue'
import SearchBar from './Nav/SearchBar.vue'
import SelectedCarVariant from './Nav/SelectedCarVariant.vue'
import MegaMenu from './Nav/MegaMenu.vue'
import MobileMenu from './Nav/MobileMenu.vue'
import { Button } from './ui/button'
import {
  ShoppingBag,
  User,
  Menu,
  ChevronDown,
  Search,
  X,
} from 'lucide-vue-next'

const { totalItems } = useCart()
const { t } = useLocale()

// Keep --header-h in sync with the sticky header so other sticky elements and anchor links sit below it.
const navRoot = ref<HTMLElement | null>(null)
let headerObserver: ResizeObserver | null = null
onMounted(() => {
  const el = navRoot.value
  if (!el || typeof ResizeObserver === 'undefined') return
  const update = () => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`)
  update()
  headerObserver = new ResizeObserver(update)
  headerObserver.observe(el)
})
onBeforeUnmount(() => headerObserver?.disconnect())

const isMobileMenuOpen = ref(false)

// Mobile: the search field is a second row that only opens when the search icon is tapped
const mobileSearchOpen = ref(false)
function toggleMobileSearch() {
  mobileSearchOpen.value = !mobileSearchOpen.value
  if (mobileSearchOpen.value) {
    nextTick(() => navRoot.value?.querySelector<HTMLInputElement>('[data-mobile-search] input')?.focus())
  }
}
const route = useRoute()
watch(() => route.fullPath, () => { mobileSearchOpen.value = false })
const showBmwSeriesMenu = ref(false)

// ─── Pre-fetch categories as soon as the nav mounts ──────────────────────────
const categoryStore = useCategoryStore()
// fetchCategories() is already idempotent (guarded by loaded/loading flags),
// so calling it here on every mount is safe and ensures client-only pages
// (ssr: false) also trigger the fetch without relying on callOnce's payload key.
onMounted(() => categoryStore.fetchCategories())

// ─── Mega-menu hover logic ───────────────────────────────────────────────────
let closeTimer: ReturnType<typeof setTimeout> | null = null

function openMegaMenu() {
  if (closeTimer) { clearTimeout(closeTimer); closeTimer = null }
  showBmwSeriesMenu.value = true
}

function scheduleMegaMenuClose() {
  closeTimer = setTimeout(() => {
    showBmwSeriesMenu.value = false
  }, 200)
}

function cancelMegaMenuClose() {
  if (closeTimer) { clearTimeout(closeTimer); closeTimer = null }
}

onBeforeUnmount(() => {
  if (closeTimer) clearTimeout(closeTimer)
})

const carVariantStore = useCarVariantStore()

function openSearchDialog() { carVariantStore.openDialog() }
</script>

<template>
  <div ref="navRoot" class="sticky top-0 z-50">
  <header class="relative z-50 w-full text-gray-900 bg-white border-b shadow-sm">
    <div class="flex items-center h-14 lg:h-16 gap-3 lg:gap-6 px-4 mx-auto outer-container md:px-10">
      <!-- Brand -->
      <NuxtLink to="/" class="flex items-center min-w-0 lg:min-w-[260px]">
        <img src="/images/bimmerparts-logo.png" alt="BIMMERParts" class="h-auto w-[160px] lg:w-[270px] object-contain" />
      </NuxtLink>

      <!-- Desktop Nav -->
      <nav class="hidden lg:flex items-center gap-6 text-[15px] font-heading font-semibold tracking-wide whitespace-nowrap text-gray-700">
        <!-- BMW Series trigger -->
        <div
          class="relative"
          id="bmw-series-dropdown-container"
          @mouseenter="openMegaMenu"
          @mouseleave="scheduleMegaMenuClose"
        >
          <button
            class="flex items-center gap-1 text-gray-700 transition-colors cursor-pointer hover:text-orange-500"
            :class="{ 'text-orange-500': showBmwSeriesMenu }"
          >
            Categorieën
            <ChevronDown
              class="w-4 h-4 transition-transform duration-200"
              :class="{ 'rotate-180': showBmwSeriesMenu }"
            />
          </button>
        </div>

        <NuxtLink to="/producten" class="hover:text-orange-500">Producten</NuxtLink>
        <NuxtLink to="/over-ons" class="hover:text-orange-500">{{ t('nav.about') }}</NuxtLink>
        <NuxtLink to="/contact" class="hover:text-orange-500">{{ t('nav.contact') }}</NuxtLink>
      </nav>

      <!-- Search — takes up remaining space (desktop only) -->
      <div class="flex-1 hidden lg:flex">
        <SearchBar />
      </div>

      <!-- Spacer on mobile to push icons right -->
      <div class="flex-1 lg:hidden" />

      <!-- Right icons -->
      <div class="flex items-center gap-2">
        <!-- Car variant selector (desktop only) -->
        <div class="hidden lg:block">
          <SelectedCarVariant @click="openSearchDialog" />
        </div>

        <!-- Mobile search toggle -->
        <button
          type="button"
          @click.stop="toggleMobileSearch"
          class="flex items-center justify-center w-10 h-10 text-gray-700 transition-colors border border-gray-300 rounded-full lg:hidden hover:bg-gray-50"
          :aria-expanded="mobileSearchOpen"
          :aria-label="mobileSearchOpen ? 'Zoeken sluiten' : 'Zoeken'"
        >
          <X v-if="mobileSearchOpen" class="w-5 h-5" />
          <Search v-else class="w-5 h-5" />
        </button>

        <!-- Cart -->
        <NuxtLink
          to="/winkelwagen"
          class="relative flex items-center justify-center w-10 h-10 text-gray-600 transition-colors border border-gray-300 rounded-full hover:bg-gray-50"
          aria-label="Winkelwagen"
        >
          <ShoppingBag class="w-5 h-5" />
          <span v-if="totalItems > 0" class="absolute flex items-center justify-center w-5 h-5 text-xs font-medium text-zinc-900 bg-orange-500 rounded-full -top-1 -right-1">
            {{ totalItems > 99 ? '99+' : totalItems }}
          </span>
        </NuxtLink>

        <!-- Mobile menu toggle -->
        <button
          @click.stop="isMobileMenuOpen = true"
          class="flex items-center justify-center w-10 h-10 text-gray-700 transition-colors border border-gray-300 rounded-full lg:hidden hover:bg-gray-50"
          aria-label="Open menu"
        >
          <Menu class="w-5 h-5" />
        </button>

        <!-- Wishlist Popover (desktop only) -->
        <div class="hidden lg:block">
          <WishlistPopover />
        </div>

        <!-- Account (desktop only) -->
        <NuxtLink
          to="/account"
          class="relative items-center justify-center hidden w-10 h-10 text-gray-600 transition-colors border border-gray-300 rounded-full lg:flex hover:bg-gray-50"
          aria-label="Account"
        >
          <User class="w-5 h-5" />
        </NuxtLink>
      </div>
    </div>

    <!-- Mobile search bar (opens from the search icon) -->
    <div v-if="mobileSearchOpen" data-mobile-search class="lg:hidden px-4 pb-3 pt-1 border-t border-gray-100">
      <SearchBar />
    </div>

    <!-- Mega Menu Dropdown -->
    <div
      v-if="showBmwSeriesMenu"
      @mouseenter="cancelMegaMenuClose"
      @mouseleave="scheduleMegaMenuClose"
    >
      <MegaMenu @close="showBmwSeriesMenu = false" />
    </div>
  </header>

  <!-- Mobile Menu Drawer -->
  <MobileMenu :open="isMobileMenuOpen" @close="isMobileMenuOpen = false" @open-car-dialog="openSearchDialog" />
  </div>
</template>
