import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyProductPreferences, readProductPreferences, saveProductPreferences, clearProductFilters } from '../src/utils/productTablePreferences'

const memory = () => {
  const data = new Map<string, string>()
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
}

test('restaura consulta completa sin compartirla entre usuarios', () => {
  const storage = memory()
  const state = { ...emptyProductPreferences(), globalFilter: 'monitor', status: '2', customer: '15', sorting: [{ id: 'bookValue', desc: true }], columnVisibility: { brand: false }, columnFilters: [{ id: 'brand', value: { operator: 'contains' as const, value: 'acme' } }] }
  saveProductPreferences(storage, 'ana', state)
  assert.deepEqual(readProductPreferences(storage, 'ana'), state)
  assert.deepEqual(readProductPreferences(storage, 'luis'), emptyProductPreferences())
})

test('limpiar filtros conserva orden y columnas y no restaura filtros antiguos', () => {
  const storage = memory()
  const original = { ...emptyProductPreferences(), globalFilter: 'monitor', status: '2', customer: '3', columnVisibility: { brand: false }, sorting: [{ id: 'brand', desc: false }] }
  saveProductPreferences(storage, 'ana', clearProductFilters(original))
  const restored = readProductPreferences(storage, 'ana')
  assert.equal(restored.globalFilter, '')
  assert.equal(restored.status, '0')
  assert.equal(restored.customer, '')
  assert.deepEqual(restored.columnFilters, [])
  assert.deepEqual(restored.columnVisibility, original.columnVisibility)
  assert.deepEqual(restored.sorting, original.sorting)
})

test('ignora JSON roto y configuraciones con tipos inválidos', () => {
  for (const raw of ['{', 'null', '{"version":1,"globalFilter":{},"sorting":[null],"columnFilters":[{"id":"brand","value":null}]}']) {
    assert.deepEqual(readProductPreferences({ getItem: () => raw }, 'ana'), emptyProductPreferences())
  }
})

test('almacenamiento no disponible y usuario anónimo no rompen la consulta', () => {
  const storage = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('quota') } }
  assert.deepEqual(readProductPreferences(storage, 'ana'), emptyProductPreferences())
  assert.doesNotThrow(() => saveProductPreferences(storage, 'ana', emptyProductPreferences()))
  const anonymous = { getItem: () => { assert.fail('No leer preferencias anónimas') }, setItem: () => { assert.fail('No guardar preferencias anónimas') } }
  readProductPreferences(anonymous, '')
  saveProductPreferences(anonymous, '', emptyProductPreferences())
})

test('la columna productName siempre permanece visible aunque estuviera oculta en preferencias guardadas', () => {
  const storage = memory()
  const saved = { ...emptyProductPreferences(), columnVisibility: { productName: false, brand: false } }
  saveProductPreferences(storage, 'ana', saved)
  const restored = readProductPreferences(storage, 'ana')
  assert.equal(restored.columnVisibility.productName, true)
  assert.equal(restored.columnVisibility.brand, false)
})

test('persiste filtros multi-ítem (in) e ignora valores inválidos en arreglo values', () => {
  const storage = memory()
  const state = {
    ...emptyProductPreferences(),
    columnFilters: [{ id: 'brand', value: { operator: 'in' as const, value: '', values: ['Mindray', 'Welch Allyn'] } }]
  }
  saveProductPreferences(storage, 'ana', state)
  assert.deepEqual(readProductPreferences(storage, 'ana'), state)

  const corrupted = JSON.stringify({
    version: 1,
    globalFilter: '',
    status: '0',
    customer: '',
    sorting: [],
    columnVisibility: {},
    columnFilters: [{ id: 'brand', value: { operator: 'in', value: '', values: [123] } }]
  })
  assert.deepEqual(readProductPreferences({ getItem: () => corrupted }, 'ana'), emptyProductPreferences())
})
