import { useState, useEffect, useMemo } from 'react'

import axios from 'axios'

import CardContent from '@mui/material/CardContent'
import Checkbox from '@mui/material/Checkbox'
import Grid from '@mui/material/Grid'
import ListItemText from '@mui/material/ListItemText'
import MenuItem from '@mui/material/MenuItem'

import CustomTextField from '@core/components/mui/TextField'
import type { ProductType } from '@/types/apps/productType'
import { userMethods } from '@/utils/userMethods'

const STATUS_OPTIONS = [
  { id: '2', name: 'Activo' },
  { id: '1', name: 'Inactivo' }
]

const parseSelectionList = (raw: string, emptyToken?: string): string[] => {
  if (!raw || (emptyToken && raw === emptyToken)) return []
  return raw
    .split(',')
    .map(item => item.trim())
    .filter(item => Boolean(item) && item !== emptyToken)
}

const TableFilters = ({
  setData,
  tableData,
  status,
  customer,
  onStatusChange,
  onCustomerChange
}: {
  setData: (data: ProductType[]) => void
  tableData?: ProductType[]
  status: string
  customer: string
  onStatusChange: (value: string) => void
  onCustomerChange: (value: string) => void
}) => {
  const [customers, setCustomers] = useState<any[]>([])
  const [isGlobalRole, setIsGlobalRole] = useState(false)
  const [ownCustomerId, setOwnCustomerId] = useState('')

  const selectedStatuses = useMemo(() => parseSelectionList(status, '0'), [status])
  const selectedCustomers = useMemo(() => parseSelectionList(customer), [customer])

  useEffect(() => {
    if (!Array.isArray(tableData)) return

    const filteredData = tableData.filter((product: any) => {
      const matchStatus =
        selectedStatuses.length > 0 ? selectedStatuses.includes(String(product.status)) : true

      const matchCustomer = isGlobalRole
        ? selectedCustomers.length > 0
          ? selectedCustomers.includes(String(product.customer))
          : true
        : ownCustomerId
          ? String(product.customer) === String(ownCustomerId)
          : true

      return matchStatus && matchCustomer
    })

    setData(filteredData)
  }, [selectedStatuses, selectedCustomers, tableData, setData, isGlobalRole, ownCustomerId])

  const fetchCustomers = async () => {
    try {
      const token = localStorage.getItem('AuthToken')
      if (!token) return

      const response = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/customers`, {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        }
      })

      if (Array.isArray(response.data)) {
        setCustomers(response.data)
      }
    } catch (error) {
      console.error('Error al obtener los clientes:', error)
    }
  }

  useEffect(() => {
    const user = userMethods.getUserLogin()
    const global = Boolean(
      user?.roles?.some((r: any) => r.roleEnum === 'SUPERADMIN' || r.roleEnum === 'BIOMEDICAL')
    )
    setIsGlobalRole(global)
    setOwnCustomerId(user?.customer?.id ? String(user.customer.id) : '')
    fetchCustomers()
  }, [])

  return (
    <CardContent>
      <Grid container spacing={6}>
        {/* Filtro por estado (multi-ítem) */}
        <Grid item xs={12} sm={6}>
          <CustomTextField
            select
            fullWidth
            id='select-status'
            value={selectedStatuses}
            onChange={e => {
              const rawVal = e.target.value as unknown as string[]
              if (!Array.isArray(rawVal) || rawVal.includes('__ALL__') || rawVal.length === 0) {
                onStatusChange('0')
              } else {
                onStatusChange(rawVal.join(','))
              }
            }}
            SelectProps={{
              multiple: true,
              displayEmpty: true,
              renderValue: selected => {
                const list = Array.isArray(selected) ? (selected as string[]) : []
                if (list.length === 0) return 'Todos los estados'
                return list
                  .map(id => STATUS_OPTIONS.find(opt => opt.id === id)?.name ?? id)
                  .join(', ')
              }
            }}
          >
            <MenuItem value='__ALL__'>
              <ListItemText primary='Todos los estados' />
            </MenuItem>
            {STATUS_OPTIONS.map(opt => (
              <MenuItem key={opt.id} value={opt.id}>
                <Checkbox size='small' checked={selectedStatuses.includes(opt.id)} />
                <ListItemText primary={opt.name} />
              </MenuItem>
            ))}
          </CustomTextField>
        </Grid>

        {/* Filtro por cliente (multi-ítem para SUPERADMIN y BIOMEDICAL) */}
        {isGlobalRole && (
          <Grid item xs={12} sm={6}>
            <CustomTextField
              select
              fullWidth
              id='select-customer'
              value={selectedCustomers}
              onChange={e => {
                const rawVal = e.target.value as unknown as string[]
                if (!Array.isArray(rawVal) || rawVal.includes('__ALL__') || rawVal.length === 0) {
                  onCustomerChange('')
                } else {
                  onCustomerChange(rawVal.join(','))
                }
              }}
              SelectProps={{
                multiple: true,
                displayEmpty: true,
                renderValue: selected => {
                  const list = Array.isArray(selected) ? (selected as string[]) : []
                  if (list.length === 0) return 'Todos los clientes'
                  return list
                    .map(id => customers.find(c => String(c.id) === String(id))?.name ?? id)
                    .join(', ')
                }
              }}
            >
              <MenuItem value='__ALL__'>
                <ListItemText primary='Todos los clientes' />
              </MenuItem>
              {customers.map((item: { id: string | number; name: string }) => {
                const idStr = String(item.id)
                return (
                  <MenuItem key={idStr} value={idStr}>
                    <Checkbox size='small' checked={selectedCustomers.includes(idStr)} />
                    <ListItemText primary={item.name} />
                  </MenuItem>
                )
              })}
            </CustomTextField>
          </Grid>
        )}
      </Grid>
    </CardContent>
  )
}

export default TableFilters
