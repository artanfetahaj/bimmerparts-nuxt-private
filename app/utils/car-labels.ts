// Dutch display labels for car data that the API returns in English ("3 Series", "petrol").
// Display only: filters and API calls must keep using the original values.

const FUEL_TYPES: Record<string, string> = {
  petrol: 'Benzine',
  gasoline: 'Benzine',
  diesel: 'Diesel',
  hybrid: 'Hybride',
  'plug-in hybrid': 'Plug-in hybride',
  electric: 'Elektrisch',
  lpg: 'LPG',
  cng: 'CNG',
}

export function fuelTypeLabel(value?: string | null): string {
  if (!value) return ''
  const key = value.trim().toLowerCase()
  return FUEL_TYPES[key] ?? value.charAt(0).toUpperCase() + value.slice(1)
}

/** "3 Series" -> "3 Serie", "X Series" -> "X Serie". Other model names stay as they are. */
export function carNameNl(value?: string | null): string {
  return value ? value.replace(/\bSeries\b/g, 'Serie') : ''
}
