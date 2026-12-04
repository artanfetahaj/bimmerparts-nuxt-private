<script setup lang="ts">
import { ref, onMounted } from 'vue'
import authService from '@/services/auth'
import { useLocale } from '@/stores/locale'

definePageMeta({ layout: 'blank' })
useHead({ title: 'E-mailadres bevestigen | BimmerParts' })

const { t } = useLocale()
const route = useRoute()

const state = ref<'checking' | 'done' | 'invalid' | 'login'>('checking')
const loginUrl = ref('/account/login')

onMounted(async () => {
  const token = typeof route.query.token === 'string' ? route.query.token : ''
  if (!token) {
    state.value = 'invalid'
    return
  }

  // Confirming needs the account the link was made for: log in first, then come back here
  loginUrl.value = `/account/login?redirect=${encodeURIComponent(route.fullPath)}`
  if (!authService.isAuthenticated()) {
    state.value = 'login'
    return
  }

  try {
    await authService.verifyEmail(token)
    state.value = 'done'
  } catch (error: any) {
    state.value = error?.response?.status === 401 ? 'login' : 'invalid'
  }
})
</script>

<template>
  <div class="min-h-screen bg-gray-50 flex items-center justify-center px-4">
    <div class="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center">
      <h1 class="text-xl font-bold text-gray-900 mb-3">{{ t('verify.title') }}</h1>
      <p class="text-sm text-gray-600 mb-6" role="status">{{ t(`verify.${state}`) }}</p>
      <NuxtLink
        v-if="state !== 'checking'"
        :to="state === 'login' ? loginUrl : '/account?tab=orders'"
        class="inline-block rounded-xl bg-orange-500 hover:bg-orange-600 px-5 py-2.5 text-sm font-semibold text-zinc-900"
      >
        {{ t(state === 'login' ? 'verify.toLogin' : 'verify.toOrders') }}
      </NuxtLink>
    </div>
  </div>
</template>
