<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { useProductFilters } from '@/composables/useProductFilters'

const { activeFilters, clearAll } = useProductFilters()
</script>

<template>
  <div v-if="activeFilters.length" class="mb-3 flex flex-wrap items-center gap-2" aria-label="Gekozen filters">
    <button
      v-for="filter in activeFilters"
      :key="filter.key"
      type="button"
      :aria-label="`${filter.label} verwijderen`"
      class="inline-flex min-h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-full bg-stripe-dark pl-3 pr-2.5 text-xs font-medium text-white hover:bg-[#3a464d]"
      @click="filter.remove()"
    >
      <span class="truncate">{{ filter.label }}</span>
      <X class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    </button>
    <button type="button" class="min-h-9 cursor-pointer px-1 text-sm font-semibold text-gray-800 underline underline-offset-4" @click="clearAll">
      Alles wissen
    </button>
  </div>
</template>
