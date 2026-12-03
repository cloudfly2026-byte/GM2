export const productClassifications = [
  { id: 1, name: 'Apoyo' },
  { id: 2, name: 'Biomédico' }
]

export const getProductClassificationLabel = (value: string | number | null | undefined) =>
  productClassifications.find(item => String(item.id) === String(value))?.name ||
  (value == null || value === '' || String(value) === '0' ? 'Sin clasificación' : String(value))
