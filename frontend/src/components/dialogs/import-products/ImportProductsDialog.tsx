'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  MenuItem,
  Paper,
  Step,
  StepLabel,
  Stepper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography
} from '@mui/material'

import axiosInstance from '@/utils/axiosInterceptor'
import { userMethods } from '@/utils/userMethods'
import { productClassifications, productPeriodicities, productStatuses } from '@/utils/productFields'
import {
  IMPORT_FIELDS,
  applyBulkFieldEdit,
  applyColumnMappings,
  applyValidationResponse,
  createImportSession,
  downloadProductsImportTemplate,
  getImportSummary,
  isOfficialTemplateHeaders,
  parseProductsImportFile,
  suggestColumnMappings,
  toggleRowExcluded,
  updateSessionCell,
  validateColumnMappings,
  type BackendImportResponse,
  type ImportEditableRow,
  type ImportSessionState,
  type ParsedExcelWorkbook
} from '@/utils/productImport'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

const STEPS = ['Sube tu archivo', 'Revisa tus productos', 'Confirma la importación']

const makeIdempotencyKey = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `imp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

type ImportProductsDialogProps = {
  open: boolean
  onClose: () => void
  onImported: () => void
}

export default function ImportProductsDialog({ open, onClose, onImported }: ImportProductsDialogProps) {
  const [step, setStep] = useState(0)
  const [workbook, setWorkbook] = useState<ParsedExcelWorkbook | null>(null)
  const [selectedSheetName, setSelectedSheetName] = useState('')
  const [isOfficial, setIsOfficial] = useState(false)
  const [showColumnRelation, setShowColumnRelation] = useState(false)
  const [mappings, setMappings] = useState<Record<string, string>>({})
  const [session, setSession] = useState<ImportSessionState | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [validating, setValidating] = useState(false)
  const [committing, setCommitting] = useState(false)
  const [commitResult, setCommitResult] = useState<BackendImportResponse | null>(null)
  const [onlyErrors, setOnlyErrors] = useState(false)
  const [showAllFields, setShowAllFields] = useState(false)
  const [editingCell, setEditingCell] = useState<{ rowNumber: number; fieldKey: string } | null>(null)
  const [selectedRows, setSelectedRows] = useState<number[]>([])
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  // Corrección común (CA24)
  const [bulkField, setBulkField] = useState('')
  const [bulkValue, setBulkValue] = useState('')
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false)

  // Protección contra pérdida de correcciones manuales (CA27)
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null)

  // Catálogos del backend
  const [typeDevices, setTypeDevices] = useState<{ id: number; typeDevice: string }[]>([])
  const [customers, setCustomers] = useState<{ id: number; name: string }[]>([])
  const [idempotencyKey, setIdempotencyKey] = useState<string>(makeIdempotencyKey)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const canChooseCustomer = userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL')
  const ownCustomerId = useMemo(() => {
    const user = userMethods.getUserLogin()
    return user?.customer?.id ? String(user.customer.id) : ''
  }, [])
  const [defaultCustomerId, setDefaultCustomerId] = useState<string>(ownCustomerId)

  useEffect(() => {
    if (!open) return
    if (ownCustomerId) {
      setDefaultCustomerId(prev => prev || ownCustomerId)
    }
    let active = true
    Promise.all([
      axiosInstance.get(`${API_BASE_URL}/type-device`).catch(() => ({ data: [] })),
      axiosInstance.get(`${API_BASE_URL}/customers`).catch(() => ({ data: [] }))
    ]).then(([tdRes, custRes]) => {
      if (!active) return
      if (Array.isArray(tdRes.data)) setTypeDevices(tdRes.data)
      if (Array.isArray(custRes.data)) {
        setCustomers(custRes.data)
        setDefaultCustomerId(prev => {
          if (prev && custRes.data.some((c: any) => String(c.id) === String(prev))) return prev
          if (ownCustomerId && custRes.data.some((c: any) => String(c.id) === String(ownCustomerId))) return ownCustomerId
          return custRes.data[0]?.id ? String(custRes.data[0].id) : ''
        })
      }
    })
    return () => {
      active = false
    }
  }, [open, ownCustomerId])

  const selectedSheet = useMemo(
    () => workbook?.sheets.find(s => s.name === selectedSheetName) ?? null,
    [workbook, selectedSheetName]
  )

  const editableFields = useMemo(() => IMPORT_FIELDS.filter(f => f.key !== 'customer'), [])

  // Mapa inverso: columna de Excel -> campo GM2 asignado (para la tabla limpia de relación)
  const fieldByExcelHeader = useMemo(() => {
    const map: Record<string, string> = {}
    Object.entries(mappings).forEach(([fieldKey, excelHeader]) => {
      if (excelHeader) map[excelHeader] = fieldKey
    })
    return map
  }, [mappings])

  const handleAssignExcelHeader = (excelHeader: string, newFieldKey: string) => {
    setMappings(prev => {
      const next = { ...prev }
      // Quitar cualquier asignación previa de esta columna Excel
      Object.keys(next).forEach(k => {
        if (next[k] === excelHeader) delete next[k]
      })
      if (newFieldKey) {
        next[newFieldKey] = excelHeader
      }
      return next
    })
  }

  const mappingCheck = useMemo(() => validateColumnMappings(mappings, { requireCustomer: false }), [mappings])

  // En la tabla de revisión mostramos solo columnas relevantes (las del Excel + campos con error) salvo que activen "Ver todos los campos"
  const displayedFields = useMemo(() => {
    if (showAllFields) return editableFields
    const activeKeys = new Set<string>(['productName'])
    Object.entries(mappings).forEach(([k, v]) => {
      if (v && k !== 'customer') activeKeys.add(k)
    })
    if (session) {
      session.rows.forEach(r => {
        Object.keys(r.errors || {}).forEach(k => activeKeys.add(k))
        Object.keys(r.changes || {}).forEach(k => activeKeys.add(k))
      })
    }
    return editableFields.filter(f => activeKeys.has(f.key))
  }, [showAllFields, editableFields, mappings, session])

  const summary = useMemo(
    () =>
      session
        ? getImportSummary(session)
        : {
            totalRows: 0,
            readyCount: 0,
            updateCount: 0,
            unchangedCount: 0,
            errorCount: 0,
            excludedCount: 0,
            pendingCount: 0,
            needsValidation: true,
            canConfirm: false
          },
    [session]
  )

  const guardManualEdits = (action: () => void) => {
    if (session?.hasManualEdits && !commitResult) {
      setPendingAction(() => action)
    } else {
      action()
    }
  }

  const loadSheetIntoState = (wb: ParsedExcelWorkbook, sheetName: string) => {
    const sheet = wb.sheets.find(s => s.name === sheetName) ?? wb.sheets[0]
    if (!sheet) return
    setSelectedSheetName(sheet.name)
    const official = isOfficialTemplateHeaders(sheet.headers)
    setIsOfficial(official)
    const suggested = suggestColumnMappings(sheet.headers)
    delete suggested.customer
    setMappings(suggested)
    setShowColumnRelation(!official)
    setCommitResult(null)
    setSelectedRows([])
    setEditingCell(null)
    setPage(0)

    const mappedRows = applyColumnMappings(sheet.rows, suggested, '')
    setSession(createImportSession(mappedRows))
    setIdempotencyKey(makeIdempotencyKey())
  }

  const handleFileSelected = async (file: File | null) => {
    if (!file) return
    setFileError(null)
    const lowerName = file.name.toLowerCase()
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.csv')) {
      setFileError('Solo se admiten archivos Excel (.xlsx) o CSV (.csv).')
      return
    }
    try {
      const buffer = await file.arrayBuffer()
      const parsed = await parseProductsImportFile(buffer, file.name)
      const preferredSheet =
        parsed.sheets.find(s => s.name.toLowerCase() === 'productos')?.name || parsed.sheets[0].name
      setWorkbook(parsed)
      loadSheetIntoState(parsed, preferredSheet)
    } catch (err: any) {
      setFileError(err?.message || 'No se pudo leer el archivo seleccionado.')
    }
  }

  const runServerValidation = async (
    targetSession: ImportSessionState | null = session,
    activeMappings: Record<string, string> = mappings
  ) => {
    if (!targetSession) return
    const requestVersion = targetSession.dataVersion
    setValidating(true)
    setFileError(null)
    try {
      const mappedFields = Object.entries(activeMappings)
        .filter(([key, col]) => Boolean(col) && key !== 'customer')
        .map(([key]) => key)
      const payload = {
        defaultCustomerId: canChooseCustomer
          ? defaultCustomerId
            ? Number(defaultCustomerId)
            : null
          : ownCustomerId
            ? Number(ownCustomerId)
            : null,
        mappedFields,
        rows: targetSession.rows.map(r => {
          const { customer: _ignoredCustomer, ...rowWithoutCustomer } = r.data
          return {
            rowNumber: r.rowNumber,
            excluded: r.excluded,
            ...rowWithoutCustomer
          }
        })
      }
      const res = await axiosInstance.post<BackendImportResponse>(`${API_BASE_URL}/products/import/validate`, payload)
      setSession(current => (current ? applyValidationResponse(current, res.data, requestVersion) : current))
      setIdempotencyKey(makeIdempotencyKey())
    } catch (err: any) {
      setFileError(err?.response?.data?.message || 'Error al validar los productos en el servidor.')
    } finally {
      setValidating(false)
    }
  }

  const handleApplyMappings = () => {
    if (!selectedSheet) return
    const apply = () => {
      const sanitizedMappings = { ...mappings }
      delete sanitizedMappings.customer
      const mapped = applyColumnMappings(selectedSheet.rows, sanitizedMappings, '')
      const nextSession = createImportSession(mapped)
      setSession(nextSession)
      setSelectedRows([])
      setEditingCell(null)
      setShowColumnRelation(false)
      setPage(0)
      runServerValidation(nextSession, sanitizedMappings)
    }
    guardManualEdits(apply)
  }

  const handleGoToStep2 = () => {
    if (!selectedSheet || !session) return
    setStep(1)
    if (isOfficial && session.validatedVersion === null) {
      runServerValidation(session)
    }
  }

  const handleCommitImport = async () => {
    if (!session || !summary.canConfirm || committing) return
    setCommitting(true)
    setFileError(null)
    try {
      const mappedFields = Object.entries(mappings)
        .filter(([key, col]) => Boolean(col) && key !== 'customer')
        .map(([key]) => key)
      const payload = {
        idempotencyKey,
        defaultCustomerId: canChooseCustomer
          ? defaultCustomerId
            ? Number(defaultCustomerId)
            : null
          : ownCustomerId
            ? Number(ownCustomerId)
            : null,
        mappedFields,
        rows: session.rows.map(r => {
          const { customer: _ignoredCustomer, ...rowWithoutCustomer } = r.data
          return {
            rowNumber: r.rowNumber,
            excluded: r.excluded,
            ...rowWithoutCustomer
          }
        })
      }
      const res = await axiosInstance.post<BackendImportResponse>(`${API_BASE_URL}/products/import/commit`, payload)
      setCommitResult(res.data)
      setSession(current => (current ? applyValidationResponse(current, res.data, current.dataVersion) : current))
    } catch (err: any) {
      setFileError(err?.response?.data?.message || 'No se pudo completar la importación en el servidor.')
    } finally {
      setCommitting(false)
    }
  }

  const handleResetAndClose = (refreshProducts = false) => {
    setStep(0)
    setWorkbook(null)
    setSelectedSheetName('')
    setSession(null)
    setCommitResult(null)
    setFileError(null)
    setSelectedRows([])
    setEditingCell(null)
    setOnlyErrors(false)
    setShowAllFields(false)
    setBulkField('')
    setBulkValue('')
    setDefaultCustomerId(ownCustomerId)
    if (refreshProducts) onImported()
    onClose()
  }

  const visibleRows = useMemo(() => {
    if (!session) return []
    if (!onlyErrors) return session.rows
    return session.rows.filter(r => !r.excluded && (r.status === 'ERROR' || Object.keys(r.errors).length > 0))
  }, [session, onlyErrors])

  const paginatedRows = useMemo(
    () => visibleRows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [visibleRows, page, rowsPerPage]
  )

  const renderCatalogOptions = (fieldKey: string) => {
    if (fieldKey === 'status') return productStatuses.map(s => ({ value: s.name, label: s.name }))
    if (fieldKey === 'classification') return productClassifications.map(c => ({ value: c.name, label: c.name }))
    if (fieldKey === 'periodicity') return productPeriodicities.map(p => ({ value: p.name, label: p.name }))
    if (fieldKey === 'typeDevice') return typeDevices.map(t => ({ value: t.typeDevice, label: t.typeDevice }))
    if (fieldKey === 'customer') return customers.map(c => ({ value: String(c.id), label: c.name }))
    return null
  }

  const formatCellDisplay = (fieldKey: string, val: string) => {
    if (!val) return '—'
    if (fieldKey === 'customer') {
      return customers.find(c => String(c.id) === String(val))?.name ?? val
    }
    return val
  }

  const renderCell = (row: ImportEditableRow, fieldKey: string) => {
    const field = editableFields.find(f => f.key === fieldKey)
    if (!field) return null
    const errorMsg = row.errors[fieldKey]
    const change = row.changes?.[fieldKey]
    const val = row.data[fieldKey] ?? ''
    const isEditing = editingCell?.rowNumber === row.rowNumber && editingCell?.fieldKey === fieldKey
    const options = renderCatalogOptions(fieldKey)

    if (isEditing && !row.excluded) {
      if (options) {
        return (
          <TextField
            select
            autoFocus
            size='small'
            fullWidth
            value={val}
            error={Boolean(errorMsg)}
            helperText={errorMsg}
            onBlur={() => setEditingCell(null)}
            onChange={e => {
              setSession(curr => (curr ? updateSessionCell(curr, row.rowNumber, fieldKey, e.target.value) : curr))
              setEditingCell(null)
            }}
            sx={{ minWidth: 165 }}
          >
            <MenuItem value=''>Seleccionar...</MenuItem>
            {val && !options.some(o => o.value === val) && <MenuItem value={val}>{val}</MenuItem>}
            {options.map(opt => (
              <MenuItem key={opt.value} value={opt.value}>
                {opt.label}
              </MenuItem>
            ))}
          </TextField>
        )
      }

      return (
        <TextField
          autoFocus
          size='small'
          fullWidth
          type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
          InputLabelProps={field.type === 'date' ? { shrink: true } : undefined}
          value={val}
          error={Boolean(errorMsg)}
          helperText={errorMsg}
          onBlur={() => setEditingCell(null)}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === 'Escape') setEditingCell(null)
          }}
          onChange={e =>
            setSession(curr => (curr ? updateSessionCell(curr, row.rowNumber, fieldKey, e.target.value) : curr))
          }
          sx={{ minWidth: field.type === 'date' ? 155 : 145 }}
        />
      )
    }

    return (
      <Box
        onClick={() => !row.excluded && setEditingCell({ rowNumber: row.rowNumber, fieldKey })}
        sx={{
          cursor: row.excluded ? 'default' : 'pointer',
          px: 1,
          py: 0.5,
          borderRadius: 1,
          minWidth: 110,
          border: '1px solid',
          borderColor: errorMsg ? 'error.main' : change ? 'info.main' : 'transparent',
          bgcolor: errorMsg ? 'rgba(234, 84, 85, 0.08)' : change ? 'rgba(0, 207, 232, 0.08)' : 'transparent',
          '&:hover': row.excluded ? undefined : { bgcolor: 'action.hover' }
        }}
      >
        <Typography variant='body2' noWrap sx={{ maxWidth: 220 }}>
          {formatCellDisplay(fieldKey, val)}
        </Typography>
        {change && !errorMsg && (
          <Typography variant='caption' color='info.main' sx={{ display: 'block', lineHeight: 1.2 }}>
            Antes: {change.before || 'vacío'}
          </Typography>
        )}
        {errorMsg && (
          <Typography variant='caption' color='error.main' sx={{ display: 'block', lineHeight: 1.2 }}>
            {errorMsg}
          </Typography>
        )}
      </Box>
    )
  }

  const getConfirmButtonLabel = () => {
    if (committing) return 'Procesando...'
    if (summary.readyCount > 0 && summary.updateCount > 0) {
      return `Importar ${summary.readyCount} nuevos y actualizar ${summary.updateCount}`
    }
    if (summary.updateCount > 0) {
      return `Actualizar ${summary.updateCount} productos`
    }
    return `Importar ${summary.readyCount} productos`
  }

  const getRowStatusChip = (row: ImportEditableRow) => {
    if (row.excluded) return <Chip size='small' label='Excluido' color='default' variant='tonal' />
    if (row.status === 'VALID' || row.status === 'CREATED')
      return <Chip size='small' label='Nuevo' color='success' variant='tonal' />
    if (row.status === 'UPDATE' || row.status === 'UPDATED') {
      const n = Object.keys(row.changes || {}).length
      return (
        <Tooltip
          title={Object.entries(row.changes || {})
            .map(([k, c]) => `${IMPORT_FIELDS.find(f => f.key === k)?.label ?? k}: "${c.before || 'vacío'}" → "${c.after}"`)
            .join(' | ')}
        >
          <Chip size='small' label={`Actualizar (${n})`} color='info' variant='tonal' />
        </Tooltip>
      )
    }
    if (row.status === 'UNCHANGED') return <Chip size='small' label='Sin cambios' color='default' variant='outlined' />
    if (row.status === 'ERROR' || row.status === 'FAILED')
      return <Chip size='small' label='Con errores' color='error' variant='tonal' />
    return <Chip size='small' label='Sin validar' color='warning' variant='tonal' />
  }

  return (
    <>
      <Dialog open={open} onClose={() => handleResetAndClose(Boolean(commitResult))} fullWidth maxWidth='xl'>
        <DialogTitle sx={{ pb: 2 }}>
          <Typography variant='h5' component='span' fontWeight={600}>
            Importar productos desde Excel
          </Typography>
        </DialogTitle>

        <DialogContent dividers>
          <Stepper activeStep={step} sx={{ mb: 4 }}>
            {STEPS.map(label => (
              <Step key={label}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>

          {fileError && (
            <Alert severity='error' sx={{ mb: 3 }} onClose={() => setFileError(null)}>
              {fileError}
            </Alert>
          )}

          {/* PASO 1: Sube tu archivo */}
          {step === 0 && (
            <Box sx={{ display: 'grid', gap: 3 }}>
              <Box
                sx={{
                  border: '2px dashed',
                  borderColor: 'divider',
                  borderRadius: 2,
                  p: 5,
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'border-color 0.2s',
                  '&:hover': { borderColor: 'primary.main' }
                }}
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault()
                  const dropped = e.dataTransfer.files?.[0] || null
                  guardManualEdits(() => handleFileSelected(dropped))
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type='file'
                  accept='.xlsx,.csv'
                  hidden
                  onChange={e => {
                    const picked = e.target.files?.[0] || null
                    e.target.value = ''
                    guardManualEdits(() => handleFileSelected(picked))
                  }}
                />
                <i className='tabler-file-spreadsheet text-5xl mb-2' />
                <Typography variant='h6'>Arrastra tu archivo Excel (.xlsx) o CSV (.csv) aquí o haz clic para seleccionarlo</Typography>
                <Typography variant='body2' color='text.secondary' sx={{ mt: 1 }}>
                  Soporta plantilla oficial, Excel propio o CSV · Detecta productos nuevos y actualizaciones · Máx. 10 MB / 1.000 filas
                </Typography>
              </Box>

              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                <Button
                  variant='outlined'
                  startIcon={<i className='tabler-download' />}
                  onClick={() =>
                    downloadProductsImportTemplate({
                      typeDevices
                    })
                  }
                >
                  Descargar plantilla
                </Button>

                {canChooseCustomer && (
                  <TextField
                    select
                    required
                    size='small'
                    label='Cliente destino para este archivo'
                    value={defaultCustomerId}
                    error={!defaultCustomerId}
                    helperText={!defaultCustomerId ? 'Selecciona un cliente destino' : undefined}
                    onChange={e => {
                      setDefaultCustomerId(e.target.value)
                      setSession(curr => (curr ? { ...curr, validatedVersion: null } : curr))
                    }}
                    sx={{ minWidth: 280 }}
                  >
                    {customers.map(c => (
                      <MenuItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              </Box>

              {workbook && selectedSheet && (
                <Paper variant='outlined' sx={{ p: 2.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                  <Box>
                    <Typography variant='subtitle1' fontWeight={600}>
                      {workbook.fileName}
                    </Typography>
                    <Typography variant='body2' color='text.secondary'>
                      Hoja: <strong>{selectedSheet.name}</strong> · {selectedSheet.headers.length} columnas ·{' '}
                      {selectedSheet.rows.length} productos detectados
                    </Typography>
                  </Box>

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Chip
                      label={isOfficial ? 'Plantilla oficial' : 'Excel personalizado'}
                      color={isOfficial ? 'success' : 'info'}
                      variant='tonal'
                    />
                    {workbook.sheets.length > 1 && (
                      <TextField
                        select
                        size='small'
                        label='Hoja'
                        value={selectedSheetName}
                        onChange={e => {
                          const nextName = e.target.value
                          guardManualEdits(() => loadSheetIntoState(workbook, nextName))
                        }}
                        sx={{ minWidth: 200 }}
                      >
                        {workbook.sheets.map(s => (
                          <MenuItem key={s.name} value={s.name}>
                            {s.name} ({s.rows.length})
                          </MenuItem>
                        ))}
                      </TextField>
                    )}
                  </Box>
                </Paper>
              )}
            </Box>
          )}

          {/* PASO 2: Revisa tus productos */}
          {step === 1 && session && selectedSheet && (
            <Box sx={{ display: 'grid', gap: 3 }}>
              {/* Sección compacta y limpia: Relaciona las columnas de tu archivo */}
              {showColumnRelation ? (
                <Paper variant='outlined' sx={{ p: 3 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 2 }}>
                    <Box>
                      <Typography variant='h6'>Relaciona las columnas de tu archivo</Typography>
                      <Typography variant='body2' color='text.secondary'>
                        Encontramos {selectedSheet.headers.length} columnas en tu Excel. Confirma a qué campo de GM2 corresponde cada una.
                      </Typography>
                    </Box>

                    {canChooseCustomer && (
                      <TextField
                        select
                        size='small'
                        label='Cliente destino'
                        value={defaultCustomerId}
                        onChange={e => setDefaultCustomerId(e.target.value)}
                        sx={{ minWidth: 250 }}
                      >
                        <MenuItem value=''>Definir por fila / columna</MenuItem>
                        {customers.map(c => (
                          <MenuItem key={c.id} value={String(c.id)}>
                            {c.name}
                          </MenuItem>
                        ))}
                      </TextField>
                    )}
                  </Box>

                  {!mappingCheck.valid && (
                    <Alert severity='warning' sx={{ mb: 2 }}>
                      {mappingCheck.missingRequired.length > 0 && (
                        <div>
                          Asigna los campos obligatorios:{' '}
                          <strong>{mappingCheck.missingRequired.map(f => f.label).join(', ')}</strong>
                        </div>
                      )}
                      {mappingCheck.duplicateExcelColumns.length > 0 && (
                        <div>
                          Columnas asignadas más de una vez:{' '}
                          <strong>{mappingCheck.duplicateExcelColumns.join(', ')}</strong>
                        </div>
                      )}
                    </Alert>
                  )}

                  <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                    <Table size='small'>
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 600 }}>Columna en tu Excel</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Ejemplos detectados</TableCell>
                          <TableCell sx={{ fontWeight: 600, width: 280 }}>Campo en GM2</TableCell>
                          <TableCell sx={{ fontWeight: 600, width: 130 }}>Estado</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {selectedSheet.headers.map(excelHeader => {
                          const assignedField = fieldByExcelHeader[excelHeader] || ''
                          const sampleText = (selectedSheet.samples[excelHeader] || []).join(' · ')
                          return (
                            <TableRow key={excelHeader} hover>
                              <TableCell>
                                <Typography variant='body2' fontWeight={600}>
                                  {excelHeader}
                                </Typography>
                              </TableCell>
                              <TableCell>
                                <Typography variant='body2' color='text.secondary' noWrap sx={{ maxWidth: 360 }}>
                                  {sampleText || 'Sin datos de ejemplo'}
                                </Typography>
                              </TableCell>
                              <TableCell>
                                <TextField
                                  select
                                  size='small'
                                  fullWidth
                                  value={assignedField}
                                  onChange={e => handleAssignExcelHeader(excelHeader, e.target.value)}
                                >
                                  <MenuItem value=''>— Ignorar esta columna —</MenuItem>
                                  {editableFields.map(f => (
                                    <MenuItem key={f.key} value={f.key}>
                                      {f.label}
                                      {f.required ? ' *' : ''}
                                    </MenuItem>
                                  ))}
                                </TextField>
                              </TableCell>
                              <TableCell>
                                <Chip
                                  size='small'
                                  label={assignedField ? 'Relacionada' : 'Ignorada'}
                                  color={assignedField ? 'success' : 'default'}
                                  variant='tonal'
                                />
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>

                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 3 }}>
                    <Button variant='contained' disabled={!mappingCheck.valid} onClick={handleApplyMappings}>
                      Aplicar columnas y validar
                    </Button>
                  </Box>
                </Paper>
              ) : (
                <>
                  {/* Barra de contadores y controles */}
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Chip label={`Nuevos: ${summary.readyCount}`} color='success' variant='tonal' />
                      <Chip label={`Actualizar: ${summary.updateCount}`} color='info' variant='tonal' />
                      <Chip label={`Sin cambios: ${summary.unchangedCount}`} color='default' variant='outlined' />
                      <Chip label={`Con errores: ${summary.errorCount}`} color='error' variant='tonal' />
                      {summary.excludedCount > 0 && (
                        <Chip label={`Excluidos: ${summary.excludedCount}`} color='default' variant='tonal' />
                      )}
                      {summary.needsValidation && (
                        <Chip label='Pendiente por validar' color='warning' variant='tonal' />
                      )}
                    </Box>

                    <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
                      <FormControlLabel
                        control={
                          <Switch
                            size='small'
                            checked={onlyErrors}
                            onChange={(_, checked) => {
                              setOnlyErrors(checked)
                              setPage(0)
                            }}
                          />
                        }
                        label='Solo errores'
                      />
                      <FormControlLabel
                        control={
                          <Switch
                            size='small'
                            checked={showAllFields}
                            onChange={(_, checked) => setShowAllFields(checked)}
                          />
                        }
                        label='Todos los campos'
                      />
                      <Button size='small' variant='outlined' onClick={() => setShowColumnRelation(true)}>
                        Relacionar columnas
                      </Button>
                      <Button
                        size='small'
                        variant='text'
                        onClick={() =>
                          setSelectedRows(prev =>
                            prev.length === visibleRows.length ? [] : visibleRows.map(r => r.rowNumber)
                          )
                        }
                      >
                        {selectedRows.length === visibleRows.length && visibleRows.length > 0
                          ? 'Quitar selección'
                          : `Seleccionar todas (${visibleRows.length})`}
                      </Button>
                      <Button
                        variant='contained'
                        disabled={validating}
                        onClick={() => runServerValidation()}
                        startIcon={validating ? <CircularProgress size={16} /> : <i className='tabler-check' />}
                      >
                        {validating ? 'Validando...' : 'Validar cambios'}
                      </Button>
                    </Box>
                  </Box>

                  {/* Error de cliente destino (p.ej. sin contrato activo) */}
                  {(() => {
                    const customerErr = session.rows.find(r => !r.excluded && r.errors?.customer)?.errors?.customer
                    return customerErr ? <Alert severity='error'>{customerErr}</Alert> : null
                  })()}

                  {/* Barra de corrección común (CA24) */}
                  {selectedRows.length > 0 && (
                    <Paper
                      variant='outlined'
                      sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}
                    >
                      <Typography variant='body2' fontWeight={600}>
                        {selectedRows.length} fila(s) seleccionada(s) — Aplicar valor común:
                      </Typography>
                      <TextField
                        select
                        size='small'
                        label='Campo'
                        value={bulkField}
                        onChange={e => {
                          setBulkField(e.target.value)
                          setBulkValue('')
                        }}
                        sx={{ minWidth: 190 }}
                      >
                        {editableFields.map(f => (
                          <MenuItem key={f.key} value={f.key}>
                            {f.label}
                          </MenuItem>
                        ))}
                      </TextField>

                      {bulkField &&
                        (renderCatalogOptions(bulkField) ? (
                          <TextField
                            select
                            size='small'
                            label='Nuevo valor'
                            value={bulkValue}
                            onChange={e => setBulkValue(e.target.value)}
                            sx={{ minWidth: 210 }}
                          >
                            {renderCatalogOptions(bulkField)!.map(opt => (
                              <MenuItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </MenuItem>
                            ))}
                          </TextField>
                        ) : (
                          <TextField
                            size='small'
                            label='Nuevo valor'
                            type={
                              editableFields.find(f => f.key === bulkField)?.type === 'number'
                                ? 'number'
                                : editableFields.find(f => f.key === bulkField)?.type === 'date'
                                  ? 'date'
                                  : 'text'
                            }
                            InputLabelProps={
                              editableFields.find(f => f.key === bulkField)?.type === 'date'
                                ? { shrink: true }
                                : undefined
                            }
                            value={bulkValue}
                            onChange={e => setBulkValue(e.target.value)}
                            sx={{ minWidth: 210 }}
                          />
                        ))}

                      <Button
                        variant='contained'
                        size='small'
                        disabled={!bulkField || !bulkValue}
                        onClick={() => setConfirmBulkOpen(true)}
                      >
                        Aplicar a selección
                      </Button>
                    </Paper>
                  )}

                  <Typography variant='caption' color='text.secondary'>
                    Haz clic en cualquier celda para editarla directamente. Las celdas en azul muestran cambios detectados respecto a GM2; las rojas requieren corrección.
                  </Typography>

                  <TableContainer sx={{ maxHeight: 430, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                    <Table stickyHeader size='small'>
                      <TableHead>
                        <TableRow>
                          <TableCell padding='checkbox'>
                            <Checkbox
                              size='small'
                              checked={
                                paginatedRows.length > 0 &&
                                paginatedRows.every(r => selectedRows.includes(r.rowNumber))
                              }
                              onChange={(_, checked) => {
                                const pageNums = paginatedRows.map(r => r.rowNumber)
                                setSelectedRows(prev =>
                                  checked
                                    ? Array.from(new Set([...prev, ...pageNums]))
                                    : prev.filter(n => !pageNums.includes(n))
                                )
                              }}
                            />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Fila</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Estado</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Acción</TableCell>
                          {displayedFields.map(f => (
                            <TableCell key={f.key} sx={{ fontWeight: 600 }}>
                              {f.label}
                            </TableCell>
                          ))}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {paginatedRows.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={displayedFields.length + 4} align='center'>
                              No hay filas para mostrar con el filtro actual.
                            </TableCell>
                          </TableRow>
                        ) : (
                          paginatedRows.map(row => (
                            <TableRow key={row.rowNumber} sx={{ opacity: row.excluded ? 0.5 : 1 }} hover>
                              <TableCell padding='checkbox'>
                                <Checkbox
                                  size='small'
                                  checked={selectedRows.includes(row.rowNumber)}
                                  onChange={(_, checked) =>
                                    setSelectedRows(prev =>
                                      checked
                                        ? [...prev, row.rowNumber]
                                        : prev.filter(n => n !== row.rowNumber)
                                    )
                                  }
                                />
                              </TableCell>
                              <TableCell>#{row.rowNumber}</TableCell>
                              <TableCell>{getRowStatusChip(row)}</TableCell>
                              <TableCell>
                                <Button
                                  size='small'
                                  color={row.excluded ? 'primary' : 'secondary'}
                                  onClick={() =>
                                    setSession(curr => (curr ? toggleRowExcluded(curr, row.rowNumber) : curr))
                                  }
                                >
                                  {row.excluded ? 'Reincorporar' : 'Excluir'}
                                </Button>
                              </TableCell>
                              {displayedFields.map(field => (
                                <TableCell key={field.key}>{renderCell(row, field.key)}</TableCell>
                              ))}
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>

                  <TablePagination
                    component='div'
                    count={visibleRows.length}
                    page={page}
                    onPageChange={(_, p) => setPage(p)}
                    rowsPerPage={rowsPerPage}
                    onRowsPerPageChange={e => {
                      setRowsPerPage(Number(e.target.value))
                      setPage(0)
                    }}
                    rowsPerPageOptions={[10, 25, 50]}
                  />
                </>
              )}
            </Box>
          )}

          {/* PASO 3: Confirma la importación */}
          {step === 2 && session && (
            <Box sx={{ display: 'grid', gap: 3 }}>
              {!commitResult ? (
                <>
                  <Alert severity={summary.errorCount > 0 ? 'warning' : 'success'}>
                    <Typography variant='subtitle1' fontWeight={600}>
                      {summary.readyCount} productos nuevos · {summary.updateCount} para actualizar ·{' '}
                      {summary.unchangedCount} sin cambios · {summary.errorCount} con errores
                    </Typography>
                    <Typography variant='body2'>
                      Filas excluidas manualmente: {summary.excludedCount}
                    </Typography>
                    {summary.errorCount > 0 && (
                      <Typography variant='body2' sx={{ mt: 1 }}>
                        Las filas con errores no se procesarán. Puedes volver al paso anterior para corregirlas.
                      </Typography>
                    )}
                    {summary.unchangedCount > 0 && (
                      <Typography variant='body2' sx={{ mt: 0.5 }}>
                        Las filas «Sin cambios» coinciden con productos ya existentes y se omitirán sin duplicar.
                      </Typography>
                    )}
                    {summary.needsValidation && (
                      <Typography variant='body2' color='error' sx={{ mt: 1 }}>
                        Hay cambios sin validar. Vuelve al paso 2 y pulsa «Validar cambios» antes de confirmar.
                      </Typography>
                    )}
                  </Alert>

                  {summary.updateCount > 0 && (
                    <Paper variant='outlined' sx={{ p: 2, maxHeight: 220, overflowY: 'auto' }}>
                      <Typography variant='subtitle2' sx={{ mb: 1 }}>
                        Resumen de actualizaciones detectadas ({summary.updateCount})
                      </Typography>
                      <Divider sx={{ mb: 1 }} />
                      {session.rows
                        .filter(r => !r.excluded && r.status === 'UPDATE')
                        .map(r => (
                          <Typography key={r.rowNumber} variant='body2' sx={{ mb: 0.5 }}>
                            <strong>Fila #{r.rowNumber} ({r.data.productName}):</strong>{' '}
                            {Object.entries(r.changes || {})
                              .map(
                                ([k, c]) =>
                                  `${IMPORT_FIELDS.find(f => f.key === k)?.label ?? k}: "${c.before || 'vacío'}" → "${c.after}"`
                              )
                              .join(' · ')}
                          </Typography>
                        ))}
                    </Paper>
                  )}

                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
                    <Button variant='outlined' onClick={() => setStep(1)}>
                      Volver a revisar
                    </Button>
                    <Button
                      variant='contained'
                      disabled={!summary.canConfirm || committing}
                      onClick={handleCommitImport}
                      startIcon={committing ? <CircularProgress size={16} /> : <i className='tabler-upload' />}
                    >
                      {getConfirmButtonLabel()}
                    </Button>
                  </Box>
                </>
              ) : (
                <Box sx={{ display: 'grid', gap: 2 }}>
                  <Alert severity={commitResult.failedCount > 0 || commitResult.errorCount > 0 ? 'warning' : 'success'}>
                    <Typography variant='subtitle1' fontWeight={600}>
                      Resultado de la importación
                    </Typography>
                    <Typography variant='body2'>
                      Creados: <strong>{commitResult.createdCount}</strong> · Actualizados:{' '}
                      <strong>{commitResult.updatedCount ?? 0}</strong> · Sin cambios:{' '}
                      <strong>{commitResult.unchangedCount ?? 0}</strong> · Excluidos:{' '}
                      <strong>{commitResult.excludedCount}</strong> · Rechazados/Fallidos:{' '}
                      <strong>{commitResult.errorCount + commitResult.failedCount}</strong>
                    </Typography>
                  </Alert>

                  {commitResult.rows.some(r => r.status === 'ERROR' || r.status === 'FAILED') && (
                    <Paper variant='outlined' sx={{ p: 2, maxHeight: 260, overflowY: 'auto' }}>
                      <Typography variant='subtitle2' sx={{ mb: 1 }}>
                        Detalle de filas rechazadas
                      </Typography>
                      <Divider sx={{ mb: 1 }} />
                      {commitResult.rows
                        .filter(r => r.status === 'ERROR' || r.status === 'FAILED')
                        .map(r => (
                          <Typography key={r.rowNumber} variant='body2' sx={{ mb: 0.5 }}>
                            <strong>Fila #{r.rowNumber}:</strong>{' '}
                            {Object.values(r.errors ?? {}).join(' · ') || 'Error al procesar la fila'}
                          </Typography>
                        ))}
                    </Paper>
                  )}

                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Button variant='contained' onClick={() => handleResetAndClose(true)}>
                      Ver productos
                    </Button>
                  </Box>
                </Box>
              )}
            </Box>
          )}
        </DialogContent>

        <DialogActions>
          {!commitResult && (
            <>
              <Button color='secondary' onClick={() => handleResetAndClose(false)}>
                Cancelar
              </Button>
              {step > 0 && (
                <Button variant='outlined' onClick={() => setStep(s => s - 1)}>
                  Atrás
                </Button>
              )}
              {step === 0 && (
                <Button
                  variant='contained'
                  disabled={!selectedSheet || !(canChooseCustomer ? defaultCustomerId : ownCustomerId)}
                  onClick={handleGoToStep2}
                >
                  Continuar
                </Button>
              )}
              {step === 1 && !showColumnRelation && (
                <Button variant='contained' disabled={summary.needsValidation} onClick={() => setStep(2)}>
                  Continuar
                </Button>
              )}
            </>
          )}
        </DialogActions>
      </Dialog>

      {/* Diálogo confirmación corrección común (CA24) */}
      <Dialog open={confirmBulkOpen} onClose={() => setConfirmBulkOpen(false)}>
        <DialogTitle>Confirmar corrección común</DialogTitle>
        <DialogContent>
          <Typography variant='body2'>
            Se aplicará el valor <strong>{formatCellDisplay(bulkField, bulkValue)}</strong> en el campo{' '}
            <strong>{editableFields.find(f => f.key === bulkField)?.label}</strong> únicamente a{' '}
            <strong>{selectedRows.length} fila(s) seleccionada(s)</strong>.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button color='secondary' onClick={() => setConfirmBulkOpen(false)}>
            Cancelar
          </Button>
          <Button
            variant='contained'
            onClick={() => {
              setSession(curr => (curr ? applyBulkFieldEdit(curr, selectedRows, bulkField, bulkValue) : curr))
              setConfirmBulkOpen(false)
            }}
          >
            Aplicar cambio
          </Button>
        </DialogActions>
      </Dialog>

      {/* Diálogo advertencia por pérdida de correcciones manuales (CA27) */}
      <Dialog open={Boolean(pendingAction)} onClose={() => setPendingAction(null)}>
        <DialogTitle>¿Reemplazar las correcciones manuales?</DialogTitle>
        <DialogContent>
          <Typography variant='body2'>
            Ya realizaste ediciones en las filas actuales. Si cambias el archivo, la hoja o las columnas relacionadas, esas correcciones se descartarán.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button color='secondary' onClick={() => setPendingAction(null)}>
            Conservar cambios
          </Button>
          <Button
            color='warning'
            variant='contained'
            onClick={() => {
              const fn = pendingAction
              setPendingAction(null)
              fn?.()
            }}
          >
            Descartar y continuar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
