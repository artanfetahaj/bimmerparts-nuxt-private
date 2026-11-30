<script setup lang="ts">
import { Car, X } from 'lucide-vue-next'
import { useProductFilters } from '@/composables/useProductFilters'
import { useCarVariantStore } from '@/stores/car-variant.store'

const emit = defineEmits<{ choose: [] }>()

const { carLabel, clearCar } = useProductFilters()
const carStore = useCarVariantStore()

// "choose" lets a surrounding panel close first, so the car dialog is not hidden behind it
function openCarDialog() {
  emit('choose')
  carStore.openDialog()
}
</script>

<template>
  <div class="border-b border-gray-200 py-4">
    <h3 class="mb-2 text-base font-semibold text-gray-900">Jouw auto</h3>

    <div v-if="carLabel" class="flex items-start gap-2 rounded-lg border-2 border-stripe-dark p-3">
      <Car class="mt-0.5 h-5 w-5 shrink-0 text-stripe-dark" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <p class="text-sm font-semibold text-gray-900">{{ carLabel }}</p>
        <button type="button" class="mt-1 cursor-pointer text-xs text-gray-600 underline underline-offset-2" @click="openCarDialog">Andere auto kiezen</button>
      </div>
      <button type="button" aria-label="Auto uit het filter halen" class="-mr-1 -mt-1 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-gray-600 hover:bg-gray-100" @click="clearCar">
        <X class="h-4 w-4" />
      </button>
    </div>

    <template v-else>
      <button
        type="button"
        class="flex w-full min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-stripe-dark px-4 text-sm font-semibold text-white transition-colors hover:bg-[#3a464d]"
        @click="openCarDialog"
      >
        <Car class="h-5 w-5" aria-hidden="true" />
        Kies jouw BMW
      </button>
      <p class="mt-2 text-xs text-gray-500">Zie alleen onderdelen die op jouw auto passen.</p>
    </template>
  </div>
</template>
