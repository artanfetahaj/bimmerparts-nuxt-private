<script setup lang="ts">
// Recognisable Trustpilot rating: five green star blocks, the score and the name with the green star.
// The score is the one already shown on the site (4.9); update it here when it changes.
withDefaults(defineProps<{
  score?: string
  href?: string
  dark?: boolean
}>(), {
  score: '4.9',
  href: 'https://nl.trustpilot.com/review/bimmerparts.nl',
  dark: false,
})

const STAR = 'M12 2.5l2.47 7.6h7.99l-6.47 4.7 2.47 7.6L12 17.7l-6.46 4.7 2.47-7.6-6.47-4.7h7.99z'
</script>

<template>
  <a
    :href="href"
    target="_blank"
    rel="noopener noreferrer"
    class="group inline-flex flex-col gap-1.5"
    :aria-label="`Beoordeeld met ${score} van 5 sterren op Trustpilot, open Trustpilot`"
  >
    <!-- Five green star blocks -->
    <span class="flex gap-1" aria-hidden="true">
      <svg v-for="n in 5" :key="n" viewBox="0 0 24 24" class="h-7 w-7 shrink-0">
        <rect width="24" height="24" fill="#00b67a" />
        <path :d="STAR" fill="#fff" />
      </svg>
    </span>

    <span class="flex items-center gap-2">
      <span class="font-heading text-4xl font-black leading-none" :class="dark ? 'text-white' : 'text-gray-900'">{{ score }}</span>
      <span class="flex flex-col leading-tight">
        <span class="text-xs" :class="dark ? 'text-white/70' : 'text-gray-500'">op</span>
        <span class="flex items-center gap-1 text-lg font-bold" :class="dark ? 'text-white' : 'text-gray-900'">
          <svg viewBox="0 0 24 24" class="h-5 w-5" aria-hidden="true"><path :d="STAR" fill="#00b67a" /></svg>
          Trustpilot
        </span>
      </span>
    </span>
  </a>
</template>
