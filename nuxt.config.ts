import tailwindcss from '@tailwindcss/vite'

// Single source of truth for the backend URL. Vercel/Amplify may provide it under different names.
const API_URL = process.env.API_URL || process.env.NUXT_PUBLIC_API_URL || process.env.VITE_APP_HOST_API || ''
// CSP sources must be an origin: a source with a path (".../api", no trailing slash) only matches that exact path
// and would block every request to /api/public/*.
const API_ORIGIN = (() => { try { return API_URL ? new URL(API_URL).origin : '' } catch { return '' } })()

// Fail the build if the API URL uses plain HTTP in production
if (process.env.NODE_ENV === 'production') {
  const apiUrl = API_URL
  if (apiUrl.startsWith('http://')) {
    throw new Error(`[SECURITY] API_URL must use HTTPS in production, got: ${apiUrl}`)
  }
}

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: process.env.NODE_ENV !== 'production' },
  //
  routeRules: {
    // Cached server rendering (ISR): crawlers and visitors get complete HTML from the CDN, the API is only hit
    // when an entry expires. Expirations are in seconds. Listing pages keep their filter query strings in the
    // cache key (allowQuery), everything else is ignored so random params cannot fill the cache.
    '/': { isr: { expiration: 600 } },
    '/producten': {
      isr: {
        expiration: 3600,
        allowQuery: ['page', 'search', 'main_category', 'product_category', 'subcategory', 'brand', 'car_model', 'car', 'price_min', 'price_max'],
      },
    },
    '/producten/**': { isr: { expiration: 600 } },
    '/bmw-model-codes': { isr: { expiration: 3600 } },
    '/mini-model-codes': { isr: { expiration: 3600 } },
    // Not prerendered: a prerendered page gets a hash-based CSP with 'strict-dynamic', which blocked the lazily
    // imported chunks and made hydration fail (error 500 screen on every refresh). ISR uses the nonce CSP like the rest.
    '/over-ons': { isr: { expiration: 3600 } },
    '/contact': { isr: { expiration: 3600 } },
    // Private / transactional pages: client-only and kept out of search results.
    // Strictest CSP: no GTM hosts (GTM is intentionally not loaded on these routes).
    '/winkelwagen': { ssr: false, robots: false },
    '/kassa': {
      ssr: false, robots: false,
      security: {
        headers: {
          contentSecurityPolicy: {
            'default-src': ["'self'"],
            'script-src': ["'self'", "'nonce-{{nonce}}'", "'strict-dynamic'"],
            'style-src': ["'self'", "'unsafe-inline'"],
            'connect-src': ["'self'", API_ORIGIN || 'http://localhost:8000'],
            'img-src': ["'self'", 'data:', 'https://bimmerparts-public.s3.eu-central-1.amazonaws.com', 'https://besa-crm.s3.eu-central-1.amazonaws.com', 'https://www.mollie.com'],
            'frame-src': ['https://www.mollie.com'],
            'form-action': ["'self'", 'https://www.mollie.com'],
            'frame-ancestors': ["'none'"],
            'base-uri': ["'self'"],
            'object-src': ["'none'"],
            'upgrade-insecure-requests': true,
          },
        },
      },
    },
    '/bestelling-bevestigd': {
      ssr: false, robots: false,
      security: {
        headers: {
          contentSecurityPolicy: {
            'default-src': ["'self'"],
            'script-src': ["'self'", "'nonce-{{nonce}}'", "'strict-dynamic'"],
            'style-src': ["'self'", "'unsafe-inline'"],
            'connect-src': ["'self'", API_ORIGIN || 'http://localhost:8000'],
            'img-src': ["'self'", 'data:'],
            'frame-src': ["'none'"],
            'form-action': ["'self'"],
            'frame-ancestors': ["'none'"],
            'base-uri': ["'self'"],
            'object-src': ["'none'"],
            'upgrade-insecure-requests': true,
          },
        },
      },
    },
    '/account/**': {
      ssr: false, robots: false,
      security: {
        headers: {
          contentSecurityPolicy: {
            'default-src': ["'self'"],
            'script-src': ["'self'", "'nonce-{{nonce}}'", "'strict-dynamic'"],
            'style-src': ["'self'", "'unsafe-inline'"],
            'connect-src': ["'self'", API_ORIGIN || 'http://localhost:8000'],
            'img-src': ["'self'", 'data:'],
            'frame-src': ["'none'"],
            'form-action': ["'self'"],
            'frame-ancestors': ["'none'"],
            'base-uri': ["'self'"],
            'object-src': ["'none'"],
            'upgrade-insecure-requests': true,
          },
        },
      },
    },
    '/wishlist': { robots: false },
  },

  runtimeConfig: {
    geocodeApiUrl: process.env.NUXT_GEOCODE_API_URL || process.env.VITE_GEOCODE_API_URL || '',
    geocodeApiKey: process.env.NUXT_GEOCODE_API_KEY || process.env.VITE_GEOCODE_API_KEY || '',
    public: {
      apiUrl: API_URL || 'http://127.0.0.1:8000/api',
      // Google Tag Manager container (e.g. GTM-XXXXXXX). Only loaded when set; consent mode gates what fires.
      gtmId: process.env.NUXT_PUBLIC_GTM_ID || '',
    },
  },
  
   app: {
    head: {
      htmlAttrs: {
        lang: 'nl',
      },

      link: [
        // Favicon: the stripes on a full white square without rounded corners of its own. Google crops it into a circle
        // and iOS/Android round it, so the corners must be white too (the old one had black corners that showed).
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon/favicon.svg' },
        { rel: 'icon', type: 'image/png', sizes: '96x96', href: '/favicon/favicon-96x96.png' },
        { rel: 'icon', type: 'image/png', sizes: '48x48', href: '/favicon/favicon-48x48.png' },
        { rel: 'shortcut icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/favicon/apple-touch-icon.png' },
        { rel: 'manifest', href: '/favicon/site.webmanifest' },
      ],

      meta: [
        {
          name: 'viewport',
          content: 'width=device-width, initial-scale=1',
        },
      ],
    },
  },
  sitemap: {
    cacheMaxAgeSeconds: 60 * 60, // product sitemap walks the whole catalogue via the API; rebuild hourly at most
    sources: ['/api/__sitemap__/urls'],
    // Old English URLs only redirect to the Dutch ones; private pages must not be listed
    exclude: [
      '/products/**', '/products', '/about', '/cart', '/checkout', '/order-thanks',
      '/winkelwagen', '/kassa', '/bestelling-bevestigd', '/account/**', '/wishlist',
      '/privacy', '/terms', // placeholder pages, noindexed
    ],
  },
  robots: {
    disallow: ['/winkelwagen', '/kassa', '/bestelling-bevestigd', '/account', '/wishlist'],
  },
  site: {
    // The canonical address: bimmerparts.nl redirects to www, so canonicals and og:url must say www
    url: 'https://www.bimmerparts.nl',
    name: 'bimmerparts.nl',
    description: 'Originele en aftermarket BMW onderdelen voor alle modellen. Snel geleverd vanuit eigen voorraad.',
    defaultLocale: 'nl',
  },
  seo: {
    meta: {
      title: 'BimmerParts, Originele BMW Onderdelen',
      description: 'Originele en aftermarket BMW onderdelen voor alle modellen. Snel geleverd vanuit eigen voorraad.',
      themeColor: [
        { content: '#18181b', media: '(prefers-color-scheme: dark)' },
        { content: 'white', media: '(prefers-color-scheme: light)' },
      ],
      twitterCreator: '@bimmerpartsnl',
      twitterSite: '@bimmerpartsnl',
      author: 'BimmerParts',
      colorScheme: 'dark light',
      applicationName: 'BimmerParts',

      // Nuxt SEO Utils already sets the below tags for you
      ogSiteName: 'BimmerParts',
      ogLocale: 'nl_NL',
      ogType: 'website',
      // No fixed ogUrl: a fixed one made every page claim to be the homepage. Nuxt SEO sets og:url per page.
      ogTitle: 'BimmerParts, Originele BMW Onderdelen',
      ogImage: '/images/hero2.png',
      twitterImage: '/images/hero2.png',

      robots: 'index, follow',
    }
  },
  modules: ['nuxt-security', 'shadcn-nuxt', '@nuxtjs/seo', '@nuxt/image', '@pinia/nuxt'],

  security: {
    // Disable entirely in dev — Nuxt dev server injects Vite HMR scripts, devtools and inline
    // bootstrap code without nonces, which would all be blocked by a strict CSP.
    // Headers are only meaningful (and enforced by Amplify's customHttp.yml) in production.
    enabled: process.env.NODE_ENV === 'production',

    nonce: true,

    // nuxt-security rate-limiter and request-size-limiter conflict with SWR/ISR caching on Nitro,
    // where prerender routes are served without going through the Node handler at all.
    // The API already enforces its own rate limits; disabling here avoids false 429s on cached routes.
    rateLimiter: false,
    requestSizeLimiter: false,

    headers: {
      strictTransportSecurity: {
        maxAge: 31536000,
        includeSubdomains: true,
        preload: true,
      },
      // The default (credentialless) makes the browser refuse cross-origin iframes that do not opt in, such as the Google Maps embed on /contact
      crossOriginEmbedderPolicy: false,
      xFrameOptions: 'DENY',
      xContentTypeOptions: 'nosniff',
      referrerPolicy: 'strict-origin-when-cross-origin',
      permissionsPolicy: {
        camera: [],
        microphone: [],
        geolocation: [],
        payment: [],
        usb: [],
      },
      // When NUXT_CSP_REPORT_ONLY=true, switch to report-only mode (Amplify env var).
      // SWR/prerender routes bypass the Nitro handler, so CSP for those pages is set
      // in customHttp.yml using hash-based allowlists instead of nonces.
      contentSecurityPolicy: process.env.NUXT_CSP_REPORT_ONLY === 'true' ? false : {
        'default-src': ["'self'"],
        'script-src': [
          "'self'",
          "'nonce-{{nonce}}'",
          "'strict-dynamic'",
          'https://www.googletagmanager.com',
        ],
        'style-src': ["'self'", "'unsafe-inline'"],
        'connect-src': [
          "'self'",
          API_ORIGIN || 'http://localhost:8000',
          'https://*.google-analytics.com',
          'https://*.googletagmanager.com',
        ],
        'img-src': [
          "'self'",
          'data:',
          // Product images (the actual CDN bucket used by bimmerparts)
          'https://bimmerparts-public.s3.eu-central-1.amazonaws.com',
          // Legacy / CRM bucket referenced in some admin-uploaded images
          'https://besa-crm.s3.eu-central-1.amazonaws.com',
          'https://www.google-analytics.com',
          'https://www.googletagmanager.com',
          'https://www.mollie.com', // payment method logos in the checkout
        ],
        'frame-src': ['https://www.googletagmanager.com', 'https://www.google.com'], // google.com: Maps on the contact page
        'form-action': ["'self'", 'https://www.mollie.com'],
        'frame-ancestors': ["'none'"],
        'base-uri': ["'self'"],
        'object-src': ["'none'"],
        'upgrade-insecure-requests': true,
      },
    },
  },
  buildModules: ["@nuxtjs/svg"],
  
  image: {
    format: ['webp'],
    screens: {
      default: 320,
      xxs: 480,
      xs: 576,
      sm: 768,
      md: 996,
      lg: 1200,
      xl: 1367,
      xxl: 1600,
      '4k': 1921,
    },

    // domains: ['besasuite.nl', 'besa-crm.s3.eu-central-1.amazonaws.com'],

    alias: {
      youtube: 'https://img.youtube.com',
      vimeo: 'https://i.vimeocdn.com',
    }
  },
  
  shadcn: {
    prefix: '',
    componentDir: './app/components/ui'
  },
  css: ['~/assets/css/tailwind.css'],
  vite: {
    plugins: [
      tailwindcss(),
    ],
    // app/services/api.ts reads import.meta.env.NUXT_PUBLIC_API_URL. Feed it from API_URL (the variable
    // set on Vercel), otherwise the client falls back to http://127.0.0.1:8000 and every API call 404s.
    define: {
      'import.meta.env.NUXT_PUBLIC_API_URL': JSON.stringify(API_URL),
    },
  },
  //
  nitro: {
    // Vercel's function runtime cannot require() ES modules: pinia's CommonJS build did require('vue') and
    // crashed every SSR route with ERR_REQUIRE_ESM. Bundle them instead of shipping them as node_modules.
    externals: {
      inline: [
        'pinia', '@pinia/nuxt', 'vue', '@vue/server-renderer', '@vue/shared',
        // Packages that depend on vue and ship a CommonJS entry (Nitro only provides an ESM stub for 'vue').
        'lucide-vue-next', 'vue-demi', '@floating-ui/vue', '@tanstack/vue-virtual', 'reka-ui', '@vueuse/core', '@vueuse/shared',
      ],
    },
    prerender: {
      failOnError: false,
      // Never crawl: following links from /producten prerendered ~900 product pages per build,
      // each hitting the API. Only the routes with `prerender: true` in routeRules are built.
      crawlLinks: false,
      ignore: ['/producten', '/products', '/winkelwagen', '/kassa', '/bestelling-bevestigd', '/account', '/wishlist'],
    }
  }
})