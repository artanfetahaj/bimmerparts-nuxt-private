<script setup lang="ts">
import { computed, ref } from 'vue'
import { Search } from 'lucide-vue-next'
import FilterOption from './FilterOption.vue'
import { useProductFilters } from '@/composables/useProductFilters'
import { useProductFacets } from '@/composables/useProductFacets'

const { brands, isBrandSelected, toggleBrand } = useProductFilters()
const { facets } = useProductFacets()

const SHORT_LIST = 8
const search = ref('')
const showAll = ref(false)

const countOf = (id: string) => (facets.value ? facets.value.brands[id] ?? 0 : undefined)

// Brands with the most products first; alphabetical while there are no numbers. Brands without products are left out.
const available = computed(() =>
  brands.value
    .filter(b => countOf(b.id) !== 0 || isBrandSelected(b.id))
    .sort((a, b) => (countOf(b.id) ?? 0) - (countOf(a.id) ?? 0) || a.name.localeCompare(b.name, 'nl')),
)

const matches = computed(() => {
  const term = search.value.trim().toLowerCase()
  return available.value.filter(b => !term || b.name.toLowerCase().includes(term))
})

// Short list first; chosen brands stay visible
const visible = computed(() =>
  search.value.trim() || showAll.value
    ? matches.value
    : matches.value.filter((b, index) => index < SHORT_LIST || isBrandSelected(b.id)),
)
</script>

<template>
  <div>
    <div v-if="brands.length === 0" class="py-1 text-sm text-gray-500">Geen merken beschikbaar</div>
    <template v-else>
      <label class="relative mb-2 block">
        <span class="sr-only">Zoek een merk</span>
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
        <input
          v-model="search"
          type="search"
          placeholder="Zoek een merk"
          class="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-base lg:text-sm text-gray-900 focus:border-stripe-dark focus:outline-none"
        />
      </label>

      <FilterOption
        v-for="brand in visible"
        :key="brand.id"
        multiple
        :label="brand.name"
        :count="countOf(brand.id)"
        :selected="isBrandSelected(brand.id)"
        @select="toggleBrand(brand.id)"
      />
      <p v-if="visible.length === 0" class="py-2 text-sm text-gray-500">Geen merk gevonden.</p>

      <button
        v-if="!search.trim() && available.length > SHORT_LIST"
        type="button"
        class="mt-1 min-h-9 cursor-pointer px-1.5 text-sm font-semibold text-gray-800 underline underline-offset-4"
        @click="showAll = !showAll"
      >
        {{ showAll ? 'Minder merken' : `Alle ${available.length} merken` }}
      </button>
    </template>
  </div>
</template>
