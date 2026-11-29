<script setup lang="ts">
import Checkout from '@/components/Checkout.vue'

definePageMeta({
  ssr: false,
  // No menu or search while ordering, only the logo
  layout: 'minimal',
})
</script>

<template>
  <Checkout />
</template>
