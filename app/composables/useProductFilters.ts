import { computed, onMounted } from 'vue'
import api from '@/services/api'
import { getProductBrands, type ProductBrand } from '@/services/productBrand'
import { useCarVariantStore } from '@/stores/car-variant.store'
import { useCategoryStore } from '@/stores/category.store'
import { getSeriesLabel } from '@/collections/bmw-series'
import { carNameNl } from '@/utils/car-labels'

export interface ActiveFilter {
  /** Unique per chip: each chosen brand has its own */
  key: string
  label: string
  remove: () => void | Promise<unknown>
}

export const CATEGORY_KEYS = ['main_category', 'product_category', 'subcategory'] as const

/** The order choices: the value in the address, the label and the API sort ("" is the API's own order) */
export const SORTS = [
  { value: 'relevantie', label: 'Relevantie', api: '' },
  { value: 'nieuw', label: 'Nieuwste', api: '!created_at' },
  { value: 'prijs-oplopend', label: 'Prijs: laag naar hoog', api: 'price' },
  { value: 'prijs-aflopend', label: 'Prijs: hoog naar laag', api: '!price' },
  { value: 'naam', label: 'Naam: A tot Z', api: 'name' },
] as const

const euro = (value: number) => `€${value.toLocaleString('nl-NL')}`

export function priceLabel(min?: number | null, max?: number | null): string {
  if (min && max) return `${euro(min)} – ${euro(max)}`
  if (max) return `Tot ${euro(max)}`
  if (min) return `Vanaf ${euro(min)}`
  return ''
}

/** The filters of the product overview. The URL query is the single source of truth; only the chosen car is in a store. */
export function useProductFilters() {
  const route = useRoute()
  const router = useRouter()
  const carStore = useCarVariantStore()
  const categoryStore = useCategoryStore()

  const param = (key: string) => (route.query[key] as string) || ''

  /** Change filters; an empty value removes one. A change always goes back to page 1. */
  function update(patch: Record<string, string | undefined>) {
    const query: Record<string, any> = { ...route.query }
    for (const [key, value] of Object.entries(patch)) {
      if (value) query[key] = value
      else delete query[key]
    }
    delete query.page
    return router.replace({ query })
  }

  const clearedCategory = { main_category: undefined, product_category: undefined, subcategory: undefined }

  // ─── Brands ────────────────────────────────────────────────────────────────
  const brands = useState<ProductBrand[]>('filter-brands', () => [])

  /** The chosen brands as written in the address: ids, or names from marketing pages */
  const brandValues = computed(() => param('brand').split(',').filter(Boolean))
  const brandFor = (raw: string) => brands.value.find(
    b => b.id === raw || b.name.toLowerCase() === raw.toLowerCase() || b.slug.toLowerCase() === raw.toLowerCase(),
  )
  const isBrandSelected = (id: string) => brandValues.value.some(raw => raw === id || brandFor(raw)?.id === id)

  function toggleBrand(id: string) {
    const ids = brandValues.value.map(raw => brandFor(raw)?.id ?? raw)
    const next = ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id]
    return update({ brand: next.join(',') || undefined })
  }

  // ─── Order ─────────────────────────────────────────────────────────────────
  // Relevance only exists with a search term and is then the default; otherwise newest first
  const defaultSort = computed(() => (param('search') ? 'relevantie' : 'nieuw'))
  const sortOptions = computed(() => SORTS.filter(s => s.value !== 'relevantie' || param('search')))
  const sort = computed(() => (sortOptions.value.some(s => s.value === param('sort')) ? param('sort') : defaultSort.value))
  const setSort = (value: string) => update({ sort: value === defaultSort.value ? undefined : value })
  /** What to send to the API, "" for its own order */
  const apiSort = computed(() => {
    if (sort.value === defaultSort.value) return ''
    return SORTS.find(s => s.value === sort.value)?.api ?? ''
  })

  // ─── Car ───────────────────────────────────────────────────────────────────
  const carModelNames = useState<Record<string, string>>('filter-car-model-names', () => ({}))

  const modelName = (series?: string | null, code?: string | null) =>
    [carNameNl(getSeriesLabel(series)), code?.toUpperCase()].filter(Boolean).join(' ')

  const carLabel = computed(() => {
    const variant = carStore.selectedVariant
    if (variant) return `${modelName(variant.car_model?.series, variant.car_model?.code)} ${variant.full_name}`.trim()
    const model = carStore.selectedModel
    if (model) return modelName(model.series, model.code)
    // A link from a model page carries the model in the address only
    const id = param('car_model')
    return id ? carModelNames.value[id] || 'Gekozen model' : ''
  })

  async function clearCar() {
    // The address first: the list reacts to the store and would otherwise put the old address back
    await update({ car: undefined, car_model: undefined })
    carStore.clearVariant()
  }

  // ─── Active filters ────────────────────────────────────────────────────────
  const categoryLabel = computed(() => {
    if (param('subcategory')) return categoryStore.getSubcategoryBySlug(param('subcategory'))?.name ?? param('subcategory')
    if (param('product_category')) return categoryStore.getProductCategoryById(param('product_category'))?.name ?? 'Categorie'
    if (param('main_category')) return categoryStore.getMainCategoryById(param('main_category'))?.name ?? 'Categorie'
    return ''
  })

  const activeFilters = computed<ActiveFilter[]>(() => {
    const list: ActiveFilter[] = []
    if (carLabel.value) list.push({ key: 'car', label: carLabel.value, remove: clearCar })
    if (param('search')) list.push({ key: 'search', label: `Zoekterm: ${param('search')}`, remove: () => update({ search: undefined }) })
    if (categoryLabel.value) list.push({ key: 'category', label: categoryLabel.value, remove: () => update(clearedCategory) })
    const price = priceLabel(Number(param('price_min')) || null, Number(param('price_max')) || null)
    if (price) list.push({ key: 'price', label: price, remove: () => update({ price_min: undefined, price_max: undefined }) })
    for (const raw of brandValues.value) {
      list.push({
        key: `brand-${raw}`,
        label: brandFor(raw)?.name ?? 'Merk',
        remove: () => update({ brand: brandValues.value.filter(value => value !== raw).join(',') || undefined }),
      })
    }
    if (param('oem')) list.push({ key: 'oem', label: 'Origineel BMW/MINI', remove: () => update({ oem: undefined }) })
    return list
  })

  async function clearAll() {
    // The chosen order is not a filter and stays
    await router.replace({ query: param('sort') && param('sort') !== 'relevantie' ? { sort: param('sort') } : {} })
    carStore.clearVariant()
  }

  // ─── API ───────────────────────────────────────────────────────────────────
  /** The filters as the API takes them, for the list and for the counts. Brand names still need their id. */
  const apiFilters = computed(() => {
    const filters: Record<string, any> = {
      car_variants: carStore.selectedVariant?.id ? [carStore.selectedVariant.id] : undefined,
      car_model: carStore.selectedModel?.id || param('car_model') || undefined,
      search: param('search') || undefined,
      main_category: param('main_category') || undefined,
      product_category: param('product_category') || undefined,
      subcategory: param('subcategory') || undefined,
      brand: param('brand') || undefined,
      oem: param('oem') ? 1 : undefined,
      price_min: Number(param('price_min')) || undefined,
      price_max: Number(param('price_max')) || undefined,
    }
    return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined))
  })

  const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

  /** Marketing pages (e.g. /eventuri) link with ?brand=Name; the API expects ids */
  async function withBrandIds(filters: Record<string, any>) {
    const values = String(filters.brand ?? '').split(',').filter(Boolean)
    if (values.every(value => ID_RE.test(value))) return filters
    try {
      if (brands.value.length === 0) brands.value = await getProductBrands()
    } catch {
      return filters
    }
    return { ...filters, brand: values.map(value => brandFor(value)?.id ?? value).join(',') }
  }

  onMounted(() => {
    if (brands.value.length === 0) {
      getProductBrands().then((list) => { brands.value = list }).catch(() => {})
    }
    if (param('car_model') && !carStore.selectedModel && !carModelNames.value[param('car_model')]) {
      api.get('/car-models', { params: { limit: 200 } })
        .then((res) => {
          carModelNames.value = Object.fromEntries(
            (res.data?.data || []).map((m: any) => [String(m.id), modelName(m.series, m.code) || m.name]),
          )
        })
        .catch(() => {})
    }
  })

  return {
    param, update, clearedCategory, brands, isBrandSelected, toggleBrand, sort, sortOptions, setSort, apiSort,
    carLabel, clearCar, activeFilters, clearAll, apiFilters, withBrandIds,
  }
}
