import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PRODUCT_FIELDS,
  getProductField,
  getDefaultProductColumnVisibility,
  formatProductFieldValue,
  compareProductValues,
  matchesProductFieldFilter
} from '../src/utils/productFields'

test('el catálogo compartido define etiquetas coherentes con el formulario y preserva series/placas como texto', () => {
  assert.equal(getProductField('productName')?.label, 'Nombre')
  assert.equal(getProductField('productCode')?.label, 'Número de serie')
  assert.equal(getProductField('productCode')?.forceText, true)
  assert.equal(getProductField('licensePlate')?.forceText, true)
  assert.equal(getProductField('location')?.label, 'Sede')
  assert.equal(getProductField('placement')?.label, 'Ubicación')
  assert.equal(getProductField('bookValue')?.type, 'number')
  assert.equal(getProductField('purchaseDate')?.type, 'date')
  assert.equal(getProductField('warrantyStartDate')?.type, 'date')
  assert.equal(getProductField('warrantyEndDate')?.type, 'date')
  assert.ok(PRODUCT_FIELDS.every(field => field.key !== 'select' && field.key !== 'action'))
})

test('la visibilidad por defecto usa los mismos IDs de columna que el catálogo (incluyendo typeDevice)', () => {
  const visibility = getDefaultProductColumnVisibility()
  assert.equal(visibility.productName, true)
  assert.equal(visibility.brand, true)
  assert.equal(visibility.model, true)
  assert.equal(visibility.productCode, true)
  assert.equal(visibility.typeDevice, false)
  assert.equal('productType' in visibility, false)
})

test('los catálogos muestran etiquetas legibles en lugar de códigos crudos', () => {
  assert.equal(formatProductFieldValue('status', '2'), 'Activo')
  assert.equal(formatProductFieldValue('status', '1'), 'Inactivo')
  assert.equal(formatProductFieldValue('status', '0'), 'Sin estado')
  assert.equal(formatProductFieldValue('classification', '1'), 'Apoyo')
  assert.equal(formatProductFieldValue('classification', '2'), 'Biomédico')
  assert.equal(formatProductFieldValue('periodicity', '1'), '1 Mes')
  assert.equal(formatProductFieldValue('periodicity', '6'), '6 Meses')
  assert.equal(formatProductFieldValue('periodicity', '12'), '12 Meses')
  assert.equal(formatProductFieldValue('typeDevice', 5, { typeDeviceMap: { '5': 'Monitor de signos vitales' } }), 'Monitor de signos vitales')
  assert.equal(formatProductFieldValue('typeDevice', 'Bomba de infusión'), 'Bomba de infusión')
  assert.equal(formatProductFieldValue('customer', 10, { customerMap: { '10': 'Clinica Norte' } }), 'Clinica Norte')
  assert.equal(matchesProductFieldFilter('customer', 10, { operator: 'in', value: '', values: ['Clinica Norte', 'Hospital Sur'] }, { customerMap: { '10': 'Clinica Norte' } }), true)
})

test('el ordenamiento compara números, fechas y etiquetas de catálogo correctamente', () => {
  assert.ok(compareProductValues('bookValue', 900, 12000) < 0)
  assert.ok(compareProductValues('bookValue', '100000', '20000') > 0)
  assert.ok(compareProductValues('purchaseDate', '2025-12-31', '2026-01-02') < 0)
  assert.ok(compareProductValues('status', '2', '1') < 0) // Activo < Inactivo
  assert.ok(compareProductValues('productName', 'Ácido', 'Bomba') < 0)
})

test('el filtro por columna en campos de catálogo evalúa etiquetas legibles y códigos', () => {
  assert.equal(matchesProductFieldFilter('status', '2', { operator: 'contains', value: 'activo' }), true)
  assert.equal(matchesProductFieldFilter('status', '1', { operator: 'equals', value: 'Inactivo' }), true)
  assert.equal(matchesProductFieldFilter('classification', '2', { operator: 'contains', value: 'biomedico' }), true)
  assert.equal(matchesProductFieldFilter('periodicity', '6', { operator: 'contains', value: '6 meses' }), true)
  assert.equal(matchesProductFieldFilter('bookValue', 150000, { operator: 'between', value: '100000', to: '200000' }), true)
  assert.equal(matchesProductFieldFilter('purchaseDate', '2026-06-15', { operator: 'between', value: '2026-01-01', to: '2026-12-31' }), true)
})
