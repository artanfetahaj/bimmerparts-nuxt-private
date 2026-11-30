<script setup lang="ts">
import type { ModelCodeGroup } from '@/collections/model-code-tables'

// The model, code and build year tables of the old model code pages, as real tables.
defineProps<{ title: string; columns: string[]; groups: ModelCodeGroup[] }>()
</script>

<template>
  <section class="container mx-auto px-6 md:px-10 pb-16">
    <h2 class="text-2xl font-bold text-gray-900 mb-6">{{ title }}</h2>
    <div class="space-y-8">
      <div v-for="group in groups" :key="group.title">
        <h3 class="text-lg font-semibold text-gray-900 mb-2">{{ group.title }}</h3>
        <div class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table class="w-full text-sm text-left">
            <thead class="bg-gray-50 text-gray-500">
              <tr>
                <th v-for="column in columns" :key="column" scope="col" class="px-4 py-2 font-medium">{{ column }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="(row, i) in group.rows" :key="i">
                <td v-for="(cell, j) in row" :key="j" class="px-4 py-2 text-gray-800" :class="columns[j] === 'Code' ? 'font-mono' : ''">{{ cell }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>
</template>
