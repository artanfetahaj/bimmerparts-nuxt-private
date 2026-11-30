<script setup lang="ts">
// The explanation that stood on the old model code pages, word for word.
const props = defineProps<{ brand: 'BMW' | 'Mini' }>()
</script>

<template>
  <section class="bg-white border-b border-gray-200">
    <div class="container mx-auto px-6 md:px-10 py-10 max-w-4xl">
      <h2 class="text-2xl font-bold text-gray-900 mb-3">Welk type {{ props.brand }} heb ik?</h2>
      <p class="text-gray-700 leading-relaxed mb-3">
        Welk type {{ props.brand }} heeft u? Een essentiële vraag als u op zoek bent naar vervangende onderdelen of accessoires.
      </p>
      <p class="text-gray-700 leading-relaxed">
        Als u niet weet welk model {{ props.brand }} u heeft, dan vindt u hieronder meer informatie over de verschillende {{ props.brand }}'s die leverbaar waren en die nu op dit moment verkrijgbaar zijn.
      </p>
    </div>
  </section>
</template>
