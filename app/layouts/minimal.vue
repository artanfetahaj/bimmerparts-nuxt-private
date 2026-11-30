<!-- Only the logo: no menu, search, cart icon or footer -->
<template>
  <header class="w-full bg-white border-b shadow-sm">
    <div class="container mx-auto px-6 py-3">
      <NuxtLink to="/" aria-label="BimmerParts, naar de homepagina" class="inline-block">
        <img src="/images/bimmerparts-logo.svg" alt="BIMMERParts" class="h-auto w-[160px] lg:w-[220px] object-contain" />
      </NuxtLink>
    </div>
  </header>
  <slot />
</template>
