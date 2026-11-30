<script setup lang="ts">
import { Check } from 'lucide-vue-next'

// One choice in a filter list: a large row with a clear mark. Choosing it again removes the filter.
defineProps<{
  label: string
  selected: boolean
  /** Shown under the label, for example the path of a search result */
  hint?: string
  /** Products behind this choice, when known */
  count?: number
  /** A square mark for lists where more than one can be chosen */
  multiple?: boolean
}>()
defineEmits<{ select: [] }>()
</script>

<template>
  <button
    type="button"
    :aria-pressed="selected"
    class="flex w-full min-h-11 lg:min-h-9 items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left transition-colors cursor-pointer hover:bg-gray-100"
    @click="$emit('select')"
  >
    <span
      aria-hidden="true"
      class="flex h-4 w-4 shrink-0 items-center justify-center border-2"
      :class="[multiple ? 'rounded' : 'rounded-full', selected ? (multiple ? 'border-stripe-dark bg-stripe-dark' : 'border-stripe-dark') : 'border-gray-300 bg-white']"
    >
      <Check v-if="selected && multiple" class="h-3 w-3 text-white" :stroke-width="4" />
      <span v-else-if="selected" class="h-2 w-2 rounded-full bg-stripe-dark" />
    </span>
    <span class="min-w-0 flex-1">
      <span class="block text-sm" :class="selected ? 'font-semibold text-gray-900' : 'text-gray-700'">{{ label }}</span>
      <span v-if="hint" class="block text-xs text-gray-500">{{ hint }}</span>
    </span>
    <span v-if="count !== undefined" class="shrink-0 text-xs tabular-nums text-gray-500">{{ count }}</span>
  </button>
</template>
