import type { ProductFilter } from './productQuery'

export type ProductPreferences = {
  globalFilter: string
  status: string
  customer: string
  sorting: { id: string; desc: boolean }[]
  columnVisibility: Record<string, boolean>
  columnFilters: { id: string; value: ProductFilter }[]
  columnOrder?: string[]
}
export const emptyProductPreferences = (): ProductPreferences => ({
  globalFilter: '',
  status: '0',
  customer: '',
  sorting: [],
  columnVisibility: {},
  columnFilters: [],
  columnOrder: []
})
const keyFor = (user: string) => `gm2:products:v1:${encodeURIComponent(user)}`
const object = (value: unknown): value is Record<string, any> => value !== null && typeof value === 'object' && !Array.isArray(value)

export function readProductPreferences(storage: Pick<Storage, 'getItem'>, user: string): ProductPreferences {
  const defaults = emptyProductPreferences()
  if (!user) return defaults
  try {
    const saved = JSON.parse(storage.getItem(keyFor(user)) || 'null')
    if (!object(saved) || saved.version !== 1) return defaults
    if (typeof saved.globalFilter !== 'string' || typeof saved.status !== 'string' || typeof saved.customer !== 'string') return defaults
    if (!Array.isArray(saved.sorting) || !saved.sorting.every(item => object(item) && typeof item.id === 'string' && typeof item.desc === 'boolean')) return defaults
    if (!object(saved.columnVisibility) || !Object.values(saved.columnVisibility).every(value => typeof value === 'boolean')) return defaults
    if (!Array.isArray(saved.columnFilters) || !saved.columnFilters.every(item => object(item) && typeof item.id === 'string' && object(item.value) && ['contains', 'equals', 'gte', 'lte', 'between', 'in'].includes(item.value.operator) && typeof item.value.value === 'string' && (item.value.to === undefined || typeof item.value.to === 'string') && (item.value.values === undefined || (Array.isArray(item.value.values) && item.value.values.every((v: unknown) => typeof v === 'string'))))) return defaults
    if (saved.columnOrder !== undefined && (!Array.isArray(saved.columnOrder) || !saved.columnOrder.every((id: unknown) => typeof id === 'string'))) return defaults
    const columnVisibility =
      saved.columnVisibility.productName === false
        ? { ...saved.columnVisibility, productName: true }
        : saved.columnVisibility
    const columnOrder = Array.isArray(saved.columnOrder) ? saved.columnOrder : []
    return { globalFilter: saved.globalFilter, status: saved.status, customer: saved.customer, sorting: saved.sorting, columnVisibility, columnFilters: saved.columnFilters, columnOrder }
  } catch { return defaults }
}

export function saveProductPreferences(storage: Pick<Storage, 'setItem'>, user: string, preferences: ProductPreferences) {
  if (!user) return
  try { storage.setItem(keyFor(user), JSON.stringify({ ...preferences, version: 1 })) } catch { /* La consulta sigue funcionando sin almacenamiento disponible. */ }
}

export const clearProductFilters = (preferences: ProductPreferences): ProductPreferences => ({ ...preferences, globalFilter: '', status: '0', customer: '', columnFilters: [] })

export function normalizeProductColumnOrder(savedOrder: string[] | undefined, validDataIds: string[]): string[] {
  const validSet = new Set(validDataIds.filter(id => id !== 'select' && id !== 'action'))
  const seen = new Set<string>()
  const orderedData: string[] = []

  ;(savedOrder ?? []).forEach(id => {
    if (validSet.has(id) && !seen.has(id)) {
      seen.add(id)
      orderedData.push(id)
    }
  })

  validDataIds.forEach(id => {
    if (validSet.has(id) && !seen.has(id)) {
      seen.add(id)
      orderedData.push(id)
    }
  })

  return ['select', ...orderedData, 'action']
}

export function reorderProductColumns(
  currentOrder: string[] | undefined,
  draggedId: string,
  targetId: string,
  validDataIds: string[]
): string[] {
  const normalized = normalizeProductColumnOrder(currentOrder, validDataIds)
  if (
    !draggedId ||
    !targetId ||
    draggedId === targetId ||
    draggedId === 'select' ||
    draggedId === 'action' ||
    targetId === 'select' ||
    targetId === 'action'
  ) {
    return normalized
  }

  const dataOrder = normalized.filter(id => id !== 'select' && id !== 'action')
  const fromIndex = dataOrder.indexOf(draggedId)
  const toIndex = dataOrder.indexOf(targetId)
  if (fromIndex === -1 || toIndex === -1) return normalized

  const next = [...dataOrder]
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved)
  return ['select', ...next, 'action']
}
