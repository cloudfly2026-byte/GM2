import test from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs/dist/exceljs.min.js'
import {
  MAX_IMPORT_ROWS,
  buildProductsImportTemplateWorkbook,
  parseProductsExcelWorkbook,
  parseProductsImportFile,
  isOfficialTemplateHeaders,
  suggestColumnMappings,
  validateColumnMappings,
  applyColumnMappings,
  createImportSession,
  updateSessionCell,
  applyBulkFieldEdit,
  toggleRowExcluded,
  applyValidationResponse,
  getImportSummary
} from '../src/utils/productImport'

test('CA09: genera plantilla XLSX sin columna Cliente, con hoja Catalogos con desplegables y hoja Instrucciones, y la reconoce automáticamente', async () => {
  const buffer = await buildProductsImportTemplateWorkbook({
    typeDevices: [
      { id: 5, typeDevice: 'Monitor de signos vitales' },
      { id: 6, typeDevice: 'Fonendoscopio' }
    ]
  })

  const parsed = await parseProductsExcelWorkbook(buffer, 'plantilla.xlsx')
  assert.equal(parsed.sheets.length, 3)
  assert.equal(parsed.sheets[0].name, 'Productos')
  assert.equal(parsed.sheets[1].name, 'Catalogos')
  assert.equal(parsed.sheets[2].name, 'Instrucciones')
  assert.equal(isOfficialTemplateHeaders(parsed.sheets[0].headers), true)
  assert.equal(parsed.sheets[0].headers.includes('Cliente'), false)
  assert.equal(parsed.sheets[1].headers.includes('Cliente'), false)
  assert.ok(parsed.sheets[0].rows.length >= 1)

  // Verificar que los desplegables nativos de Excel apuntan a la hoja Catalogos
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buffer)
  const prodSheet = wb.getWorksheet('Productos')!
  const headerVals = (prodSheet.getRow(1).values as unknown[]).slice(1)
  const statusCol = headerVals.indexOf('Estado') + 1
  const typeCol = headerVals.indexOf('Tipo de dispositivo') + 1

  assert.equal(prodSheet.getCell(2, statusCol).dataValidation?.type, 'list')
  assert.equal(prodSheet.getCell(2, statusCol).dataValidation?.formulae?.[0], '=Catalogos!$C$2:$C$3')
  assert.equal(prodSheet.getCell(2, typeCol).dataValidation?.formulae?.[0], '=Catalogos!$A$2:$A$3')

  // Solo Nombre, Marca, Modelo y Número de serie son obligatorios y resaltados en amarillo
  const guideSheet = wb.getWorksheet('Instrucciones')!
  const requiredInGuide = guideSheet
    .getRows(2, guideSheet.rowCount - 1)!
    .filter(r => r.getCell(2).value === 'Sí')
    .map(r => r.getCell(1).value)
  assert.deepEqual(requiredInGuide, ['Nombre', 'Marca', 'Modelo', 'Número de serie'])
  assert.equal((prodSheet.getRow(1).getCell(1).fill as any)?.fgColor?.argb, 'FFFFFF00')
  assert.equal((prodSheet.getRow(1).getCell(4).fill as any)?.fgColor?.argb, 'FFFFFF00')
  assert.equal((prodSheet.getRow(1).getCell(5).fill as any)?.fgColor?.argb, undefined)
})

test('CA10 y CA22: Excel personalizado sugiere relaciones con ejemplos y bloquea obligatorios faltantes o duplicados', async () => {
  const wb = new ExcelJS.Workbook()
  const sheet1 = wb.addWorksheet('Resumen')
  sheet1.addRow(['Nota'])
  const sheet2 = wb.addWorksheet('Inventario')
  sheet2.addRow(['Equipo', 'Fabricante', 'Ref', 'Serial', 'Placa Activo', 'Columna Extra'])
  sheet2.addRow(['Monitor', 'Mindray', 'MEC1200', '00045', '0012', 'Ignorar'])
  const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer

  const parsed = await parseProductsExcelWorkbook(buffer, 'inventario_propio.xlsx')
  assert.equal(parsed.sheets.length, 2)
  assert.equal(parsed.sheets[1].name, 'Inventario')
  assert.equal(isOfficialTemplateHeaders(parsed.sheets[1].headers), false)
  assert.equal(parsed.sheets[1].rows[0].rowNumber, 2)
  assert.equal(parsed.sheets[1].rows[0].values['Serial'], '00045')

  const suggestions = suggestColumnMappings(parsed.sheets[1].headers)
  assert.equal(suggestions['productName'], 'Equipo')
  assert.equal(suggestions['brand'], 'Fabricante')
  assert.equal(suggestions['productCode'], 'Serial')
  assert.equal(suggestions['licensePlate'], 'Placa Activo')

  // Un Excel personalizado con Nombre mapeado puede avanzar; si falta Nombre se bloquea
  const checkPartialOk = validateColumnMappings(suggestions, { requireCustomer: false })
  assert.equal(checkPartialOk.valid, true)

  const checkMissing = validateColumnMappings({ ...suggestions, productName: '' }, { requireCustomer: false })
  assert.equal(checkMissing.valid, false)
  assert.ok(checkMissing.missingRequired.some(f => f.key === 'productName'))

  // Asignación duplicada de la misma columna Excel a dos campos de GM2
  const checkDup = validateColumnMappings({ ...suggestions, model: 'Serial' }, { requireCustomer: false })
  assert.equal(checkDup.valid, false)
  assert.ok(checkDup.duplicateExcelColumns.includes('Serial'))
})

test('CA13, CA23, CA24, CA25, CA26 y CA27: edición, corrección común solo sobre selección, excluir/reincorporar y protección contra respuestas obsoletas', () => {
  const mappedRows = applyColumnMappings(
    [
      { rowNumber: 2, values: { Nombre: 'Monitor 1', Estado: 'Activo', Cliente: '10' } },
      { rowNumber: 3, values: { Nombre: 'Monitor 2', Estado: 'Invalido', Cliente: '' } },
      { rowNumber: 4, values: { Nombre: 'Monitor 3', Estado: 'Activo', Cliente: '' } }
    ],
    { productName: 'Nombre', status: 'Estado', customer: 'Cliente' }
  )

  let session = createImportSession(mappedRows)
  assert.equal(session.dataVersion, 1)
  assert.equal(getImportSummary(session).canConfirm, false) // aún no validado

  // Simular respuesta de validación del servidor para versión 1
  session = applyValidationResponse(
    session,
    {
      dryRun: true,
      replayed: false,
      totalRows: 3,
      validCount: 1,
      errorCount: 2,
      excludedCount: 0,
      createdCount: 0,
      failedCount: 0,
      rows: [
        { rowNumber: 2, status: 'VALID', errors: {} },
        { rowNumber: 3, status: 'ERROR', errors: { status: 'Estado inválido' } },
        { rowNumber: 4, status: 'ERROR', errors: { customer: 'Cliente obligatorio' } }
      ]
    },
    1
  )

  let summary = getImportSummary(session)
  assert.equal(summary.readyCount, 1)
  assert.equal(summary.errorCount, 2)
  assert.equal(summary.canConfirm, true)

  // CA24: corrección común afecta SOLO filas explícitamente seleccionadas (solo fila 3, NO fila 4)
  session = applyBulkFieldEdit(session, [3], 'customer', '10')
  assert.equal(session.rows[1].data.customer, '10')
  assert.equal(session.rows[2].data.customer, '')
  assert.equal(session.hasManualEdits, true)
  assert.equal(getImportSummary(session).needsValidation, true)
  assert.equal(getImportSummary(session).canConfirm, false)

  // CA25: respuesta de validación anterior (version 1) NO debe sobrescribir la edición (version 2)
  const staleVersion = 1
  session = applyValidationResponse(
    session,
    {
      dryRun: true,
      replayed: false,
      totalRows: 3,
      validCount: 3,
      errorCount: 0,
      excludedCount: 0,
      createdCount: 0,
      failedCount: 0,
      rows: [
        { rowNumber: 2, status: 'VALID', errors: {} },
        { rowNumber: 3, status: 'VALID', errors: {} },
        { rowNumber: 4, status: 'VALID', errors: {} }
      ]
    },
    staleVersion
  )
  assert.equal(getImportSummary(session).needsValidation, true)
  assert.equal(getImportSummary(session).canConfirm, false)

  // CA13 / CA27: excluir y reincorporar fila exige revalidación sin perder el número de fila original
  session = updateSessionCell(session, 3, 'status', 'Activo')
  session = toggleRowExcluded(session, 4)
  assert.equal(session.rows[2].excluded, true)
  assert.equal(session.rows[2].rowNumber, 4)

  const currentVersion = session.dataVersion
  session = applyValidationResponse(
    session,
    {
      dryRun: true,
      replayed: false,
      totalRows: 3,
      validCount: 2,
      errorCount: 0,
      excludedCount: 1,
      createdCount: 0,
      failedCount: 0,
      rows: [
        { rowNumber: 2, status: 'VALID', errors: {} },
        { rowNumber: 3, status: 'VALID', errors: {} },
        { rowNumber: 4, status: 'EXCLUDED', errors: {} }
      ]
    },
    currentVersion
  )

  summary = getImportSummary(session)
  assert.equal(summary.readyCount, 2)
  assert.equal(summary.excludedCount, 1)
  assert.equal(summary.errorCount, 0)
  assert.equal(summary.canConfirm, true)

  // Reincorporar fila 4 vuelve a exigir validación
  session = toggleRowExcluded(session, 4)
  assert.equal(session.rows[2].excluded, false)
  assert.equal(getImportSummary(session).needsValidation, true)
  assert.equal(getImportSummary(session).canConfirm, false)
})

test('rechaza archivos que excedan el máximo de filas permitido', async () => {
  const wb = new ExcelJS.Workbook()
  const sheet = wb.addWorksheet('Productos')
  sheet.addRow(['Nombre'])
  for (let i = 0; i < MAX_IMPORT_ROWS + 1; i++) {
    sheet.addRow([`Equipo ${i + 1}`])
  }
  const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer

  await assert.rejects(() => parseProductsExcelWorkbook(buffer, 'grande.xlsx'), /1000|1\.000/)
})

test('importa CSV con separador punto y coma conservando ceros iniciales y rechaza otros formatos', async () => {
  const csvContent = '\uFEFFNombre;Marca;Número de serie;Placa\r\n"Monitor, Vital";MINDRAY;0009123;0045\r\n'
  const csvBuffer = new TextEncoder().encode(csvContent).buffer
  const parsed = await parseProductsImportFile(csvBuffer, 'equipos.csv')

  assert.equal(parsed.sheets.length, 1)
  assert.equal(parsed.sheets[0].rows.length, 1)
  assert.equal(parsed.sheets[0].rows[0].values['Nombre'], 'Monitor, Vital')
  assert.equal(parsed.sheets[0].rows[0].values['Número de serie'], '0009123')
  assert.equal(parsed.sheets[0].rows[0].values['Placa'], '0045')

  const docxBuffer = new TextEncoder().encode('fake-word').buffer
  await assert.rejects(() => parseProductsImportFile(docxBuffer, 'documento.docx'), /Excel.*CSV/i)
})
