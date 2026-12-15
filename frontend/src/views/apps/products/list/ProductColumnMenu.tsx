'use client'

import { useMemo, useState } from 'react'
import {
  Box,
  Button,
  Checkbox,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Popover,
  TextField,
  Typography
} from '@mui/material'
import type { Column, Table } from '@tanstack/react-table'
import type { ProductFilter } from '@/utils/productQuery'
import { formatProductFieldValue, getProductField, type ProductFieldFormatContext } from '@/utils/productFields'

const normalizeText = (value: unknown) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .trim()

export default function ProductColumnMenu({
  table,
  column,
  formatContext
}: {
  table: Table<any>
  column: Column<any>
  formatContext?: ProductFieldFormatContext
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [section, setSection] = useState<'menu' | 'columns' | 'filter'>('menu')
  const [localOperator, setLocalOperator] = useState<ProductFilter['operator'] | null>(null)
  const [listSearch, setListSearch] = useState('')
  const columns = table.getAllLeafColumns().filter(item => !['select', 'action'].includes(item.id))
  const hideableColumns = columns.filter(item => item.getCanHide())
  const allVisible = columns.every(item => item.getIsVisible())
  const filter = column.getFilterValue() as ProductFilter | undefined
  const field = getProductField(column.id)
  const label = field?.label ?? String(column.columnDef.header)
  const inputType = field?.type === 'number' ? 'number' : field?.type === 'date' ? 'date' : 'text'
  const defaultOperator: ProductFilter['operator'] = inputType === 'text' ? 'contains' : 'gte'
  const activeOperator: ProductFilter['operator'] = localOperator ?? filter?.operator ?? defaultOperator
  const setFilter = (value: ProductFilter | undefined) => column.setFilterValue(value)

  const uniqueItems = useMemo(() => {
    if (section !== 'filter' || activeOperator !== 'in') return []
    const byNorm = new Map<string, string>()
    table.getCoreRowModel().flatRows.forEach(row => {
      const raw = row.getValue(column.id)
      const display = formatProductFieldValue(column.id, raw, formatContext).trim()
      const norm = normalizeText(display)
      if (!byNorm.has(norm)) byNorm.set(norm, display)
    })
    return Array.from(byNorm.values()).sort((a, b) => {
      if (a === '' && b !== '') return 1
      if (b === '' && a !== '') return -1
      return a.localeCompare(b, 'es', { numeric: true })
    })
  }, [section, activeOperator, table, column, formatContext])

  const filteredChecklistItems = useMemo(() => {
    const needle = normalizeText(listSearch)
    if (!needle) return uniqueItems
    return uniqueItems.filter(item => normalizeText(item || '(Vacío)').includes(needle))
  }, [uniqueItems, listSearch])

  const selectedListValues = useMemo(
    () => (filter?.operator === 'in' && Array.isArray(filter.values) ? filter.values : []),
    [filter]
  )
  const selectedNormSet = useMemo(() => new Set(selectedListValues.map(normalizeText)), [selectedListValues])

  const toggleMultiItem = (itemValue: string) => {
    const norm = normalizeText(itemValue)
    const exists = selectedNormSet.has(norm)
    const nextValues = exists
      ? selectedListValues.filter(v => normalizeText(v) !== norm)
      : [...selectedListValues, itemValue]

    if (nextValues.length === 0) {
      setFilter(undefined)
    } else {
      setFilter({ operator: 'in', value: '', values: nextValues })
    }
  }

  return (
    <>
      <IconButton
        size='small'
        aria-label={`Opciones de ${label}`}
        color={column.getIsFiltered() ? 'primary' : 'default'}
        sx={{ p: 0.5, ml: 0.5 }}
        onClick={event => {
          event.stopPropagation()
          setAnchor(event.currentTarget)
          setSection('menu')
          setLocalOperator(filter?.operator ?? null)
          setListSearch('')
        }}
      >
        <i className={column.getIsFiltered() ? 'tabler-filter text-base' : 'tabler-dots-vertical text-base'} />
      </IconButton>

      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Box sx={{ width: 290, maxHeight: 440, overflowY: 'auto', p: 2 }}>
          <Typography variant='subtitle2' fontWeight={600} sx={{ mb: 1 }}>
            {label}
          </Typography>

          {section === 'menu' && (
            <>
              <MenuItem
                onClick={() => {
                  column.toggleSorting(false)
                  setAnchor(null)
                }}
              >
                <i className='tabler-sort-ascending mr-2 text-base' />
                Ordenar ascendente
              </MenuItem>
              <MenuItem
                onClick={() => {
                  column.toggleSorting(true)
                  setAnchor(null)
                }}
              >
                <i className='tabler-sort-descending mr-2 text-base' />
                Ordenar descendente
              </MenuItem>
              {column.getIsSorted() && (
                <MenuItem
                  onClick={() => {
                    column.clearSorting()
                    setAnchor(null)
                  }}
                >
                  <i className='tabler-arrows-sort mr-2 text-base' />
                  Quitar orden
                </MenuItem>
              )}
              <Divider sx={{ my: 1 }} />
              <MenuItem
                onClick={() => {
                  setLocalOperator(filter?.operator ?? null)
                  setListSearch('')
                  setSection('filter')
                }}
              >
                <i className='tabler-filter mr-2 text-base' />
                Filtrar
              </MenuItem>
              <MenuItem onClick={() => setSection('columns')}>
                <i className='tabler-columns mr-2 text-base' />
                Mostrar / ocultar columnas
              </MenuItem>
              {column.getIsFiltered() && (
                <MenuItem
                  onClick={() => {
                    column.setFilterValue(undefined)
                    setAnchor(null)
                  }}
                >
                  <i className='tabler-filter-off mr-2 text-base' />
                  Limpiar este filtro
                </MenuItem>
              )}
            </>
          )}

          {section === 'columns' && (
            <Box sx={{ display: 'flex', flexDirection: 'column' }}>
              <FormControlLabel
                label='Todas las columnas'
                control={
                  <Checkbox
                    size='small'
                    checked={allVisible}
                    indeterminate={!allVisible && hideableColumns.some(item => item.getIsVisible())}
                    onChange={(_, checked) =>
                      table.setColumnVisibility(
                        Object.fromEntries(columns.map(item => [item.id, item.getCanHide() ? checked : true]))
                      )
                    }
                  />
                }
              />
              <Divider sx={{ my: 0.5 }} />
              {columns.map(item => {
                const canHide = item.getCanHide()
                return (
                  <FormControlLabel
                    key={item.id}
                    sx={{ display: 'flex', m: 0 }}
                    label={`${getProductField(item.id)?.label ?? String(item.columnDef.header)}${canHide ? '' : ' (fija)'}`}
                    control={
                      <Checkbox
                        size='small'
                        disabled={!canHide}
                        checked={canHide ? item.getIsVisible() : true}
                        onChange={(_, checked) => {
                          if (canHide) item.toggleVisibility(checked)
                        }}
                      />
                    }
                  />
                )
              })}
            </Box>
          )}

          {section === 'filter' && (
            <Box sx={{ display: 'grid', gap: 2, mt: 1 }}>
              <TextField
                select
                label='Condición'
                size='small'
                value={activeOperator}
                onChange={event => {
                  const nextOp = event.target.value as ProductFilter['operator']
                  setLocalOperator(nextOp)
                  if (nextOp === 'in') {
                    setFilter(
                      selectedListValues.length > 0
                        ? { operator: 'in', value: '', values: selectedListValues }
                        : undefined
                    )
                  } else {
                    setFilter({
                      operator: nextOp,
                      value: filter?.operator === 'in' ? '' : (filter?.value || ''),
                      to: nextOp === 'between' ? filter?.to : undefined
                    })
                  }
                }}
              >
                {(inputType === 'text'
                  ? [
                      ['contains', 'Contiene'],
                      ['equals', 'Es igual a'],
                      ['in', 'Varios ítems (lista)']
                    ]
                  : [
                      ['gte', 'Desde / mayor o igual'],
                      ['lte', 'Hasta / menor o igual'],
                      ['between', 'Entre'],
                      ['in', 'Varios ítems (lista)']
                    ]
                ).map(([value, text]) => (
                  <MenuItem key={value} value={value}>
                    {text}
                  </MenuItem>
                ))}
              </TextField>

              {activeOperator === 'in' ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <TextField
                    size='small'
                    placeholder='Buscar ítem...'
                    value={listSearch}
                    onChange={e => setListSearch(e.target.value)}
                  />
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Button
                      size='small'
                      onClick={() => {
                        const merged = new Map<string, string>()
                        selectedListValues.forEach(v => merged.set(normalizeText(v), v))
                        filteredChecklistItems.forEach(v => merged.set(normalizeText(v), v))
                        const next = Array.from(merged.values())
                        setFilter(next.length > 0 ? { operator: 'in', value: '', values: next } : undefined)
                      }}
                    >
                      Marcar visibles
                    </Button>
                    <Button size='small' color='secondary' onClick={() => setFilter(undefined)}>
                      Quitar todos
                    </Button>
                  </Box>
                  <Box sx={{ maxHeight: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column', pl: 0.5 }}>
                    {filteredChecklistItems.length === 0 ? (
                      <Typography variant='caption' color='text.secondary' sx={{ py: 1 }}>
                        Sin valores disponibles
                      </Typography>
                    ) : (
                      filteredChecklistItems.map(itemVal => (
                        <FormControlLabel
                          key={itemVal || '__empty__'}
                          sx={{ m: 0 }}
                          control={
                            <Checkbox
                              size='small'
                              checked={selectedNormSet.has(normalizeText(itemVal))}
                              onChange={() => toggleMultiItem(itemVal)}
                            />
                          }
                          label={
                            <Typography variant='body2' noWrap title={itemVal || '(Vacío)'}>
                              {itemVal || '(Vacío)'}
                            </Typography>
                          }
                        />
                      ))
                    )}
                  </Box>
                </Box>
              ) : (
                <>
                  <TextField
                    label='Valor'
                    type={inputType}
                    size='small'
                    InputLabelProps={{ shrink: true }}
                    value={filter?.operator === 'in' ? '' : (filter?.value || '')}
                    onChange={event =>
                      setFilter({
                        operator: activeOperator,
                        value: event.target.value,
                        to: activeOperator === 'between' ? filter?.to : undefined
                      })
                    }
                  />

                  {activeOperator === 'between' && (
                    <TextField
                      label='Hasta'
                      type={inputType}
                      size='small'
                      InputLabelProps={{ shrink: true }}
                      value={filter?.to || ''}
                      onChange={event =>
                        setFilter({
                          operator: 'between',
                          value: filter?.value || '',
                          to: event.target.value
                        })
                      }
                    />
                  )}
                </>
              )}

              <Button
                size='small'
                variant='tonal'
                color='secondary'
                onClick={() => {
                  setLocalOperator(null)
                  setListSearch('')
                  setFilter(undefined)
                }}
              >
                Limpiar filtro
              </Button>
            </Box>
          )}

          {section !== 'menu' && (
            <Button size='small' sx={{ mt: 1.5 }} onClick={() => setSection('menu')}>
              Volver
            </Button>
          )}
        </Box>
      </Popover>
    </>
  )
}
