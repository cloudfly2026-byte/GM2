export type ProductFilter = {
  operator: 'contains' | 'equals' | 'gte' | 'lte' | 'between' | 'in'
  value: string
  to?: string
  values?: string[]
}

const normalize = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim()

export function matchesProductFilter(value: unknown, filter: ProductFilter, type: 'text' | 'number' | 'date' = 'text'): boolean {
  if (filter.operator === 'in') {
    if (!Array.isArray(filter.values) || filter.values.length === 0) return true
    const actualNorm = normalize(value)
    return filter.values.some(item => normalize(item) === actualNorm)
  }

  if (!filter.value && !filter.to) return true
  if (value == null || String(value).trim() === '') return false

  if (filter.operator === 'contains') return normalize(value).includes(normalize(filter.value))
  if (filter.operator === 'equals') return normalize(value) === normalize(filter.value)

  const convert = (input: unknown): number => {
    if (input == null || String(input).trim() === '') return NaN
    if (type === 'date') {
      const text = String(input)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return NaN
      const timestamp = Date.parse(text + 'T00:00:00Z')
      return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === text ? timestamp : NaN
    }
    return Number(input)
  }

  const actual = convert(value)
  const lower = filter.value ? convert(filter.value) : -Infinity
  const upper = filter.to ? convert(filter.to) : Infinity
  if (!Number.isFinite(actual) || Number.isNaN(lower) || Number.isNaN(upper)) return false
  if (filter.operator === 'gte') return actual >= lower
  if (filter.operator === 'lte') return actual <= lower
  return actual >= lower && actual <= upper
}
