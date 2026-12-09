'use client'

import { useState } from 'react'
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
import { getProductField } from '@/utils/productFields'

export default function ProductColumnMenu({ table, column }: { table: Table<any>; column: Column<any> }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [section, setSection] = useState<'menu' | 'columns' | 'filter'>('menu')
  const columns = table.getAllLeafColumns().filter(item => !['select', 'action'].includes(item.id))
  const hideableColumns = columns.filter(item => item.getCanHide())
  const allVisible = columns.every(item => item.getIsVisible())
  const filter = column.getFilterValue() as ProductFilter | undefined
  const field = getProductField(column.id)
  const label = field?.label ?? String(column.columnDef.header)
  const inputType = field?.type === 'number' ? 'number' : field?.type === 'date' ? 'date' : 'text'
  const setFilter = (value: ProductFilter) => column.setFilterValue(value)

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
              <MenuItem onClick={() => setSection('filter')}>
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
                value={filter?.operator || (inputType === 'text' ? 'contains' : 'gte')}
                onChange={event =>
                  setFilter({
                    ...filter,
                    operator: event.target.value as ProductFilter['operator'],
                    value: filter?.value || ''
                  })
                }
              >
                {(inputType === 'text'
                  ? [
                      ['contains', 'Contiene'],
                      ['equals', 'Es igual a']
                    ]
                  : [
                      ['gte', 'Desde / mayor o igual'],
                      ['lte', 'Hasta / menor o igual'],
                      ['between', 'Entre']
                    ]
                ).map(([value, text]) => (
                  <MenuItem key={value} value={value}>
                    {text}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                label='Valor'
                type={inputType}
                size='small'
                InputLabelProps={{ shrink: true }}
                value={filter?.value || ''}
                onChange={event =>
                  setFilter({
                    operator: filter?.operator || (inputType === 'text' ? 'contains' : 'gte'),
                    ...filter,
                    value: event.target.value
                  })
                }
              />

              {filter?.operator === 'between' && (
                <TextField
                  label='Hasta'
                  type={inputType}
                  size='small'
                  InputLabelProps={{ shrink: true }}
                  value={filter.to || ''}
                  onChange={event => setFilter({ ...filter, to: event.target.value })}
                />
              )}

              <Button
                size='small'
                variant='tonal'
                color='secondary'
                onClick={() => column.setFilterValue(undefined)}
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
