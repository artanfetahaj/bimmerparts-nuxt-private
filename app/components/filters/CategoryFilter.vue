<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronDown, Search } from 'lucide-vue-next'
import FilterOption from './FilterOption.vue'
import { useProductFilters } from '@/composables/useProductFilters'
import { useProductFacets } from '@/composables/useProductFacets'
import { useCategoryStore } from '@/stores/category.store'

const { param, update, clearedCategory } = useProductFilters()
const { facets } = useProductFacets()
const categoryStore = useCategoryStore()

type Level = 'main_category' | 'product_category' | 'subcategory'

const isSelected = (level: Level, value: string) => {
  // The deepest chosen level counts: an address can carry the parents as well
  const deepest: Level | '' = param('subcategory') ? 'subcategory' : param('product_category') ? 'product_category' : param('main_category') ? 'main_category' : ''
  return deepest === level && param(level) === value
}

function select(level: Level, value: string) {
  update({ ...clearedCategory, ...(isSelected(level, value) ? {} : { [level]: value }) })
  search.value = ''
}

// ─── Counts ──────────────────────────────────────────────────────────────────
const countOf = (level: Level, value: string) => {
  if (!facets.value) return undefined
  const group = level === 'main_category' ? facets.value.main_categories : level === 'product_category' ? facets.value.product_categories : facets.value.subcategories
  return group[value] ?? 0
}
// Choices without products are left out; the chosen one and the way to it stay
const shown = (level: Level, value: string, children: boolean = false) => countOf(level, value) !== 0 || isSelected(level, value) || children

const tree = computed(() => categoryStore.mainCategories
  .map(main => ({
    ...main,
    categories: (main.categories ?? [])
      .map(category => ({ ...category, subcategories: (category.subcategories ?? []).filter(s => shown('subcategory', s.slug)) }))
      .filter(category => shown('product_category', category.id, category.subcategories.some(s => s.slug === param('subcategory')))),
  }))
  .filter(main => shown('main_category', main.id, main.categories.some(c => c.id === param('product_category') || c.subcategories.some(s => s.slug === param('subcategory'))))))

// ─── Tree: one branch open per level ─────────────────────────────────────────
const openMain = ref('')
const openProduct = ref('')

// Open the branch of the current choice, also when it came from a link or the menu
watch(
  () => [param('main_category'), param('product_category'), param('subcategory'), categoryStore.mainCategories.length] as const,
  () => {
    for (const main of categoryStore.mainCategories) {
      for (const category of main.categories ?? []) {
        const hasSub = (category.subcategories ?? []).some(s => s.slug === param('subcategory'))
        if (hasSub || category.id === param('product_category')) {
          openMain.value = main.id
          openProduct.value = category.id
          return
        }
      }
      if (main.id === param('main_category')) openMain.value = main.id
    }
  },
  { immediate: true },
)

// ─── Search across all levels ────────────────────────────────────────────────
const search = ref('')
const plain = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const results = computed(() => {
  const term = plain(search.value.trim())
  if (!term) return []
  const found: { level: Level; value: string; label: string; hint: string }[] = []
  const add = (level: Level, value: string, label: string, hint: string) => {
    if (plain(label).includes(term) && shown(level, value)) found.push({ level, value, label, hint })
  }
  for (const main of categoryStore.mainCategories) {
    add('main_category', main.id, main.name, '')
    for (const category of main.categories ?? []) {
      add('product_category', category.id, category.name, main.name)
      for (const sub of category.subcategories ?? []) add('subcategory', sub.slug, sub.name, `${main.name} › ${category.name}`)
    }
  }
  return found
})
</script>

<template>
  <div>
    <div v-if="categoryStore.loading" class="py-1 text-sm text-gray-500">Categorieën laden...</div>
    <div v-else-if="categoryStore.mainCategories.length === 0" class="py-1 text-sm text-gray-500">Geen categorieën beschikbaar</div>

    <template v-else>
      <label class="relative mb-2 block">
        <span class="sr-only">Zoek een categorie</span>
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
        <input
          v-model="search"
          type="search"
          placeholder="Zoek een categorie"
          class="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-base lg:text-sm text-gray-900 focus:border-stripe-dark focus:outline-none"
        />
      </label>

      <!-- Search results -->
      <div v-if="search.trim()">
        <FilterOption
          v-for="result in results"
          :key="`${result.level}-${result.value}`"
          :label="result.label"
          :hint="result.hint"
          :count="countOf(result.level, result.value)"
          :selected="isSelected(result.level, result.value)"
          @select="select(result.level, result.value)"
        />
        <p v-if="results.length === 0" class="py-2 text-sm text-gray-500">Geen categorie gevonden.</p>
      </div>

      <!-- Tree -->
      <ul v-else>
        <li v-for="main in tree" :key="main.id">
          <div class="flex items-center">
            <FilterOption class="flex-1" :label="main.name" :count="countOf('main_category', main.id)" :selected="isSelected('main_category', main.id)" @select="select('main_category', main.id)" />
            <button
              v-if="main.categories?.length"
              type="button"
              :aria-expanded="openMain === main.id"
              :aria-label="`${main.name} uitklappen`"
              class="flex h-11 w-11 lg:h-9 lg:w-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-gray-600 hover:bg-gray-100"
              @click="openMain = openMain === main.id ? '' : main.id"
            >
              <ChevronDown class="h-4 w-4 transition-transform" :class="{ 'rotate-180': openMain === main.id }" />
            </button>
          </div>

          <ul v-if="openMain === main.id" class="ml-3 border-l border-gray-200 pl-2">
            <li v-for="category in main.categories" :key="category.id">
              <div class="flex items-center">
                <FilterOption class="flex-1" :label="category.name" :count="countOf('product_category', category.id)" :selected="isSelected('product_category', category.id)" @select="select('product_category', category.id)" />
                <button
                  v-if="category.subcategories?.length"
                  type="button"
                  :aria-expanded="openProduct === category.id"
                  :aria-label="`${category.name} uitklappen`"
                  class="flex h-11 w-11 lg:h-9 lg:w-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-gray-600 hover:bg-gray-100"
                  @click="openProduct = openProduct === category.id ? '' : category.id"
                >
                  <ChevronDown class="h-4 w-4 transition-transform" :class="{ 'rotate-180': openProduct === category.id }" />
                </button>
              </div>

              <ul v-if="openProduct === category.id" class="ml-3 border-l border-gray-200 pl-2">
                <li v-for="sub in category.subcategories" :key="sub.id">
                  <FilterOption :label="sub.name" :count="countOf('subcategory', sub.slug)" :selected="isSelected('subcategory', sub.slug)" @select="select('subcategory', sub.slug)" />
                </li>
              </ul>
            </li>
          </ul>
        </li>
      </ul>
    </template>
  </div>
</template>
