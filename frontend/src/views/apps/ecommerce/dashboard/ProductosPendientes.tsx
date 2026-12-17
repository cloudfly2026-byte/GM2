'use client'

// React Imports
import { useCallback, useEffect, useState } from 'react'

// MUI Imports
import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import CardContent from '@mui/material/CardContent'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import LinearProgress from '@mui/material/LinearProgress'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Button from '@mui/material/Button'

// Component Imports
import CustomAvatar from '@core/components/mui/Avatar'
import ProductoForm from '@/components/dialogs/form-product'
import axiosInstance from '@/utils/axiosInterceptor'
import { userMethods } from '@/utils/userMethods'

type IncompleteProduct = {
  id: number
  productName?: string | null
  brand?: string | null
  model?: string | null
  productCode?: string | null
  customerName?: string | null
  missingFields: string[]
  missingCount: number
  totalRequired: number
  [key: string]: any
}

const PAGE_SIZE = 6
const VISIBLE_FIELDS = 3

const ProductosPendientes = () => {
  const [items, setItems] = useState<IncompleteProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [editing, setEditing] = useState<IncompleteProduct | null>(null)

  const canEdit = Boolean(
    userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL') || userMethods.isRole('ADMIN')
  )
  const isGlobalRole = Boolean(userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL'))

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const userLogin = userMethods.getUserLogin()
      const params: Record<string, any> = {}
      if (!isGlobalRole && userLogin?.customer?.id) params.customerId = userLogin.customer.id
      const res = await axiosInstance.get<IncompleteProduct[]>('/dashboard/incomplete-products', { params })
      setItems(Array.isArray(res.data) ? res.data : [])
    } catch (e: any) {
      setError(e?.response?.data?.message || 'No se pudieron cargar los equipos pendientes')
    } finally {
      setLoading(false)
    }
  }, [isGlobalRole])

  useEffect(() => {
    load()
  }, [load])

  const subtitle = loading ? 'Cargando...' : `${items.length} equipo${items.length === 1 ? '' : 's'} con información incompleta`

  return (
    <Card>
      <CardHeader
        title='Equipos pendientes por actualizar'
        subheader={subtitle}
        action={
          <Tooltip title='Actualizar'>
            <IconButton size='small' onClick={load} disabled={loading}>
              <i className='tabler-refresh' />
            </IconButton>
          </Tooltip>
        }
      />
      <CardContent className='flex flex-col gap-4'>
        {loading && <LinearProgress />}
        {error && (
          <Typography variant='body2' color='error'>
            {error}
          </Typography>
        )}
        {!loading && !error && items.length === 0 && (
          <div className='flex items-center gap-3'>
            <CustomAvatar color='success' variant='rounded' skin='light' size={36}>
              <i className='tabler-circle-check' />
            </CustomAvatar>
            <Typography>Todos los equipos tienen la información completa.</Typography>
          </div>
        )}
        {items.slice(0, limit).map(item => {
          const total = item.totalRequired || 24
          const completed = Math.max(total - item.missingCount, 0)
          const percent = Math.round((completed / total) * 100)
          const color = percent < 40 ? 'error' : percent < 75 ? 'warning' : 'info'
          const title = [item.productName || 'Sin nombre', item.brand, item.model].filter(Boolean).join(' · ')
          const extra = item.missingFields.length - VISIBLE_FIELDS

          return (
            <div key={item.id} className='flex flex-col gap-2 border-be pbe-3 last:border-be-0'>
              <div className='flex items-start justify-between gap-2'>
                <div className='flex flex-col min-is-0'>
                  <Typography className='font-medium truncate' color='text.primary'>
                    {title}
                  </Typography>
                  <Typography variant='caption' color='text.secondary'>
                    Serie: {item.productCode || '—'}
                    {isGlobalRole && item.customerName ? ` · ${item.customerName}` : ''}
                  </Typography>
                </div>
                {canEdit && (
                  <Tooltip title='Completar información'>
                    <IconButton size='small' color='primary' onClick={() => setEditing(item)}>
                      <i className='tabler-edit' />
                    </IconButton>
                  </Tooltip>
                )}
              </div>
              <div className='flex items-center gap-3'>
                <LinearProgress variant='determinate' value={percent} color={color} className='flex-1' />
                <Typography variant='caption' color='text.secondary' className='whitespace-nowrap'>
                  {completed}/{total} campos
                </Typography>
              </div>
              <div className='flex flex-wrap gap-1'>
                {item.missingFields.slice(0, VISIBLE_FIELDS).map(field => (
                  <Chip key={field} label={field} size='small' variant='tonal' color='warning' />
                ))}
                {extra > 0 && (
                  <Tooltip title={item.missingFields.slice(VISIBLE_FIELDS).join(', ')}>
                    <Chip label={`+${extra} más`} size='small' variant='outlined' />
                  </Tooltip>
                )}
              </div>
            </div>
          )
        })}
        {!loading && items.length > limit && (
          <Button size='small' onClick={() => setLimit(l => l + PAGE_SIZE)}>
            Ver más ({items.length - limit} restantes)
          </Button>
        )}
      </CardContent>

      {editing && (
        <ProductoForm
          open={Boolean(editing)}
          rowSelect={editing}
          onClose={() => {
            setEditing(null)
            load()
          }}
        />
      )}
    </Card>
  )
}

export default ProductosPendientes
