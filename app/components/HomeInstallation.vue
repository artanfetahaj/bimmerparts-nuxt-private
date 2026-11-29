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
  <!-- Full-bleed photo of the TOFFER Automotive workshop, text on the dark side -->
  <section class="relative w-full overflow-hidden bg-zinc-950 py-20 lg:py-28">
    <img
      src="/images/New/Toffer-Automotive_Elin-de-Wilde-14-scaled.jpg"
      alt="BMW M3 Cabrio op de brug in de werkplaats van TOFFER Automotive"
      loading="lazy"
      class="absolute inset-0 h-full w-full object-cover object-[75%_center]"
    />
    <div class="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/80 to-zinc-950/10 max-lg:from-zinc-950/90 max-lg:via-zinc-950/80 max-lg:to-zinc-950/60" aria-hidden="true" />

    <div class="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-zinc-950 via-zinc-950/70 to-transparent" aria-hidden="true" />

    <div class="outer-container relative">
      <div class="max-w-xl">
        <h2 class="font-heading text-white font-black text-3xl sm:text-5xl leading-tight mb-5">
          Onderdeel besteld? Laat het direct monteren.
        </h2>

        <p class="text-white/80 text-base leading-relaxed mb-6">
          Via onze partner <a href="https://tofferautomotive.nl/" target="_blank" rel="noopener" class="text-white font-semibold underline decoration-orange-500 underline-offset-4 hover:text-orange-400 transition-colors">TOFFER Automotive</a> kunt u het
          bestelde onderdeel direct laten monteren door BMW&nbsp;&amp;&nbsp;MINI specialisten.
          Één aanspreekpunt, van het juiste onderdeel tot vakkundige installatie.
        </p>

        <ul class="mb-8 list-disc pl-5 space-y-1.5 text-sm text-white/80 marker:text-orange-500">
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
            class="text-white/90 hover:text-white text-sm font-semibold underline decoration-white/40 underline-offset-4 transition-colors"
          >
            Meer over TOFFER Automotive
          </NuxtLink>
        </div>
      </div>

      <!-- What can be fitted -->
      <div class="mt-14 lg:mt-20">
        <p class="text-sm text-white/60 mb-3">Dit monteren we onder meer:</p>
        <dl class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8">
          <div
            v-for="service in services"
            :key="service.title"
            class="border-t border-white/20 py-4"
          >
            <dt class="text-sm font-semibold text-white leading-snug">{{ service.title }}</dt>
            <dd class="text-sm text-white/70 mt-1 leading-relaxed">{{ service.description }}</dd>
          </div>
        </dl>
      </div>
    </div>
  </section>
</template>
