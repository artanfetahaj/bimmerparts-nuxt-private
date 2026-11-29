<script setup lang="ts">
import { computed } from 'vue'
import { useCarVariantStore } from '@/stores/car-variant.store'
import type { ProductCompatibility } from '@/models/Product'

// Fitment ("Past op") for a product page.
//  mode="status": one line under the price that compares the product with the car chosen in the header.
//  mode="list":   the full list of models (with body code and years) and variants the product fits.
const props = defineProps<{
  compatibility?: ProductCompatibility | null
  mode: 'status' | 'list'
}>()

// The status line asks the page to show the full list, which sits in a tab
const emit = defineEmits<{ 'show-list': [] }>()

const carStore = useCarVariantStore()

const models = computed(() => props.compatibility?.models ?? [])
const variants = computed(() => props.compatibility?.variants ?? [])
const hasFitment = computed(() => models.value.length > 0)

function modelLabel(m: ProductCompatibility['models'][number]): string {
  const series = carNameNl(m.series || m.name)
  const base = series === 'MINI' ? 'MINI' : `BMW ${series}`
  return m.code ? `${base} ${m.code.toUpperCase()}` : base
}

function years(m: ProductCompatibility['models'][number]): string {
  if (m.start_year && m.end_year) return `${m.start_year} t/m ${m.end_year}`
  if (m.start_year) return `vanaf ${m.start_year}`
  return ''
}

function pageHref(m: ProductCompatibility['models'][number]): string {
  const series = m.series || ''
  if (series === 'MINI') return '/mini-model-codes'
  return `/bmw-model-codes#series-${series.replace(/\s+/g, '-')}`
}

// One row per model as the visitor reads it: models with the same name and years are shown once
const rows = computed(() => {
  const byLabel = new Map<string, { model: ProductCompatibility['models'][number]; ids: string[] }>()
  for (const m of models.value) {
    const key = `${modelLabel(m)}|${years(m)}`
    const row = byLabel.get(key)
    if (row) row.ids.push(m.id)
    else byLabel.set(key, { model: m, ids: [m.id] })
  }
  return [...byLabel.values()].map(({ model, ids }) => ({
    model,
    variants: variants.value.filter(v => !!v.model_id && ids.includes(v.model_id)),
  }))
})

// What the visitor's chosen car says about this product
const selectedLabel = computed(() => {
  const withMake = (series: string, rest: string) => {
    const s = carNameNl(series)
    return `${s === 'MINI' ? '' : 'BMW '}${s} ${rest}`.replace(/\s+/g, ' ').trim()
  }
  const v = carStore.selectedVariant
  if (v) return withMake(v.car_model?.series || '', v.full_name)
  const m = carStore.selectedModel
  return m ? withMake(m.series || '', m.code ? m.code.toUpperCase() : '') : ''
})

const verdict = computed<'none' | 'unknown' | 'fits' | 'fits-model' | 'no'>(() => {
  const v = carStore.selectedVariant
  const m = carStore.selectedModel
  if (!v && !m) return 'none'
  if (!hasFitment.value) return 'unknown'
  if (v) {
    if (variants.value.some(x => x.id === v.id)) return 'fits'
    if (models.value.some(x => x.id === v.car_model?.id)) return 'fits-model'
    return 'no'
  }
  return models.value.some(x => x.id === m!.id) ? 'fits' : 'no'
})
</script>

<template>
  <div v-if="mode === 'status'" class="text-sm" aria-live="polite">
    <template v-if="verdict === 'fits'">
      <p class="flex items-center gap-2 font-medium text-green-700">
        <span class="inline-block h-2.5 w-2.5 rounded-full bg-green-600" aria-hidden="true"></span>
        Past op jouw {{ selectedLabel }}
      </p>
    </template>
    <template v-else-if="verdict === 'fits-model'">
      <p class="flex items-start gap-2 font-medium text-amber-700">
        <span class="mt-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true"></span>
        <span>Past op het model, maar niet specifiek vermeld voor jouw {{ selectedLabel }}. <a href="#past-op" class="underline underline-offset-2" @click.prevent="emit('show-list')">Bekijk de uitvoeringen</a></span>
      </p>
    </template>
    <template v-else-if="verdict === 'no'">
      <p class="flex items-start gap-2 font-medium text-red-700">
        <span class="mt-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-red-600" aria-hidden="true"></span>
        <span>Past niet op jouw {{ selectedLabel }}. <a href="#past-op" class="underline underline-offset-2" @click.prevent="emit('show-list')">Bekijk waar het wel op past</a></span>
      </p>
    </template>
    <template v-else-if="verdict === 'unknown'">
      <p class="text-gray-600">Voor dit artikel is geen passendheid vastgelegd. Twijfel je? <NuxtLink to="/contact" class="underline underline-offset-2">Neem contact op</NuxtLink>.</p>
    </template>
    <template v-else>
      <p v-if="hasFitment" class="flex flex-wrap items-center gap-x-2 text-gray-700">
        <span>Past op {{ modelLabel(models[0]) }}<template v-if="rows.length > 1"> en {{ rows.length - 1 }} {{ rows.length - 1 === 1 ? 'ander model' : 'andere modellen' }}</template>.</span>
        <button type="button" class="font-semibold text-orange-900 underline decoration-orange-500 decoration-2 underline-offset-4" @click="carStore.openDialog()">
          Controleer jouw auto
        </button>
      </p>
      <p v-else class="text-gray-600">Voor dit artikel is geen passendheid vastgelegd. Twijfel je? <NuxtLink to="/contact" class="underline underline-offset-2">Neem contact op</NuxtLink>.</p>
    </template>
  </div>

  <section v-else id="past-op" aria-label="Past op">
    <template v-if="hasFitment">
      <p class="text-sm text-gray-600 mb-4">Dit artikel is vastgelegd voor de volgende modellen{{ rows.some(r => r.variants.length) ? ' en uitvoeringen' : '' }}.</p>
      <ul class="divide-y divide-gray-200 border-y border-gray-200">
        <li v-for="{ model: m, variants: list } in rows" :key="m.id" class="py-3">
          <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <NuxtLink :to="pageHref(m)" class="font-semibold text-gray-900 underline decoration-gray-300 underline-offset-4 hover:decoration-orange-500">
              {{ modelLabel(m) }}
            </NuxtLink>
            <span v-if="years(m)" class="text-sm text-gray-500">{{ years(m) }}</span>
          </div>
          <details v-if="list.length" class="mt-1 text-sm text-gray-700">
            <summary class="cursor-pointer text-gray-600">{{ list.length }} {{ list.length === 1 ? 'uitvoering' : 'uitvoeringen' }}</summary>
            <ul class="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
              <li v-for="v in list" :key="v.id">
                {{ v.full_name || v.name }}<span v-if="v.fuel_type" class="text-gray-500">, {{ fuelTypeLabel(v.fuel_type) }}</span>
              </li>
            </ul>
          </details>
        </li>
      </ul>
    </template>
    <p v-else class="text-sm text-gray-600">
      Voor dit artikel is geen passendheid vastgelegd. Weet je niet zeker of het past? Stuur ons je kenteken of chassisnummer via
      <NuxtLink to="/contact" class="underline underline-offset-2">het contactformulier</NuxtLink>.
    </p>
  </section>
</template>
