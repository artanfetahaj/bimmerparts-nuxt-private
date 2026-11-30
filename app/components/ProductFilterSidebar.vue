<script setup lang="ts">
import { SlidersHorizontal } from 'lucide-vue-next'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import CarFilter from '@/components/filters/CarFilter.vue'
import CategoryFilter from '@/components/filters/CategoryFilter.vue'
import PriceFilter from '@/components/filters/PriceFilter.vue'
import BrandFilter from '@/components/filters/BrandFilter.vue'
import OemFilter from '@/components/filters/OemFilter.vue'

// "sheet" is the full screen panel on phones, which has its own header
defineProps<{ sheet?: boolean }>()
defineEmits<{ 'choose-car': [] }>()
</script>

<template>
  <div :class="sheet ? '' : 'bg-white rounded-lg shadow-sm p-5'">
    <div v-if="!sheet" class="flex items-center justify-between">
      <h2 class="text-lg font-bold text-gray-900">Filters</h2>
      <SlidersHorizontal class="w-5 h-5 text-gray-500" aria-hidden="true" />
    </div>

    <CarFilter @choose="$emit('choose-car')" />
    <OemFilter />

    <Accordion type="multiple" :default-value="sheet ? ['category', 'price'] : ['category', 'price', 'brand']" class="w-full">
      <AccordionItem value="category">
        <AccordionTrigger class="text-base font-semibold text-gray-900 hover:no-underline">Categorie</AccordionTrigger>
        <AccordionContent>
          <CategoryFilter />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="price">
        <AccordionTrigger class="text-base font-semibold text-gray-900 hover:no-underline">Prijs</AccordionTrigger>
        <AccordionContent>
          <PriceFilter />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="brand" class="border-b-0">
        <AccordionTrigger class="text-base font-semibold text-gray-900 hover:no-underline">Merk</AccordionTrigger>
        <AccordionContent>
          <BrandFilter />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  </div>
</template>
