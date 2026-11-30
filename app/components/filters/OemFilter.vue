<script setup lang="ts">
import FilterOption from './FilterOption.vue'
import { useProductFilters } from '@/composables/useProductFilters'
import { useProductFacets } from '@/composables/useProductFacets'

const { param, update } = useProductFilters()
const { facets } = useProductFacets()
</script>

<template>
  <div v-if="param('oem') || !facets || facets.oem > 0" class="border-b border-gray-200 py-2">
    <FilterOption
      multiple
      label="Alleen origineel BMW/MINI"
      :count="facets?.oem"
      :selected="!!param('oem')"
      @select="update({ oem: param('oem') ? undefined : '1' })"
    />
  </div>
</template>
