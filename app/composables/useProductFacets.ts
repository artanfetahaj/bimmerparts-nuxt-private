import api from '@/services/api'

export interface ProductFacets {
  total: number
  /** brand id => products */
  brands: Record<string, number>
  oem: number
  price_ranges: { min: number | null; max: number | null; total: number }[]
  main_categories: Record<string, number>
  product_categories: Record<string, number>
  /** by subcategory slug */
  subcategories: Record<string, number>
}

/**
 * The number of products behind each filter choice. Shared by the sidebar and the phone panel. Without an answer
 * (older API, network) the filters simply show no numbers.
 */
export function useProductFacets() {
  const facets = useState<ProductFacets | null>('filter-facets', () => null)
  const request = useState<number>('filter-facets-request', () => 0)

  async function fetchFacets(filter: Record<string, any>) {
    const current = ++request.value
    try {
      const response = await api.get('/products/facets', { params: { filter } })
      // An older answer can arrive after a newer question
      if (current === request.value) facets.value = response.data?.data ?? null
    } catch {
      if (current === request.value) facets.value = null
    }
  }

  return { facets, fetchFacets }
}
