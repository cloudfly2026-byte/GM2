import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchesProductFilter } from '../src/utils/productQuery'

test('la búsqueda de texto ignora mayúsculas y acentos', () => {
  assert.equal(matchesProductFilter('Biomédico', { operator: 'contains', value: 'BIOMEDICO' }), true)
  assert.equal(matchesProductFilter('Monitor', { operator: 'contains', value: 'bomba' }), false)
})

test('los límites numéricos son inclusivos y no comparan lexicográficamente', () => {
  assert.equal(matchesProductFilter(100, { operator: 'between', value: '20', to: '100' }, 'number'), true)
  assert.equal(matchesProductFilter(9, { operator: 'between', value: '20', to: '100' }, 'number'), false)
  assert.equal(matchesProductFilter(null, { operator: 'gte', value: '0' }, 'number'), false)
  assert.equal(matchesProductFilter('no aplica', { operator: 'gte', value: '0' }, 'number'), false)
})

test('las fechas ISO se filtran por intervalo sin convertir vacíos en fechas', () => {
  const filter = { operator: 'between' as const, value: '2026-01-01', to: '2026-12-31' }
  assert.equal(matchesProductFilter('2026-12-31', filter, 'date'), true)
  assert.equal(matchesProductFilter('2027-01-01', filter, 'date'), false)
  assert.equal(matchesProductFilter('', filter, 'date'), false)
})

test('igualdad de catálogo admite identificadores numéricos y texto', () => {
  assert.equal(matchesProductFilter(2, { operator: 'equals', value: '2' }), true)
  assert.equal(matchesProductFilter('12', { operator: 'equals', value: '2' }), false)
})

test('un filtro sin valor no descarta registros', () => {
  assert.equal(matchesProductFilter(null, { operator: 'contains', value: '' }), true)
})

test('el filtro multi-ítem (in) admite varios valores ignorando mayúsculas y acentos', () => {
  const filter = { operator: 'in' as const, value: '', values: ['MINDRAY', 'Welch Allyn'] }
  assert.equal(matchesProductFilter('Mindray', filter), true)
  assert.equal(matchesProductFilter('WELCH ALLYN', filter), true)
  assert.equal(matchesProductFilter('Pulmo-Med', filter), false)
  assert.equal(matchesProductFilter('Cualquiera', { operator: 'in', value: '', values: [] }), true)
})
