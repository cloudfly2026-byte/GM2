import test from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs/dist/exceljs.min.js'
import { buildProductsExportWorkbook, sanitizeExcelText } from '../src/utils/productExport'

test('CA07: exporta todos los resultados filtrados y ordenados en múltiples páginas respetando solo columnas visibles de datos', async () => {
  const rows = Array.from({ length: 15 }, (_, idx) => ({
    id: idx + 1,
    productName: `Monitor ${idx + 1}`,
    brand: 'Mindray',
    model: `M-${idx + 1}`,
    productCode: `000${idx + 1}`,
    licensePlate: `0045${idx}`,
    status: idx % 2 === 0 ? '2' : '1',
    classification: '2',
    bookValue: (idx + 1) * 100000,
    purchaseDate: '2026-05-10'
  }))

  const visibleColumnIds = ['select', 'productName', 'productCode', 'status', 'bookValue', 'action']
  const buffer = await buildProductsExportWorkbook(rows, visibleColumnIds)

  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buffer)
  const sheet = wb.worksheets[0]

  // 1 fila de encabezado + 15 filas de datos (aunque la paginación muestre 10)
  assert.equal(sheet.rowCount, 16)

  // Solo columnas de datos visibles (excluye select y action)
  const headers = (sheet.getRow(1).values as unknown[]).slice(1)
  assert.deepEqual(headers, ['Nombre', 'Número de serie', 'Estado', 'Valor contable'])

  // Verifica etiquetas legibles de catálogo
  assert.equal(sheet.getRow(2).getCell(3).value, 'Activo')
  assert.equal(sheet.getRow(3).getCell(3).value, 'Inactivo')
  assert.equal(sheet.getRow(16).getCell(1).value, 'Monitor 15')
})

test('CA08: preserva acentos, fechas, números, ceros iniciales de series/placas y neutraliza fórmulas', async () => {
  const rows = [
    {
      id: 1,
      productName: '=CMD("calc") Equipos Biomédicos ÁÉÍÓÚ ñ',
      productCode: '00045890',
      licensePlate: '00123',
      bookValue: 2500000.5,
      purchaseDate: '2026-03-19',
      supplier: '+SUM(A1:A5)'
    }
  ]

  const buffer = await buildProductsExportWorkbook(rows, [
    'productName',
    'productCode',
    'licensePlate',
    'bookValue',
    'purchaseDate',
    'supplier'
  ])

  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buffer)
  const sheet = wb.worksheets[0]
  const dataRow = sheet.getRow(2)

  // Ceros iniciales conservados como texto exacto
  assert.equal(dataRow.getCell(2).value, '00045890')
  assert.equal(typeof dataRow.getCell(2).value, 'string')
  assert.equal(dataRow.getCell(3).value, '00123')
  assert.equal(typeof dataRow.getCell(3).value, 'string')

  // Números conservados como tipo numérico
  assert.equal(dataRow.getCell(4).value, 2500000.5)
  assert.equal(typeof dataRow.getCell(4).value, 'number')

  // Fechas preservadas
  assert.equal(dataRow.getCell(5).value, '2026-03-19')

  // Acentos y protección contra inyección de fórmulas (nunca objeto formula)
  const nameVal = String(dataRow.getCell(1).value)
  assert.ok(nameVal.includes('Biomédicos ÁÉÍÓÚ ñ'))
  assert.equal(typeof dataRow.getCell(1).value, 'string')
  assert.ok(nameVal.startsWith("'="))

  const supplierVal = String(dataRow.getCell(6).value)
  assert.equal(typeof dataRow.getCell(6).value, 'string')
  assert.ok(supplierVal.startsWith("'+"))
})

test('sanitizeExcelText neutraliza prefijos peligrosos (=, +, -, @) sin alterar texto normal', () => {
  assert.equal(sanitizeExcelText('=1+1'), "'=1+1")
  assert.equal(sanitizeExcelText('+573001234567'), "'+573001234567")
  assert.equal(sanitizeExcelText('-100'), "'-100")
  assert.equal(sanitizeExcelText('@user'), "'@user")
  assert.equal(sanitizeExcelText('00123'), '00123')
  assert.equal(sanitizeExcelText('Monitor Biomédico'), 'Monitor Biomédico')
})
