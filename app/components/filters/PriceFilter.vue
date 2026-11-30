<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { priceLabel, useProductFilters } from '@/composables/useProductFilters'
import { useProductFacets } from '@/composables/useProductFacets'

const { param, update } = useProductFilters()
const { facets } = useProductFacets()

interface Range { min?: number | null; max?: number | null; total?: number }

// The API sends the ranges with their number of products; these are the same ranges without numbers
const RANGES: Range[] = [
  { max: 50 },
  { min: 50, max: 150 },
  { min: 150, max: 300 },
  { min: 300, max: 1000 },
  { min: 1000 },
]
const ranges = computed<Range[]>(() => facets.value?.price_ranges ?? RANGES)

// v-model on a number input gives a number, or "" when empty
const min = ref<number | string>('')
const max = ref<number | string>('')

watch(
  () => [param('price_min'), param('price_max')] as const,
  ([newMin, newMax]) => {
    min.value = newMin ? Number(newMin) : ''
    max.value = newMax ? Number(newMax) : ''
  },
  { immediate: true },
)

const positive = (value: number | string) => (Number(value) > 0 ? Number(value) : undefined)

function apply() {
  let from = positive(min.value)
  let to = positive(max.value)
  if (from && to && from > to) [from, to] = [to, from]
  const next = { price_min: from ? String(from) : undefined, price_max: to ? String(to) : undefined }
  if ((next.price_min ?? '') === param('price_min') && (next.price_max ?? '') === param('price_max')) return
  update(next)
}

const isRange = (range: Range) =>
  param('price_min') === String(range.min ?? '') && param('price_max') === String(range.max ?? '')

function selectRange(range: Range) {
  const off = isRange(range)
  update({
    price_min: !off && range.min ? String(range.min) : undefined,
    price_max: !off && range.max ? String(range.max) : undefined,
  })
}
</script>

<template>
  <div>
    <form class="flex items-end gap-2" @submit.prevent="apply">
      <label v-for="field in (['min', 'max'] as const)" :key="field" class="min-w-0 flex-1">
        <span class="mb-1 block text-xs text-gray-600">{{ field === 'min' ? 'Van' : 'Tot' }}</span>
        <span class="relative block">
          <span class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-gray-500" aria-hidden="true">€</span>
          <input
            :value="field === 'min' ? min : max"
            type="number"
            inputmode="numeric"
            min="0"
            step="1"
            :placeholder="field === 'min' ? '0' : 'max.'"
            class="w-full rounded-lg border border-gray-300 py-2 pl-6 pr-1.5 text-base lg:text-sm text-gray-900 focus:border-stripe-dark focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            @input="(field === 'min' ? (min = ($event.target as HTMLInputElement).value) : (max = ($event.target as HTMLInputElement).value))"
            @change="apply"
          />
        </span>
      </label>
      <!-- Enter submits; the button is there for people who look for one -->
      <button type="submit" class="h-[42px] lg:h-[38px] shrink-0 cursor-pointer rounded-lg border border-gray-300 px-3 text-sm font-semibold text-gray-800 hover:border-stripe-dark">OK</button>
    </form>

    <div class="mt-3 flex flex-wrap gap-2">
      <button
        v-for="range in ranges"
        :key="priceLabel(range.min, range.max)"
        type="button"
        :aria-pressed="isRange(range)"
        :disabled="range.total === 0 && !isRange(range)"
        class="min-h-9 cursor-pointer rounded-full border px-3 text-xs font-medium transition-colors disabled:cursor-default disabled:opacity-40"
        :class="isRange(range) ? 'border-stripe-dark bg-stripe-dark text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-stripe-dark'"
        @click="selectRange(range)"
      >
        {{ priceLabel(range.min, range.max) }}
        <span v-if="range.total !== undefined" class="ml-0.5 tabular-nums opacity-70">({{ range.total }})</span>
      </button>
    </div>
  </div>
</template>
