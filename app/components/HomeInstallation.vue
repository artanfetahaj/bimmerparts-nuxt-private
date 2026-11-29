<script setup lang="ts">
const services = [
  {
    title: 'Motoronderdelen',
    description: 'Distributieriemen, waterpomp, thermostaat, bougies en meer.',
  },
  {
    title: 'Remmen & wielophanging',
    description: 'Remschijven, remblokken, veerpoten, lagers en roterende delen.',
  },
  {
    title: 'Vloeistoffen & filters',
    description: 'Olie-, lucht-, brandstof- en polenfilters met volledige service.',
  },
  {
    title: 'Elektronica & verlichting',
    description: 'Accu, dynamo, startmotor, sensoren en volledige verlichtingsets.',
  },
  {
    title: 'Carrosserie & exterieur',
    description: 'Spiegels, grilles, bumpers, spoilers en trim-onderdelen.',
  },
  {
    title: 'Transmissie & aandrijving',
    description: 'Koppeling, versnellingsbak, cardan en aandrijfassen.',
  },
]
</script>

<template>
  <section class="w-full py-20 overflow-hidden">
    <div class="outer-container">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-12 xl:gap-20 items-start">

        <!-- Copy -->
        <div>
          <h2 class="text-gray-900 font-black text-3xl sm:text-4xl leading-tight mb-4">
            Onderdeel besteld? Laat het direct monteren.
          </h2>

          <p class="text-gray-600 text-base leading-relaxed mb-6 max-w-lg">
            Via onze partner <a href="https://tofferautomotive.nl/" target="_blank" rel="noopener" class="text-gray-900 font-semibold underline decoration-orange-500 underline-offset-4 hover:text-orange-600 transition-colors">TOFFER Automotive</a> kunt u het
            bestelde onderdeel direct laten monteren door BMW&nbsp;&amp;&nbsp;MINI specialisten.
            Één aanspreekpunt, van het juiste onderdeel tot vakkundige installatie.
          </p>

          <ul class="mb-8 max-w-lg list-disc pl-5 space-y-1.5 text-sm text-gray-700 marker:text-gray-400">
            <li>BMW &amp; MINI gecertificeerde monteurs</li>
            <li>Volledig gegarandeerd vakmanschap</li>
            <li>Geen extra zoekwerk, wij leveren het onderdeel</li>
          </ul>

          <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
            <NuxtLink
              to="/contact"
              class="inline-flex items-center bg-orange-500 hover:bg-orange-600 text-zinc-900 text-sm font-semibold px-6 py-3 rounded-full transition-colors"
            >
              Montage aanvragen
            </NuxtLink>
            <NuxtLink
              to="/over-ons"
              class="text-gray-700 hover:text-orange-600 text-sm font-semibold underline decoration-gray-300 underline-offset-4 transition-colors"
            >
              Meer over TOFFER Automotive
            </NuxtLink>
          </div>
        </div>

        <!-- What can be fitted: a plain list, no icon tiles -->
        <div>
          <p class="text-sm text-gray-500 mb-3">Dit monteren we onder meer:</p>
          <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
            <div
              v-for="service in services"
              :key="service.title"
              class="border-t border-gray-200 py-4"
            >
              <dt class="text-sm font-semibold text-gray-900 leading-snug">{{ service.title }}</dt>
              <dd class="text-sm text-gray-600 mt-1 leading-relaxed">{{ service.description }}</dd>
            </div>
          </dl>
          <p class="border-t border-gray-200 pt-4 text-sm text-gray-600">
            Officieel montagepartner van BimmerParts:
            <a href="https://tofferautomotive.nl/" target="_blank" rel="noopener" class="font-semibold text-gray-900 underline decoration-gray-300 underline-offset-4 hover:decoration-orange-500">TOFFER Automotive</a>.
          </p>
        </div>

      </div>
    </div>
  </section>
</template>
