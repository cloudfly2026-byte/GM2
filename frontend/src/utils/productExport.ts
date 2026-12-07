import ExcelJS from 'exceljs/dist/exceljs.min.js'
import {
  formatProductFieldValue,
  getProductField,
  type ProductFieldFormatContext
} from './productFields'

const DANGEROUS_FORMULA_PREFIX = /^[=+\-@]/

/**
 * Neutraliza texto que podría ser interpretado como fórmula por Excel (CSV/XLSX formula injection).
 */
export function sanitizeExcelText(value: string): string {
  if (!value) return ''
  if (DANGEROUS_FORMULA_PREFIX.test(value.trimStart())) {
    return `'${value}`
  }
  return value
}

export async function buildProductsExportWorkbook(
  rows: Record<string, any>[],
  visibleColumnIds: string[],
  context?: ProductFieldFormatContext
): Promise<ArrayBuffer> {
  const exportFields = visibleColumnIds
    .filter(id => id !== 'select' && id !== 'action')
    .map(id => getProductField(id))
    .filter((field): field is NonNullable<typeof field> => Boolean(field))

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'GM2 Equibiomedic'
  workbook.created = new Date()

  const sheet = workbook.addWorksheet('Productos')

  sheet.columns = exportFields.map(field => ({
    header: field.label,
    key: field.key,
    width: Math.max(field.label.length + 6, 18)
  }))

  // Estilo de encabezado limpio
  const headerRow = sheet.getRow(1)
  headerRow.font = { bold: true }

  rows.forEach(item => {
    const rowValues: Record<string, string | number> = {}

    exportFields.forEach(field => {
      const raw = item?.[field.key]

      if (field.type === 'number') {
        const numeric = raw == null || String(raw).trim() === '' ? '' : Number(raw)
        rowValues[field.key] = typeof numeric === 'number' && Number.isFinite(numeric) ? numeric : ''
        return
      }

      if (field.type === 'catalog') {
        rowValues[field.key] = sanitizeExcelText(formatProductFieldValue(field.key, raw, context))
        return
      }

      const text = raw == null ? '' : String(raw)
      rowValues[field.key] = sanitizeExcelText(text)
    })

    const addedRow = sheet.addRow(rowValues)

    // Forzar formato texto ('@') en series, placas y registros para conservar ceros iniciales
    exportFields.forEach((field, index) => {
      const cell = addedRow.getCell(index + 1)
      if (field.forceText || field.type === 'date') {
        cell.numFmt = '@'
      }
    })
  })

  const buffer = await workbook.xlsx.writeBuffer()
  return buffer as ArrayBuffer
}

export async function downloadProductsExcel(
  rows: Record<string, any>[],
  visibleColumnIds: string[],
  context?: ProductFieldFormatContext
): Promise<void> {
  const buffer = await buildProductsExportWorkbook(rows, visibleColumnIds, context)
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  })
  const url = URL.createObjectURL(blob)
  const dateTag = new Date().toISOString().slice(0, 10)
  const link = document.createElement('a')
  link.href = url
  link.download = `productos_gm2_${dateTag}.xlsx`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
