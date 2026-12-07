'use client'

import { useState } from 'react'
import { Box, Button, Checkbox, Divider, FormControlLabel, IconButton, MenuItem, Popover, TextField, Typography } from '@mui/material'
import type { Column, Table } from '@tanstack/react-table'
import type { ProductFilter } from '@/utils/productQuery'

export default function ProductColumnMenu({ table, column }: { table: Table<any>; column?: Column<any> }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [section, setSection] = useState('menu')
  const columns = table.getAllLeafColumns().filter(item => !['select', 'action'].includes(item.id))
  const allVisible = columns.every(item => item.getIsVisible())
  const filter = column?.getFilterValue() as ProductFilter | undefined
  const label = column ? String(column.columnDef.header) : 'Columnas'
  const type = column?.id === 'bookValue' ? 'number' : column?.id.endsWith('Date') ? 'date' : 'text'
  const setFilter = (value: ProductFilter) => column?.setFilterValue(value)

  return <>
    {column ? <IconButton size='small' aria-label={`Opciones de ${label}`} color={column.getIsFiltered() ? 'primary' : 'default'} onClick={event => { setAnchor(event.currentTarget); setSection('menu') }}><i className={column.getIsFiltered() ? 'tabler-filter' : 'tabler-dots-vertical'} /></IconButton>
      : <Button onClick={event => { setAnchor(event.currentTarget); setSection('columns') }}>Columnas</Button>}
    <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}>
      <Box sx={{ width: 300, maxHeight: 460, overflowY: 'auto', p: 2 }}>
        <Typography fontWeight={600}>{label}</Typography>
        {section === 'menu' && column && <>
          <MenuItem onClick={() => { column.toggleSorting(false); setAnchor(null) }}>Ordenar ascendente</MenuItem>
          <MenuItem onClick={() => { column.toggleSorting(true); setAnchor(null) }}>Ordenar descendente</MenuItem>
          <MenuItem onClick={() => { column.clearSorting(); setAnchor(null) }}>Quitar orden</MenuItem>
          <Divider />
          <MenuItem onClick={() => setSection('columns')}>Columnas</MenuItem>
          <MenuItem onClick={() => setSection('filter')}>Filtrar</MenuItem>
          {column.getIsFiltered() && <MenuItem onClick={() => column.setFilterValue(undefined)}>Limpiar este filtro</MenuItem>}
        </>}
        {section === 'columns' && <>
          <FormControlLabel label='Todas las columnas' control={<Checkbox checked={allVisible} indeterminate={!allVisible && columns.some(item => item.getIsVisible())} onChange={(_, checked) => table.setColumnVisibility(Object.fromEntries(columns.map(item => [item.id, checked])))} />} />
          {columns.map(item => <FormControlLabel key={item.id} sx={{ display: 'flex' }} label={String(item.columnDef.header)} control={<Checkbox checked={item.getIsVisible()} onChange={(_, checked) => item.toggleVisibility(checked)} />} />)}
        </>}
        {section === 'filter' && column && <Box sx={{ display: 'grid', gap: 2, mt: 2 }}>
          <TextField select label='Condición' size='small' value={filter?.operator || (type === 'text' ? 'contains' : 'gte')} onChange={event => setFilter({ ...filter, operator: event.target.value as ProductFilter['operator'], value: filter?.value || '' })}>
            {(type === 'text' ? [['contains', 'Contiene'], ['equals', 'Es igual a']] : [['gte', 'Desde / mayor o igual'], ['lte', 'Hasta / menor o igual'], ['between', 'Entre']]).map(([value, text]) => <MenuItem key={value} value={value}>{text}</MenuItem>)}
          </TextField>
          <TextField label='Valor' type={type} size='small' InputLabelProps={{ shrink: true }} value={filter?.value || ''} onChange={event => setFilter({ operator: filter?.operator || (type === 'text' ? 'contains' : 'gte'), ...filter, value: event.target.value })} />
          {filter?.operator === 'between' && <TextField label='Hasta' type={type} size='small' InputLabelProps={{ shrink: true }} value={filter.to || ''} onChange={event => setFilter({ ...filter, to: event.target.value })} />}
          <Button onClick={() => column.setFilterValue(undefined)}>Limpiar filtro</Button>
        </Box>}
        {column && section !== 'menu' && <Button onClick={() => setSection('menu')}>Volver</Button>}
      </Box>
    </Popover>
  </>
}
