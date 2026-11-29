<script setup lang="ts">
import { NuxtLink } from '#components'

interface Highlight {
  title: string
  description: string
  href: string
  external?: boolean
}

// One quiet strip under the hero. The same points used to appear as hero pills, four icon cards and the
// installation section; they now live here once.
const highlights: Highlight[] = [
  {
    title: 'Originele & Premium onderdelen',
    description: 'OEM, originele BMW en hoogwaardige aftermarket onderdelen — uitsluitend producten waar we zelf volledig achter staan.',
    href: '/producten',
  },
  {
    title: 'Gegarandeerd passend',
    description: 'Wij controleren op kenteken of chassisnummer (VIN) zodat u zeker weet dat het onderdeel bij uw BMW of MINI past.',
    href: '/contact',
  },
  {
    title: 'Montage via TOFFER Automotive',
    description: 'Professionele montage door BMW & MINI specialisten. Één aanspreekpunt voor het juiste onderdeel én vakkundige montage.',
    href: '/over-ons',
  },
  {
    title: '4.9 op Trustpilot',
    description: 'Klanten beoordelen ons met een 4.9 op Trustpilot. Lees hun ervaringen.',
    href: 'https://nl.trustpilot.com/review/bimmerparts.nl',
    external: true,
  },
]
</script>

<template>
  <section class="w-full bg-white border-b border-gray-200">
    <div class="outer-container">
      <ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-gray-200">
        <li
          v-for="item in highlights"
          :key="item.title"
          class="py-6 lg:px-6 lg:first:pl-0 lg:last:pr-0"
        >
          <component
            :is="item.external ? 'a' : NuxtLink"
            v-bind="item.external
              ? { href: item.href, target: '_blank', rel: 'noopener noreferrer' }
              : { to: item.href }"
            class="font-heading text-lg font-bold text-gray-900 underline decoration-gray-300 underline-offset-4 hover:decoration-orange-500 transition-colors"
          >{{ item.title }}</component>
          <p class="mt-2 text-sm text-gray-600 leading-relaxed">{{ item.description }}</p>
        </li>
      </ul>
    </div>
  </section>
</template>
