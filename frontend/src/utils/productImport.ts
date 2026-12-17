import ExcelJS from 'exceljs/dist/exceljs.min.js'
import {
  PRODUCT_FIELDS,
  productClassifications,
  productPeriodicities,
  productStatuses,
  type ProductFieldDataType
} from './productFields'

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024 // 10 MB
export const MAX_IMPORT_ROWS = 1000
export const MAX_IMPORT_SHEETS = 10

export type ImportFieldDefinition = {
  key: string
  label: string
  type: ProductFieldDataType
  required: boolean
  forceText?: boolean
  synonyms: string[]
}

const REQUIRED_KEYS = new Set(['productName', 'brand', 'model', 'productCode'])

const FIELD_SYNONYMS: Record<string, string[]> = {
  productName: ['nombre', 'equipo', 'producto', 'nombre del equipo', 'nombre producto', 'descripcion'],
  brand: ['marca', 'fabricante'],
  model: ['modelo', 'referencia', 'ref'],
  productCode: ['numero de serie', 'serie', 'serial', 'codigo', 'codigo producto', 'no serie', 'n serie'],
  licensePlate: ['placa', 'placa activo', 'matricula', 'activo fijo', 'inventario'],
  location: ['sede', 'ciudad', 'sucursal'],
  placement: ['ubicacion', 'ubicacion especifica', 'area', 'servicio', 'colocacion'],
  invimaRegister: ['registro invima', 'invima', 'reg invima', 'registro sanitario'],
  origin: ['clasificacion del riesgo', 'riesgo', 'clase de riesgo', 'procedencia'],
  typeDevice: ['tipo de dispositivo', 'tipo dispositivo', 'tipo de producto', 'tipo equipo', 'tipo'],
  productClass: ['clase', 'clase producto'],
  classification: ['clasificacion', 'categoria'],
  status: ['estado', 'estatus', 'status'],
  voltage: ['voltaje', 'tension'],
  power: ['potencia', 'watts'],
  frequency: ['frecuencia', 'hz'],
  amperage: ['amperios', 'amperaje', 'corriente'],
  purchaseDate: ['fecha de compra', 'fecha compra', 'compra'],
  bookValue: ['valor contable', 'valor libro', 'valor', 'precio', 'costo'],
  supplier: ['proveedor', 'distribuidor'],
  warranty: ['garantia', 'tiempo garantia'],
  warrantyStartDate: ['fecha inicio garantia', 'inicio garantia', 'desde garantia'],
  warrantyEndDate: ['fecha fin garantia', 'fin garantia', 'vence garantia', 'hasta garantia'],
  manual: ['manual de usuario', 'manual'],
  periodicity: ['periodicidad', 'frecuencia mantenimiento', 'mantenimiento'],
  datosMetrologicos: ['datos metrologicos', 'metrologia', 'observaciones metrologicas'],
  customer: ['cliente', 'empresa', 'institucion', 'hospital', 'clinica']
}

export const IMPORT_FIELDS: ImportFieldDefinition[] = [
  ...PRODUCT_FIELDS.map(f => ({
    key: f.key,
    label: f.label,
    type: f.type,
    required: REQUIRED_KEYS.has(f.key),
    forceText: f.forceText,
    synonyms: FIELD_SYNONYMS[f.key] ?? []
  })),
  {
    key: 'datosMetrologicos',
    label: 'Datos metrológicos',
    type: 'text',
    required: false,
    synonyms: FIELD_SYNONYMS.datosMetrologicos
  }
]

const normalizeHeader = (text: unknown): string =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim()

export type ParsedExcelRow = {
  rowNumber: number
  values: Record<string, string>
}

export type ParsedExcelSheet = {
  name: string
  headers: string[]
  samples: Record<string, string[]>
  rows: ParsedExcelRow[]
}

export type ParsedExcelWorkbook = {
  fileName: string
  sheets: ParsedExcelSheet[]
}

export type ImportTemplateOptions = {
  typeDevices?: { id: number | string; typeDevice: string }[]
}

export async function buildProductsImportTemplateWorkbook(
  options: ImportTemplateOptions = {}
): Promise<ArrayBuffer> {
  // La columna Cliente no va en la plantilla porque el cliente destino se selecciona en el importador
  const fields = IMPORT_FIELDS.filter(f => f.key !== 'customer')

  const wb = new ExcelJS.Workbook()
  wb.creator = 'GM2 Equibiomedic'
  wb.created = new Date()

  const sheet = wb.addWorksheet('Productos')
  sheet.columns = fields.map(field => ({
    header: field.label,
    key: field.key,
    width: Math.max(field.label.length + 6, 18)
  }))

  const headerRow = sheet.getRow(1)
  headerRow.font = { bold: true }
  fields.forEach((field, idx) => {
    if (field.required) {
      headerRow.getCell(idx + 1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFFF00' }
      }
    }
  })

  const exampleValues: Record<string, string> = {
    productName: 'Monitor de signos vitales',
    brand: 'MINDRAY',
    model: 'MEC1200',
    productCode: '00012345',
    licensePlate: '00456',
    location: 'Medellín',
    placement: 'UCI Piso 2',
    invimaRegister: '2020DM-0012345',
    origin: 'IIB',
    typeDevice: options.typeDevices?.[0]?.typeDevice || 'Monitor de signos vitales',
    productClass: 'Equipo médico',
    classification: 'Biomédico',
    status: 'Activo',
    voltage: '110V',
    power: '60W',
    frequency: '60Hz',
    amperage: '1.5A',
    purchaseDate: '2026-03-15',
    bookValue: '2500000',
    supplier: 'Equibiomedic',
    warranty: '12 meses',
    warrantyStartDate: '2026-03-15',
    warrantyEndDate: '2027-03-15',
    manual: 'Digital',
    periodicity: '6 Meses',
    datosMetrologicos: 'Calibración anual'
  }

  const sampleRow = sheet.addRow(exampleValues)
  fields.forEach((field, idx) => {
    if (field.forceText || field.type === 'date') {
      sampleRow.getCell(idx + 1).numFmt = '@'
    }
  })

  // Hoja 2: Catálogos para listas desplegables reales de Excel (sin que el usuario deba saber IDs)
  const catalogs = wb.addWorksheet('Catalogos')
  catalogs.columns = [
    { header: 'Tipo de dispositivo', key: 'typeDevice', width: 32 },
    { header: 'Clasificación', key: 'classification', width: 18 },
    { header: 'Estado', key: 'status', width: 16 },
    { header: 'Periodicidad', key: 'periodicity', width: 16 }
  ]
  catalogs.getRow(1).font = { bold: true }

  const typeDeviceNames =
    options.typeDevices && options.typeDevices.length > 0
      ? options.typeDevices.map(t => String(t.typeDevice).trim()).filter(Boolean)
      : ['Monitor de signos vitales', 'Bomba de infusión', 'Otros']
  const classificationNames = productClassifications.map(c => c.name)
  const statusNames = productStatuses.map(s => s.name)
  const periodicityNames = productPeriodicities.map(p => p.name)

  const maxCatalogRows = Math.max(
    typeDeviceNames.length,
    classificationNames.length,
    statusNames.length,
    periodicityNames.length
  )

  for (let i = 0; i < maxCatalogRows; i++) {
    catalogs.addRow({
      typeDevice: typeDeviceNames[i] ?? '',
      classification: classificationNames[i] ?? '',
      status: statusNames[i] ?? '',
      periodicity: periodicityNames[i] ?? ''
    })
  }

  // Aplicar desplegables (Data Validation) en la hoja Productos (filas 2 a 1001)
  const validationFormulaByKey: Record<string, string> = {}
  if (typeDeviceNames.length > 0) validationFormulaByKey.typeDevice = `=Catalogos!$A$2:$A$${typeDeviceNames.length + 1}`
  if (classificationNames.length > 0)
    validationFormulaByKey.classification = `=Catalogos!$B$2:$B$${classificationNames.length + 1}`
  if (statusNames.length > 0) validationFormulaByKey.status = `=Catalogos!$C$2:$C$${statusNames.length + 1}`
  if (periodicityNames.length > 0)
    validationFormulaByKey.periodicity = `=Catalogos!$D$2:$D$${periodicityNames.length + 1}`

  fields.forEach((field, idx) => {
    const formula = validationFormulaByKey[field.key]
    if (!formula) return
    const colNumber = idx + 1
    for (let rowIdx = 2; rowIdx <= MAX_IMPORT_ROWS + 1; rowIdx++) {
      sheet.getCell(rowIdx, colNumber).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [formula],
        showErrorMessage: true,
        errorStyle: 'warning',
        errorTitle: 'Valor no listado',
        error: `Seleccione un valor válido de la lista para "${field.label}".`
      }
    }
  })

  const guide = wb.addWorksheet('Instrucciones')
  guide.columns = [
    { header: 'Campo', key: 'field', width: 28 },
    { header: 'Obligatorio', key: 'required', width: 14 },
    { header: 'Valores permitidos / Formato', key: 'format', width: 62 }
  ]
  guide.getRow(1).font = { bold: true }

  fields.forEach(field => {
    let format = 'Texto'
    if (field.type === 'date') format = 'Fecha: YYYY-MM-DD o DD/MM/YYYY (ej. 2026-03-15 o 15/03/2026)'
    else if (field.type === 'number') format = 'Número sin negativos (ej. 2500000)'
    else if (field.key === 'status') format = productStatuses.map(s => s.name).join(', ')
    else if (field.key === 'classification') format = productClassifications.map(c => c.name).join(', ')
    else if (field.key === 'periodicity') format = productPeriodicities.map(p => p.name).join(', ')
    else if (field.key === 'typeDevice') {
      format =
        options.typeDevices && options.typeDevices.length > 0
          ? options.typeDevices.map(t => t.typeDevice).slice(0, 15).join(', ')
          : 'Nombre o ID del tipo de dispositivo en GM2'
    } else if (field.forceText) {
      format = 'Texto (conserva ceros iniciales; si no tiene, escriba NO APLICA)'
    }

    guide.addRow({
      field: field.label,
      required: field.required ? 'Sí' : 'Opcional',
      format
    })
  })

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}

export async function downloadProductsImportTemplate(options: ImportTemplateOptions = {}): Promise<void> {
  const buffer = await buildProductsImportTemplateWorkbook(options)
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'plantilla_importacion_productos_gm2.xlsx'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function cellValueToString(value: unknown): string {
  if (value == null) return ''
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear()
    const m = String(value.getUTCMonth() + 1).padStart(2, '0')
    const d = String(value.getUTCDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, any>
    if (typeof obj.text === 'string') return obj.text.trim()
    if (Array.isArray(obj.richText)) return obj.richText.map((part: any) => part.text ?? '').join('').trim()
    if (obj.result != null) return cellValueToString(obj.result)
    return ''
  }
  return String(value).trim()
}

function decodeCsvBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

function detectCsvDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/)[0] ?? ''
  let inQuotes = false
  let commas = 0
  let semicolons = 0
  let tabs = 0
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i]
    if (ch === '"') {
      inQuotes = !inQuotes
    } else if (!inQuotes) {
      if (ch === ',') commas++
      else if (ch === ';') semicolons++
      else if (ch === '\t') tabs++
    }
  }
  if (semicolons > commas && semicolons >= tabs) return ';'
  if (tabs > commas && tabs > semicolons) return '\t'
  return ','
}

function parseCsvMatrix(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell.trim())
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim())
    rows.push(row)
  }

  return rows.filter(r => r.some(val => val !== ''))
}

function deduplicateHeaders(rawHeaders: string[]): { headers: string[]; indexToHeader: { idx: number; name: string }[] } {
  const headers: string[] = []
  const indexToHeader: { idx: number; name: string }[] = []
  const seenHeaderCount: Record<string, number> = {}

  rawHeaders.forEach((raw, idx) => {
    const base = String(raw ?? '').trim()
    if (!base) return
    seenHeaderCount[base] = (seenHeaderCount[base] || 0) + 1
    const uniqueName = seenHeaderCount[base] > 1 ? `${base} (${seenHeaderCount[base]})` : base
    headers.push(uniqueName)
    indexToHeader.push({ idx, name: uniqueName })
  })

  return { headers, indexToHeader }
}

export async function parseProductsCsvWorkbook(
  buffer: ArrayBuffer,
  fileName: string
): Promise<ParsedExcelWorkbook> {
  if (!buffer || buffer.byteLength === 0) {
    throw new Error('El archivo está vacío.')
  }
  if (buffer.byteLength > MAX_IMPORT_BYTES) {
    throw new Error('El archivo supera el límite máximo permitido de 10 MB.')
  }

  const text = decodeCsvBuffer(buffer).replace(/^\uFEFF/, '')
  const delimiter = detectCsvDelimiter(text)
  const matrix = parseCsvMatrix(text, delimiter)
  if (matrix.length === 0) {
    throw new Error('El archivo CSV está vacío.')
  }

  const { headers, indexToHeader } = deduplicateHeaders(matrix[0])
  if (headers.length === 0) {
    throw new Error('El archivo CSV no contiene encabezados válidos.')
  }

  const rows: ParsedExcelRow[] = []
  const samples: Record<string, string[]> = Object.fromEntries(headers.map(h => [h, []]))

  for (let i = 1; i < matrix.length; i++) {
    const rawRow = matrix[i]
    const values: Record<string, string> = {}
    let hasAnyValue = false

    for (const { idx, name } of indexToHeader) {
      const val = String(rawRow[idx] ?? '').trim()
      values[name] = val
      if (val) {
        hasAnyValue = true
        if (samples[name].length < 3) {
          samples[name].push(val)
        }
      }
    }

    if (hasAnyValue) {
      rows.push({ rowNumber: i + 1, values })
    }
  }

  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error(`El archivo CSV supera el límite de ${MAX_IMPORT_ROWS} filas por importación.`)
  }

  return {
    fileName,
    sheets: [{ name: 'CSV', headers, samples, rows }]
  }
}

export async function parseProductsImportFile(
  buffer: ArrayBuffer,
  fileName: string
): Promise<ParsedExcelWorkbook> {
  const lower = fileName.toLowerCase()
  if (lower.endsWith('.csv')) {
    return parseProductsCsvWorkbook(buffer, fileName)
  }
  if (lower.endsWith('.xlsx')) {
    return parseProductsExcelWorkbook(buffer, fileName)
  }
  throw new Error('Solo se admiten archivos Excel (.xlsx) o CSV (.csv).')
}

export async function parseProductsExcelWorkbook(
  buffer: ArrayBuffer,
  fileName: string
): Promise<ParsedExcelWorkbook> {
  if (!buffer || buffer.byteLength === 0) {
    throw new Error('El archivo está vacío.')
  }
  if (buffer.byteLength > MAX_IMPORT_BYTES) {
    throw new Error('El archivo supera el límite máximo permitido de 10 MB.')
  }

  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buffer)

  if (wb.worksheets.length === 0) {
    throw new Error('El archivo Excel no contiene hojas.')
  }
  if (wb.worksheets.length > MAX_IMPORT_SHEETS) {
    throw new Error(`El archivo excede el máximo de ${MAX_IMPORT_SHEETS} hojas permitidas.`)
  }

  const sheets: ParsedExcelSheet[] = wb.worksheets.map(ws => {
    const headerRow = ws.getRow(1)
    const headers: string[] = []
    const colIndexByHeader: { col: number; name: string }[] = []
    const seenHeaderCount: Record<string, number> = {}

    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const base = cellValueToString(cell.value)
      if (!base) return
      seenHeaderCount[base] = (seenHeaderCount[base] || 0) + 1
      const uniqueName = seenHeaderCount[base] > 1 ? `${base} (${seenHeaderCount[base]})` : base
      headers.push(uniqueName)
      colIndexByHeader.push({ col: colNumber, name: uniqueName })
    })

    const rows: ParsedExcelRow[] = []
    const samples: Record<string, string[]> = Object.fromEntries(headers.map(h => [h, []]))

    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return
      const values: Record<string, string> = {}
      let hasAnyValue = false

      for (const { col, name } of colIndexByHeader) {
        const text = cellValueToString(row.getCell(col).value)
        values[name] = text
        if (text) {
          hasAnyValue = true
          if (samples[name].length < 3) {
            samples[name].push(text)
          }
        }
      }

      if (hasAnyValue) {
        rows.push({ rowNumber, values })
      }
    })

    if (rows.length > MAX_IMPORT_ROWS) {
      throw new Error(`La hoja "${ws.name}" supera el límite de ${MAX_IMPORT_ROWS} filas por importación.`)
    }

    return { name: ws.name, headers, samples, rows }
  })

  return { fileName, sheets }
}

export function isOfficialTemplateHeaders(headers: string[]): boolean {
  const normalizedSet = new Set(headers.map(normalizeHeader))
  const signatureLabels = ['Nombre', 'Marca', 'Modelo', 'Número de serie', 'Estado', 'Clasificación', 'Periodicidad']
  return signatureLabels.every(label => normalizedSet.has(normalizeHeader(label)))
}

export function suggestColumnMappings(headers: string[]): Record<string, string> {
  const mappings: Record<string, string> = {}
  const usedHeaders = new Set<string>()
  const normalizedHeaders = headers.map(h => ({ original: h, norm: normalizeHeader(h) }))

  // Paso 1: coincidencia exacta con etiqueta oficial o sinónimo
  for (const field of IMPORT_FIELDS) {
    const candidates = [normalizeHeader(field.label), ...field.synonyms.map(normalizeHeader)]
    const exact = normalizedHeaders.find(h => !usedHeaders.has(h.original) && candidates.includes(h.norm))
    if (exact) {
      mappings[field.key] = exact.original
      usedHeaders.add(exact.original)
    }
  }

  // Paso 2: coincidencia parcial por inclusión
  for (const field of IMPORT_FIELDS) {
    if (mappings[field.key]) continue
    const candidates = [normalizeHeader(field.label), ...field.synonyms.map(normalizeHeader)].filter(c => c.length >= 4)
    const partial = normalizedHeaders.find(
      h => !usedHeaders.has(h.original) && candidates.some(c => h.norm.includes(c) || c.includes(h.norm))
    )
    if (partial) {
      mappings[field.key] = partial.original
      usedHeaders.add(partial.original)
    }
  }

  return mappings
}

export function validateColumnMappings(
  mappings: Record<string, string>,
  options: { requireCustomer: boolean }
): { valid: boolean; missingRequired: ImportFieldDefinition[]; duplicateExcelColumns: string[] } {
  const missingRequired = IMPORT_FIELDS.filter(field => {
    const isReq = field.required || (field.key === 'customer' && options.requireCustomer)
    return isReq && !mappings[field.key]
  })

  const usageCount: Record<string, number> = {}
  Object.values(mappings).forEach(excelCol => {
    if (!excelCol) return
    usageCount[excelCol] = (usageCount[excelCol] || 0) + 1
  })
  const duplicateExcelColumns = Object.entries(usageCount)
    .filter(([, count]) => count > 1)
    .map(([col]) => col)

  return {
    valid: missingRequired.length === 0 && duplicateExcelColumns.length === 0,
    missingRequired,
    duplicateExcelColumns
  }
}

export type ImportEditableRow = {
  rowNumber: number
  excluded: boolean
  status: 'PENDING' | 'VALID' | 'UPDATE' | 'UNCHANGED' | 'ERROR' | 'EXCLUDED' | 'CREATED' | 'UPDATED' | 'FAILED'
  action?: 'CREATE' | 'UPDATE' | 'SKIP'
  productId?: number | null
  matchedProductId?: number | null
  errors: Record<string, string>
  changes?: Record<string, { before: string; after: string }>
  data: Record<string, string>
}

export type BackendImportRowResult = {
  rowNumber: number
  status: 'VALID' | 'UPDATE' | 'UNCHANGED' | 'ERROR' | 'EXCLUDED' | 'CREATED' | 'UPDATED' | 'FAILED'
  action?: 'CREATE' | 'UPDATE' | 'SKIP'
  productId?: number | null
  matchedProductId?: number | null
  errors?: Record<string, string>
  changes?: Record<string, { before: string; after: string }>
}

export type BackendImportResponse = {
  idempotencyKey?: string
  dryRun: boolean
  replayed: boolean
  totalRows: number
  validCount: number
  updateCount?: number
  unchangedCount?: number
  errorCount: number
  excludedCount: number
  createdCount: number
  updatedCount?: number
  failedCount: number
  rows: BackendImportRowResult[]
}

export type ImportSessionState = {
  rows: ImportEditableRow[]
  dataVersion: number
  validatedVersion: number | null
  hasManualEdits: boolean
}

export function applyColumnMappings(
  rawRows: ParsedExcelRow[],
  mappings: Record<string, string>,
  defaultCustomerId?: string
): ImportEditableRow[] {
  return rawRows.map(raw => {
    const data: Record<string, string> = {}
    for (const field of IMPORT_FIELDS) {
      const excelCol = mappings[field.key]
      data[field.key] = excelCol ? raw.values[excelCol] ?? '' : ''
    }
    if (!data.customer && defaultCustomerId) {
      data.customer = defaultCustomerId
    }
    return {
      rowNumber: raw.rowNumber,
      excluded: false,
      status: 'PENDING',
      errors: {},
      data
    }
  })
}

export function createImportSession(rows: ImportEditableRow[]): ImportSessionState {
  return {
    rows,
    dataVersion: 1,
    validatedVersion: null,
    hasManualEdits: false
  }
}

export function updateSessionCell(
  session: ImportSessionState,
  rowNumber: number,
  fieldKey: string,
  value: string
): ImportSessionState {
  return {
    ...session,
    dataVersion: session.dataVersion + 1,
    hasManualEdits: true,
    rows: session.rows.map(row => {
      if (row.rowNumber !== rowNumber) return row
      const nextErrors = { ...row.errors }
      delete nextErrors[fieldKey]
      return {
        ...row,
        status: row.excluded ? 'EXCLUDED' : 'PENDING',
        errors: nextErrors,
        data: { ...row.data, [fieldKey]: value }
      }
    })
  }
}

export function applyBulkFieldEdit(
  session: ImportSessionState,
  selectedRowNumbers: number[],
  fieldKey: string,
  value: string
): ImportSessionState {
  if (selectedRowNumbers.length === 0) return session
  const selectedSet = new Set(selectedRowNumbers)
  return {
    ...session,
    dataVersion: session.dataVersion + 1,
    hasManualEdits: true,
    rows: session.rows.map(row => {
      if (!selectedSet.has(row.rowNumber)) return row
      const nextErrors = { ...row.errors }
      delete nextErrors[fieldKey]
      return {
        ...row,
        status: row.excluded ? 'EXCLUDED' : 'PENDING',
        errors: nextErrors,
        data: { ...row.data, [fieldKey]: value }
      }
    })
  }
}

export function toggleRowExcluded(session: ImportSessionState, rowNumber: number): ImportSessionState {
  return {
    ...session,
    dataVersion: session.dataVersion + 1,
    hasManualEdits: true,
    rows: session.rows.map(row => {
      if (row.rowNumber !== rowNumber) return row
      const nextExcluded = !row.excluded
      return {
        ...row,
        excluded: nextExcluded,
        status: nextExcluded ? 'EXCLUDED' : 'PENDING',
        errors: nextExcluded ? {} : row.errors
      }
    })
  }
}

export function applyValidationResponse(
  session: ImportSessionState,
  response: BackendImportResponse,
  requestVersion: number
): ImportSessionState {
  // CA25: ignorar respuestas de validaciones anteriores a ediciones más recientes
  if (requestVersion !== session.dataVersion) {
    return session
  }

  const byRow = new Map(response.rows.map(r => [r.rowNumber, r]))
  return {
    ...session,
    validatedVersion: requestVersion,
    rows: session.rows.map(row => {
      const serverRow = byRow.get(row.rowNumber)
      if (!serverRow) return row
      return {
        ...row,
        status: serverRow.status,
        action: serverRow.action,
        productId: serverRow.productId,
        matchedProductId: serverRow.matchedProductId,
        errors: serverRow.errors ?? {},
        changes: serverRow.changes ?? {}
      }
    })
  }
}

export function getImportSummary(session: ImportSessionState) {
  const needsValidation = session.validatedVersion !== session.dataVersion
  let readyCount = 0
  let updateCount = 0
  let unchangedCount = 0
  let errorCount = 0
  let excludedCount = 0
  let pendingCount = 0

  for (const row of session.rows) {
    if (row.excluded || row.status === 'EXCLUDED') excludedCount++
    else if (row.status === 'VALID' || row.status === 'CREATED') readyCount++
    else if (row.status === 'UPDATE' || row.status === 'UPDATED') updateCount++
    else if (row.status === 'UNCHANGED') unchangedCount++
    else if (row.status === 'ERROR' || row.status === 'FAILED') errorCount++
    else pendingCount++
  }

  return {
    totalRows: session.rows.length,
    readyCount,
    updateCount,
    unchangedCount,
    errorCount,
    excludedCount,
    pendingCount,
    needsValidation,
    canConfirm: !needsValidation && readyCount + updateCount > 0
  }
}
