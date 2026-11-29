<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { getProductBrands } from '~/services/productBrand'

useSeoMeta({
  title: 'Cobra Suspension | BimmerParts',
  description: 'Cobra Suspension verlagingsveren en schroefsets voor BMW en MINI. Meer dan 30 jaar ervaring, TüV gecertificeerd en gemaakt van de hoogste kwaliteit materialen.',
})

const cobraId = ref<string | null>(null)

onMounted(async () => {
  try {
    const brands = await getProductBrands()
    const found = brands.find(
      (b) => b.slug?.toLowerCase().includes('cobra') || b.name?.toLowerCase().includes('cobra')
    )
    if (found) cobraId.value = found.id
  } catch (e) {
    console.error('cobra-suspension.vue: failed to resolve brand id', e)
  }
})

const cobraLink = computed(() =>
  cobraId.value ? `/producten?brand=${encodeURIComponent(cobraId.value)}` : '/producten?brand=Cobra'
)
</script>

<template>
  <div class="min-h-screen bg-white">

    <!-- ── Hero ── -->
    <section class="bg-white pt-12 pb-0 overflow-hidden">
      <div class="container mx-auto px-6 md:px-10">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div class="pb-12 lg:pb-16 space-y-6">
            <span class="inline-block text-xs font-semibold uppercase tracking-[0.18em] text-orange-500">Partnermerk</span>
            <h1 class="text-4xl sm:text-5xl lg:text-6xl font-bold text-gray-900 leading-[1.1]">
              THE POWER<br>OF CONTROL!
            </h1>
            <div class="w-12 h-1 bg-orange-500 rounded-full" />
            <p class="text-lg text-gray-600 leading-relaxed max-w-lg">
              Cobra Suspension biedt diverse verlagingsveren en schroefsets aan om het onderstel en de wegligging van uw auto te verbeteren. Onze verlagingsveren en schroefsets worden geproduceerd aan de hand van de hoogste standaarden.
            </p>
            <p class="text-gray-600 leading-relaxed max-w-lg">
              De beste veersystemen kun je alleen maken met 1e klas materialen, de modernste productiemethoden en de best getrainde medewerkers. In al onze producten zult u de mix van deze drie eigenschappen herkennen. Met minder neemt Cobra Suspension geen genoegen!
            </p>
            <p class="text-gray-600 leading-relaxed max-w-lg">
              Elk product wordt door en door gecontroleerd en pas daarna wordt ons TüV kwaliteitslabel toegekend. U weet dan welke kwaliteit u koopt. Producten van Cobra Suspension voldoen aan de strengste eisen.
            </p>
            <div class="flex flex-wrap gap-3">
              <NuxtLink
                :to="cobraLink"
                class="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 transition-colors text-zinc-900 font-medium px-6 py-3 rounded-lg text-sm"
              >
                Bekijk alle Cobra producten
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="m9 18 6-6-6-6"/></svg>
              </NuxtLink>
            </div>
          </div>
          <div class="flex items-center justify-center p-8 lg:p-12">
            <NuxtImg
              src="/images/Cobra-suspensions-logo.png"
              alt="Cobra Suspension"
              class="max-w-sm w-full h-auto object-contain"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- ── Verlagingsveren ── -->
    <section class="bg-gray-50 py-16">
      <div class="container mx-auto px-6 md:px-10">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          <div class="space-y-4">
            <span class="inline-block text-xs font-semibold uppercase tracking-[0.18em] text-orange-500">Product</span>
            <h2 class="text-3xl sm:text-4xl font-bold text-gray-900 leading-tight">Verlagingsveren</h2>
            <div class="w-10 h-1 bg-orange-500 rounded-full" />
          </div>
          <div class="space-y-4 text-gray-600 leading-relaxed">
            <p>Cobra Suspension heeft meer dan <strong class="text-gray-900">30 jaar ervaring</strong> met het ontwikkelen en produceren van veren en verlagingsveren. Daardoor verbeteren onze verlagingsveren de handling van uw auto met behoud van veiligheid en rijkwaliteiten.</p>
            <p>Verlagingsveren van Cobra Suspension zijn gemaakt van Chroom-Silicium verenstaal met een extra hoge trekvastheid van Europese makelij. De verlagingsveren worden "koud" gewikkeld met CNC gestuurde wikkelautomaten, daarna met hitte behandeld en gekogelstraald voor een extra lange levensduur.</p>
            <p>Alle veren krijgen een anti-corrosie behandeling en worden vervolgens met poederlak geëpoxeerd voor een mooie en langdurige corrosiebestendige bescherming.</p>
            <p>Door het ontwerp van de originele veer te optimaliseren en het zwaartepunt van de auto te verlagen, verbeteren de prestaties en de uitstraling van uw auto. Door de toepassing van progressieve elementen in het ontwerp kunnen Cobra verlagingsveren de handling van uw auto flink verbeteren terwijl het rijcomfort behouden blijft.</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ── In hoogte verstelbare veren ── -->
    <section class="bg-white py-16">
      <div class="container mx-auto px-6 md:px-10">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          <div class="space-y-4">
            <span class="inline-block text-xs font-semibold uppercase tracking-[0.18em] text-orange-500">Product</span>
            <h2 class="text-3xl sm:text-4xl font-bold text-gray-900 leading-tight">In hoogte verstelbare veren</h2>
            <div class="w-10 h-1 bg-orange-500 rounded-full" />
          </div>
          <div class="space-y-4 text-gray-600 leading-relaxed">
            <p>Cobra Suspension in hoogte verstelbare verlagingsveren zijn geschikt voor auto's met <strong class="text-gray-900">adaptieve schokdempers (DDC of EDC)</strong>. In hoogte verstelbare verlagingsveren zijn het ideale product voor degenen die de adaptieve ophanging willen behouden, maar ook in hoogte verstelbaar willen zijn op hun voertuig.</p>
            <p>Met de in hoogte verstelbare veren hoeft u uw OEM-schokdempers niet te vervangen door schroefsets, aangezien de mouwen zijn ontworpen voor de montage van de OEM-schokdemper. De in hoogte verstelbare veren bieden een verstelbaarheid van <strong class="text-gray-900">0–50 mm</strong>, afhankelijk van het voertuig.</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ── Schroefsets ── -->
    <section class="bg-gray-900 py-16">
      <div class="container mx-auto px-6 md:px-10">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          <div class="space-y-4">
            <span class="inline-block text-xs font-semibold uppercase tracking-[0.18em] text-orange-400">Product</span>
            <h2 class="text-3xl sm:text-4xl font-bold text-white leading-tight">Schroefsets</h2>
            <div class="w-10 h-1 bg-orange-500 rounded-full" />
          </div>
          <div class="space-y-4 text-gray-300 leading-relaxed">
            <p>De Cobra Suspension schroefsets zijn uitsluitend ontworpen en geproduceerd door de beste technici. Elke toepassing combineert zijn bewezen technologie met de unieke kenmerken van uw auto voor de ultieme rit, de perfecte wegligging en het sportieve comfort.</p>
          </div>
        </div>

        <!-- EVO-S Card -->
        <div class="mt-12 bg-gray-800 rounded-2xl p-8 border border-gray-700">
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div class="space-y-4">
              <h3 class="text-xl font-bold text-white">Cobra Suspension EVO-S Schroefset</h3>
              <div class="w-8 h-1 bg-orange-500 rounded-full" />
              <p class="text-gray-300 text-sm leading-relaxed">
                Ervaar het ultieme rijcomfort en sportieve prestaties met de Cobra Suspension EVO S schroefset, speciaal ontworpen voor dagelijks gebruik. Deze schroefset biedt een perfecte balans tussen comfort en sportiviteit, waardoor deze ideaal is voor zowel normaal straatgebruik als pittig rijden.
              </p>
              <p class="text-gray-300 text-sm leading-relaxed">
                De EVO S schroefset is eenvoudig in hoogte verstelbaar, waardoor je een breed scala aan aanpassingen hebt om je voertuig precies zo af te stemmen als jij wilt. Met premium veren, speciaal afgestemd op de asbelasting van jouw voertuig, zorgt de EVO S voor een verbeterde rijkwaliteit en optimale prestaties.
              </p>
              <p class="text-gray-300 text-sm leading-relaxed">
                Visueel spreekt de EVO S schroefset voor zich. De <strong class="text-white">zwarte schokdempers met blauwe verstelbare ringen en gunmetal veren</strong> geven je voertuig een premium en sportieve uitstraling.
              </p>
            </div>
            <div class="space-y-4 text-gray-300 text-sm leading-relaxed">
              <p>
                De instelbare stijfheid voegt een extra dimensie toe aan je rijervaring, waardoor je de handling naar wens kunt aanpassen, of je nu rustig door de stad rijdt of op een bochtige weg vol gas geeft.
              </p>
              <p>
                De EVO S Coilovers zijn ontworpen met duurzaamheid in gedachten. Het innovatieve aanpassingsplatform voor de schokdempers met set-in-schroef, geïnspireerd door onze EVO III en EVO R schroefsets, biedt niet alleen soepele en gemakkelijke aanpassingen, maar zorgt er ook voor dat het product lang meegaat.
              </p>
              <NuxtLink
                :to="cobraLink"
                class="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 transition-colors text-zinc-900 font-medium px-5 py-2.5 rounded-lg text-sm mt-2"
              >
                Bekijk alle EVO-S schroefsets
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="m9 18 6-6-6-6"/></svg>
              </NuxtLink>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ── CTA ── -->
    <section class="bg-white py-16">
      <div class="container mx-auto px-6 md:px-10 text-center space-y-6">
        <h2 class="text-3xl font-bold text-gray-900">Klaar om uw rijervaring te verbeteren?</h2>
        <p class="text-gray-600 max-w-xl mx-auto">Bekijk ons volledige assortiment Cobra Suspension producten en vind de perfecte set voor uw BMW of MINI.</p>
        <NuxtLink
          :to="cobraLink"
          class="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 transition-colors text-zinc-900 font-semibold px-8 py-4 rounded-lg"
        >
          Bekijk alle Cobra Suspension producten
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="m9 18 6-6-6-6"/></svg>
        </NuxtLink>
      </div>
    </section>

  </div>
</template>
