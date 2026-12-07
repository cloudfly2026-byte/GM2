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
  Grid,
  MenuItem,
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
  parseProductsExcelWorkbook,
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
  const [defaultCustomerId, setDefaultCustomerId] = useState<string>('')
  const [idempotencyKey, setIdempotencyKey] = useState<string>(makeIdempotencyKey)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const canChooseCustomer = userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL')
  const ownCustomerId = useMemo(() => {
    const user = userMethods.getUserLogin()
    return user?.customer?.id ? String(user.customer.id) : ''
  }, [])

  useEffect(() => {
    if (!open) return
    let active = true
    Promise.all([
      axiosInstance.get(`${API_BASE_URL}/type-device`).catch(() => ({ data: [] })),
      axiosInstance.get(`${API_BASE_URL}/customers`).catch(() => ({ data: [] }))
    ]).then(([tdRes, custRes]) => {
      if (!active) return
      if (Array.isArray(tdRes.data)) setTypeDevices(tdRes.data)
      if (Array.isArray(custRes.data)) setCustomers(custRes.data)
    })
    return () => {
      active = false
    }
  }, [open])

  const selectedSheet = useMemo(
    () => workbook?.sheets.find(s => s.name === selectedSheetName) ?? null,
    [workbook, selectedSheetName]
  )

  const editableFields = useMemo(
    () => IMPORT_FIELDS.filter(f => (canChooseCustomer ? true : f.key !== 'customer')),
    [canChooseCustomer]
  )

  const mappingCheck = useMemo(
    () => validateColumnMappings(mappings, { requireCustomer: false }),
    [mappings]
  )

  const summary = useMemo(
    () =>
      session
        ? getImportSummary(session)
        : {
            totalRows: 0,
            readyCount: 0,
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
    setMappings(suggested)
    setShowColumnRelation(!official)
    setCommitResult(null)
    setSelectedRows([])
    setPage(0)

    const effectiveCustomer = canChooseCustomer ? defaultCustomerId : ownCustomerId
    const mappedRows = applyColumnMappings(sheet.rows, suggested, effectiveCustomer)
    setSession(createImportSession(mappedRows))
    setIdempotencyKey(makeIdempotencyKey())
  }

  const handleFileSelected = async (file: File | null) => {
    if (!file) return
    setFileError(null)
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setFileError('Solo se admiten archivos Excel en formato .xlsx.')
      return
    }
    try {
      const buffer = await file.arrayBuffer()
      const parsed = await parseProductsExcelWorkbook(buffer, file.name)
      const preferredSheet =
        parsed.sheets.find(s => s.name.toLowerCase() === 'productos')?.name || parsed.sheets[0].name
      setWorkbook(parsed)
      loadSheetIntoState(parsed, preferredSheet)
    } catch (err: any) {
      setFileError(err?.message || 'No se pudo leer el archivo Excel.')
    }
  }

  const runServerValidation = async (targetSession: ImportSessionState | null = session) => {
    if (!targetSession) return
    const requestVersion = targetSession.dataVersion
    setValidating(true)
    setFileError(null)
    try {
      const payload = {
        defaultCustomerId: canChooseCustomer
          ? defaultCustomerId
            ? Number(defaultCustomerId)
            : null
          : ownCustomerId
            ? Number(ownCustomerId)
            : null,
        rows: targetSession.rows.map(r => ({
          rowNumber: r.rowNumber,
          excluded: r.excluded,
          ...r.data
        }))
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
      const effectiveCustomer = canChooseCustomer ? defaultCustomerId : ownCustomerId
      const mapped = applyColumnMappings(selectedSheet.rows, mappings, effectiveCustomer)
      const nextSession = createImportSession(mapped)
      setSession(nextSession)
      setSelectedRows([])
      setShowColumnRelation(false)
      setPage(0)
      runServerValidation(nextSession)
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
      const payload = {
        idempotencyKey,
        defaultCustomerId: canChooseCustomer
          ? defaultCustomerId
            ? Number(defaultCustomerId)
            : null
          : ownCustomerId
            ? Number(ownCustomerId)
            : null,
        rows: session.rows.map(r => ({
          rowNumber: r.rowNumber,
          excluded: r.excluded,
          ...r.data
        }))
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
    setOnlyErrors(false)
    setBulkField('')
    setBulkValue('')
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

  const renderCellEditor = (row: ImportEditableRow, fieldKey: string) => {
    const field = editableFields.find(f => f.key === fieldKey)
    if (!field) return null
    const errorMsg = row.errors[fieldKey]
    const options = renderCatalogOptions(fieldKey)
    const val = row.data[fieldKey] ?? ''

    if (options) {
      return (
        <TextField
          select
          size='small'
          fullWidth
          disabled={row.excluded}
          value={val}
          error={Boolean(errorMsg)}
          helperText={errorMsg}
          onChange={e => setSession(curr => (curr ? updateSessionCell(curr, row.rowNumber, fieldKey, e.target.value) : curr))}
          sx={{ minWidth: 165 }}
        >
          <MenuItem value=''>Seleccionar...</MenuItem>
          {val && !options.some(o => o.value === val) && (
            <MenuItem value={val}>{val}</MenuItem>
          )}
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
        size='small'
        fullWidth
        disabled={row.excluded}
        type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
        InputLabelProps={field.type === 'date' ? { shrink: true } : undefined}
        value={val}
        error={Boolean(errorMsg)}
        helperText={errorMsg}
        onChange={e => setSession(curr => (curr ? updateSessionCell(curr, row.rowNumber, fieldKey, e.target.value) : curr))}
        sx={{ minWidth: field.type === 'date' ? 155 : 145 }}
      />
    )
  }

  return (
    <>
      <Dialog open={open} onClose={() => handleResetAndClose(Boolean(commitResult))} fullWidth maxWidth='xl'>
        <DialogTitle>Importar productos desde Excel</DialogTitle>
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
                  cursor: 'pointer'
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
                  accept='.xlsx'
                  hidden
                  onChange={e => {
                    const picked = e.target.files?.[0] || null
                    e.target.value = ''
                    guardManualEdits(() => handleFileSelected(picked))
                  }}
                />
                <i className='tabler-file-spreadsheet text-4xl mb-2' />
                <Typography variant='h6'>Arrastra tu archivo Excel (.xlsx) aquí o haz clic para seleccionarlo</Typography>
                <Typography variant='body2' color='text.secondary' sx={{ mt: 1 }}>
                  Máximo 10 MB · Hasta 1.000 filas · Hasta 10 hojas · Fechas YYYY-MM-DD o DD/MM/YYYY
                </Typography>
              </Box>

              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                <Button
                  variant='outlined'
                  startIcon={<i className='tabler-download' />}
                  onClick={() =>
                    downloadProductsImportTemplate({
                      includeCustomer: canChooseCustomer,
                      typeDevices,
                      customers
                    })
                  }
                >
                  Descargar plantilla
                </Button>

                {canChooseCustomer && (
                  <TextField
                    select
                    size='small'
                    label='Cliente por defecto (opcional)'
                    value={defaultCustomerId}
                    onChange={e => setDefaultCustomerId(e.target.value)}
                    sx={{ minWidth: 260 }}
                  >
                    <MenuItem value=''>Usar columna Cliente del archivo</MenuItem>
                    {customers.map(c => (
                      <MenuItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              </Box>

              {workbook && selectedSheet && (
                <Alert severity='info'>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    <Typography variant='body2'>
                      <strong>Archivo:</strong> {workbook.fileName} · <strong>Hoja:</strong> {selectedSheet.name} ·{' '}
                      <strong>Filas detectadas:</strong> {selectedSheet.rows.length}{' '}
                      {isOfficial ? '(Plantilla oficial reconocida automáticamente)' : '(Excel personalizado)'}
                    </Typography>

                    {workbook.sheets.length > 1 && (
                      <TextField
                        select
                        size='small'
                        label='Selecciona la hoja a importar'
                        value={selectedSheetName}
                        onChange={e => {
                          const nextName = e.target.value
                          guardManualEdits(() => loadSheetIntoState(workbook, nextName))
                        }}
                        sx={{ maxWidth: 320 }}
                      >
                        {workbook.sheets.map(s => (
                          <MenuItem key={s.name} value={s.name}>
                            {s.name} ({s.rows.length} filas)
                          </MenuItem>
                        ))}
                      </TextField>
                    )}
                  </Box>
                </Alert>
              )}
            </Box>
          )}

          {/* PASO 2: Revisa tus productos */}
          {step === 1 && session && selectedSheet && (
            <Box sx={{ display: 'grid', gap: 3 }}>
              {/* Sección: Relaciona las columnas de tu archivo (CA22) */}
              {showColumnRelation ? (
                <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 3 }}>
                  <Typography variant='h6' sx={{ mb: 1 }}>
                    Relaciona las columnas de tu archivo
                  </Typography>
                  <Typography variant='body2' color='text.secondary' sx={{ mb: 2 }}>
                    Confirma o cambia a qué columna de tu Excel corresponde cada campo de GM2. Las columnas no asignadas se ignoran.
                  </Typography>

                  {!mappingCheck.valid && (
                    <Alert severity='warning' sx={{ mb: 2 }}>
                      {mappingCheck.missingRequired.length > 0 && (
                        <div>
                          Campos obligatorios sin asignar:{' '}
                          <strong>{mappingCheck.missingRequired.map(f => f.label).join(', ')}</strong>
                        </div>
                      )}
                      {mappingCheck.duplicateExcelColumns.length > 0 && (
                        <div>
                          Columnas del archivo asignadas más de una vez:{' '}
                          <strong>{mappingCheck.duplicateExcelColumns.join(', ')}</strong>
                        </div>
                      )}
                    </Alert>
                  )}

                  <Grid container spacing={2}>
                    {editableFields.map(field => {
                      const assigned = mappings[field.key] || ''
                      const sampleValues = assigned ? selectedSheet.samples[assigned] || [] : []
                      return (
                        <Grid item xs={12} sm={6} md={4} key={field.key}>
                          <TextField
                            select
                            size='small'
                            fullWidth
                            label={`${field.label}${field.required ? ' *' : ''}`}
                            value={assigned}
                            onChange={e => setMappings(prev => ({ ...prev, [field.key]: e.target.value }))}
                            helperText={sampleValues.length > 0 ? `Ej: ${sampleValues.join(' · ')}` : 'Ignorar columna'}
                          >
                            <MenuItem value=''>— Ignorar —</MenuItem>
                            {selectedSheet.headers.map(h => (
                              <MenuItem key={h} value={h}>
                                {h}
                              </MenuItem>
                            ))}
                          </TextField>
                        </Grid>
                      )
                    })}
                  </Grid>

                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 3 }}>
                    <Button variant='contained' disabled={!mappingCheck.valid} onClick={handleApplyMappings}>
                      Aplicar columnas y validar
                    </Button>
                  </Box>
                </Box>
              ) : (
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Chip label={`Listos: ${summary.readyCount}`} color='success' variant='tonal' />
                    <Chip label={`Con errores: ${summary.errorCount}`} color='error' variant='tonal' />
                    <Chip label={`Excluidos: ${summary.excludedCount}`} color='default' variant='tonal' />
                    {summary.needsValidation && (
                      <Chip label='Cambios pendientes por validar' color='warning' variant='tonal' />
                    )}
                  </Box>

                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={onlyErrors}
                          onChange={(_, checked) => {
                            setOnlyErrors(checked)
                            setPage(0)
                          }}
                        />
                      }
                      label='Mostrar solo errores'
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
              )}

              {/* Barra de corrección común (CA24) */}
              {!showColumnRelation && selectedRows.length > 0 && (
                <Box
                  sx={{
                    p: 2,
                    borderRadius: 1,
                    bgcolor: 'action.hover',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    flexWrap: 'wrap'
                  }}
                >
                  <Typography variant='body2' fontWeight={600}>
                    {selectedRows.length} fila(s) seleccionada(s) — Corrección común:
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
                        sx={{ minWidth: 200 }}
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
                          editableFields.find(f => f.key === bulkField)?.type === 'date' ? { shrink: true } : undefined
                        }
                        value={bulkValue}
                        onChange={e => setBulkValue(e.target.value)}
                        sx={{ minWidth: 200 }}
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
                </Box>
              )}

              {/* Tabla editable */}
              {!showColumnRelation && (
                <>
                  <TableContainer sx={{ maxHeight: 440, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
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
                          <TableCell>Fila</TableCell>
                          <TableCell>Estado</TableCell>
                          <TableCell>Acción</TableCell>
                          {editableFields.map(f => (
                            <TableCell key={f.key}>{f.label}</TableCell>
                          ))}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {paginatedRows.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={editableFields.length + 4} align='center'>
                              No hay filas para mostrar con el filtro actual.
                            </TableCell>
                          </TableRow>
                        ) : (
                          paginatedRows.map(row => (
                            <TableRow
                              key={row.rowNumber}
                              sx={{ opacity: row.excluded ? 0.55 : 1 }}
                              hover
                            >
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
                              <TableCell>
                                <Chip
                                  size='small'
                                  label={
                                    row.excluded
                                      ? 'Excluido'
                                      : row.status === 'VALID'
                                        ? 'Listo'
                                        : row.status === 'ERROR'
                                          ? 'Con errores'
                                          : 'Sin validar'
                                  }
                                  color={
                                    row.excluded
                                      ? 'default'
                                      : row.status === 'VALID'
                                        ? 'success'
                                        : row.status === 'ERROR'
                                          ? 'error'
                                          : 'warning'
                                  }
                                  variant='tonal'
                                />
                              </TableCell>
                              <TableCell>
                                <Tooltip title={row.excluded ? 'Reincorporar fila' : 'Excluir fila sin alterar el Excel'}>
                                  <Button
                                    size='small'
                                    color={row.excluded ? 'primary' : 'secondary'}
                                    onClick={() =>
                                      setSession(curr => (curr ? toggleRowExcluded(curr, row.rowNumber) : curr))
                                    }
                                  >
                                    {row.excluded ? 'Reincorporar' : 'Excluir'}
                                  </Button>
                                </Tooltip>
                              </TableCell>
                              {editableFields.map(field => (
                                <TableCell key={field.key}>{renderCellEditor(row, field.key)}</TableCell>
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
                      {summary.readyCount} productos listos · {summary.errorCount} con errores
                    </Typography>
                    <Typography variant='body2'>
                      Filas excluidas manualmente: {summary.excludedCount}
                    </Typography>
                    {summary.errorCount > 0 && (
                      <Typography variant='body2' sx={{ mt: 1 }}>
                        Las filas con errores no se importarán. Puedes volver al paso anterior para corregirlas antes de confirmar.
                      </Typography>
                    )}
                    {summary.needsValidation && (
                      <Typography variant='body2' color='error' sx={{ mt: 1 }}>
                        Hay cambios sin validar. Vuelve al paso 2 y pulsa «Validar cambios» antes de importar.
                      </Typography>
                    )}
                  </Alert>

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
                      {committing ? 'Importando...' : `Importar ${summary.readyCount} productos`}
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
                      Creados: <strong>{commitResult.createdCount}</strong> · Excluidos:{' '}
                      <strong>{commitResult.excludedCount}</strong> · Rechazados/Fallidos:{' '}
                      <strong>{commitResult.errorCount + commitResult.failedCount}</strong>
                    </Typography>
                  </Alert>

                  {commitResult.rows.some(r => r.status === 'ERROR' || r.status === 'FAILED') && (
                    <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 2, maxHeight: 260, overflowY: 'auto' }}>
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
                    </Box>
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
                <Button variant='contained' disabled={!selectedSheet} onClick={handleGoToStep2}>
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
            Se aplicará el valor <strong>{bulkValue}</strong> en el campo{' '}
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
