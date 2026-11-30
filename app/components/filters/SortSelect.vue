<script setup lang="ts">
import { ArrowUpDown, ChevronDown } from 'lucide-vue-next'

// A native select: the phone shows its own, familiar picker
defineProps<{
  modelValue: string
  options: readonly { value: string; label: string }[]
  /** Text in front of the field; without it the field only has an icon */
  label?: string
}>()
defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <label class="flex items-center gap-2 text-sm text-gray-600">
    <span :class="label ? 'whitespace-nowrap' : 'sr-only'">{{ label || 'Sorteren op' }}</span>
    <span class="relative min-w-0">
      <ArrowUpDown v-if="!label" class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-700" aria-hidden="true" />
      <select
        :value="modelValue"
        class="w-full min-h-11 lg:min-h-9 cursor-pointer appearance-none rounded-full border border-gray-300 bg-white py-1.5 pr-9 text-sm font-semibold text-gray-800 focus:border-stripe-dark focus:outline-none"
        :class="label ? 'pl-4' : 'pl-10'"
        @change="$emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
      </select>
      <ChevronDown class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden="true" />
    </span>
  </label>
</template>
