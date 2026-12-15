import { getProductClassificationLabel, productClassifications } from './productClassification'
import { matchesProductFilter, type ProductFilter } from './productQuery'

export type ProductFieldDataType = 'text' | 'number' | 'date' | 'catalog'

export type ProductFieldDefinition = {
  key: string
  label: string
  type: ProductFieldDataType
  defaultVisible: boolean
  forceText?: boolean
}

export type ProductFieldFormatContext = {
  typeDeviceMap?: Record<string, string>
  customerMap?: Record<string, string>
}

export const productStatuses = [
  { id: '2', name: 'Activo' },
  { id: '1', name: 'Inactivo' }
]

export const productPeriodicities = Array.from({ length: 12 }, (_, idx) => {
  const id = String(idx + 1)
  return { id, name: idx === 0 ? '1 Mes' : `${id} Meses` }
})

export const PRODUCT_FIELDS: ProductFieldDefinition[] = [
  { key: 'productName', label: 'Nombre', type: 'text', defaultVisible: true },
  { key: 'brand', label: 'Marca', type: 'text', defaultVisible: true },
  { key: 'model', label: 'Modelo', type: 'text', defaultVisible: true },
  { key: 'productCode', label: 'Número de serie', type: 'text', defaultVisible: true, forceText: true },
  { key: 'licensePlate', label: 'Placa', type: 'text', defaultVisible: false, forceText: true },
  { key: 'location', label: 'Sede', type: 'text', defaultVisible: false },
  { key: 'invimaRegister', label: 'Registro Invima', type: 'text', defaultVisible: false, forceText: true },
  { key: 'origin', label: 'Clasificación del riesgo', type: 'text', defaultVisible: false },
  { key: 'typeDevice', label: 'Tipo de dispositivo', type: 'catalog', defaultVisible: false },
  { key: 'productClass', label: 'Clase', type: 'text', defaultVisible: false },
  { key: 'classification', label: 'Clasificación', type: 'catalog', defaultVisible: false },
  { key: 'customer', label: 'Cliente', type: 'catalog', defaultVisible: false },
  { key: 'status', label: 'Estado', type: 'catalog', defaultVisible: false },
  { key: 'voltage', label: 'Voltaje', type: 'text', defaultVisible: false },
  { key: 'power', label: 'Potencia', type: 'text', defaultVisible: false },
  { key: 'frequency', label: 'Frecuencia', type: 'text', defaultVisible: false },
  { key: 'amperage', label: 'Amperios', type: 'text', defaultVisible: false },
  { key: 'purchaseDate', label: 'Fecha de compra', type: 'date', defaultVisible: false },
  { key: 'bookValue', label: 'Valor contable', type: 'number', defaultVisible: false },
  { key: 'supplier', label: 'Proveedor', type: 'text', defaultVisible: false },
  { key: 'warranty', label: 'Garantía', type: 'text', defaultVisible: false },
  { key: 'warrantyStartDate', label: 'Fecha inicio garantía', type: 'date', defaultVisible: false },
  { key: 'warrantyEndDate', label: 'Fecha fin garantía', type: 'date', defaultVisible: false },
  { key: 'manual', label: 'Manual de usuario', type: 'text', defaultVisible: false },
  { key: 'periodicity', label: 'Periodicidad', type: 'catalog', defaultVisible: false },
  { key: 'placement', label: 'Ubicación', type: 'text', defaultVisible: false }
]

const FIELD_BY_KEY = new Map(PRODUCT_FIELDS.map(field => [field.key, field]))

export const getProductField = (key: string): ProductFieldDefinition | undefined => FIELD_BY_KEY.get(key)

export function getDefaultProductColumnVisibility(): Record<string, boolean> {
  return Object.fromEntries(PRODUCT_FIELDS.map(field => [field.key, field.defaultVisible]))
}

export function formatProductFieldValue(
  key: string,
  value: unknown,
  context?: ProductFieldFormatContext
): string {
  if (key === 'classification') {
    return getProductClassificationLabel(value as string | number | null | undefined)
  }

  if (key === 'status') {
    if (value == null || value === '' || String(value) === '0') return 'Sin estado'
    return productStatuses.find(item => item.id === String(value))?.name ?? String(value)
  }

  if (key === 'periodicity') {
    if (value == null || value === '' || String(value) === '0') return ''
    return productPeriodicities.find(item => item.id === String(value))?.name ?? String(value)
  }

  if (key === 'typeDevice') {
    if (value == null || value === '' || String(value) === '0') return ''
    const raw = String(value)
    return context?.typeDeviceMap?.[raw] ?? raw
  }

  if (key === 'customer') {
    if (value == null || value === '' || String(value) === '0') return ''
    const raw = String(value)
    return context?.customerMap?.[raw] ?? raw
  }

  if (value == null) return ''
  return String(value)
}

const normalizeForCompare = (value: unknown) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .trim()

const parseIsoDate = (value: unknown): number => {
  const text = String(value ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return NaN
  const timestamp = Date.parse(`${text}T00:00:00Z`)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === text ? timestamp : NaN
}

export function compareProductValues(
  key: string,
  a: unknown,
  b: unknown,
  context?: ProductFieldFormatContext
): number {
  const field = getProductField(key)
  const type = field?.type ?? 'text'

  if (type === 'number') {
    const numA = a == null || String(a).trim() === '' ? NaN : Number(a)
    const numB = b == null || String(b).trim() === '' ? NaN : Number(b)
    if (Number.isNaN(numA) && Number.isNaN(numB)) return 0
    if (Number.isNaN(numA)) return 1
    if (Number.isNaN(numB)) return -1
    return numA - numB
  }

  if (type === 'date') {
    const dateA = parseIsoDate(a)
    const dateB = parseIsoDate(b)
    if (Number.isNaN(dateA) && Number.isNaN(dateB)) return 0
    if (Number.isNaN(dateA)) return 1
    if (Number.isNaN(dateB)) return -1
    return dateA - dateB
  }

  const textA = normalizeForCompare(type === 'catalog' ? formatProductFieldValue(key, a, context) : a)
  const textB = normalizeForCompare(type === 'catalog' ? formatProductFieldValue(key, b, context) : b)
  return textA.localeCompare(textB, 'es', { numeric: true })
}

export function matchesProductFieldFilter(
  key: string,
  value: unknown,
  filter: ProductFilter,
  context?: ProductFieldFormatContext
): boolean {
  const field = getProductField(key)
  const type = field?.type ?? 'text'

  if (type === 'number' || type === 'date') {
    return matchesProductFilter(value, filter, type)
  }

  if (type === 'catalog') {
    const label = formatProductFieldValue(key, value, context)
    return matchesProductFilter(label, filter, 'text') || matchesProductFilter(value, filter, 'text')
  }

  return matchesProductFilter(value, filter, 'text')
}

export { productClassifications }
