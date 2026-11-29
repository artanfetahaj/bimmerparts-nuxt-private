<script setup lang="ts">
import { BMW_SERIES } from '@/collections/bmw-series'

// Series tiles link to the matching block on the model-codes page (anchors are series-<name>), MINI has its own page.
function hrefFor(series: string): string {
  if (series === 'MINI') return '/mini-model-codes'
  return `/bmw-model-codes#series-${series.replace(/\s+/g, '-')}`
}
</script>

<template>
  <section class="w-full bg-gray-100 py-14">
    <div class="outer-container">
      <div class="mb-8 max-w-2xl">
        <h2 class="font-heading text-3xl font-black text-gray-900 leading-tight">Onderdelen voor jouw model</h2>
        <p class="mt-2 text-gray-600">Kies jouw serie en bekijk de modellen en uitvoeringen met de beschikbare onderdelen.</p>
      </div>

      <ul class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-px bg-gray-300 border border-gray-300">
        <li v-for="s in BMW_SERIES" :key="s.series" class="bg-white">
          <NuxtLink :to="hrefFor(s.series)" class="group flex h-full flex-col items-center px-4 pb-4 pt-5">
            <img
              :src="s.image"
              :alt="`BMW ${s.label}`"
              loading="lazy"
              width="640"
              height="360"
              class="w-full aspect-[16/9] object-contain transition-transform duration-300 group-hover:scale-105"
            />
            <span class="mt-3 font-heading text-base font-bold text-gray-900 group-hover:text-orange-600 transition-colors">{{ s.label }}</span>
          </NuxtLink>
        </li>
      </ul>
    </div>
  </section>
</template>
