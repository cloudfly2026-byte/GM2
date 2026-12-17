'use client'

// React Imports
import { useEffect, useState, useMemo } from 'react'

// Next Imports
import { useRouter } from 'next/navigation'

// MUI Imports
import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import Checkbox from '@mui/material/Checkbox'
import IconButton from '@mui/material/IconButton'
import TablePagination from '@mui/material/TablePagination'
import type { TextFieldProps } from '@mui/material/TextField'
import MenuItem from '@mui/material/MenuItem'
import { Badge, Tooltip } from '@mui/material'

// Third-party Imports
import classnames from 'classnames'
import { rankItem } from '@tanstack/match-sorter-utils'
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  getFilteredRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFacetedMinMaxValues,
  getPaginationRowModel,
  getSortedRowModel
} from '@tanstack/react-table'
import type { ColumnDef, FilterFn, RowSelectionState } from '@tanstack/react-table'
import type { RankingInfo } from '@tanstack/match-sorter-utils'

import TablePaginationComponent from '@components/TablePaginationComponent'
import type { ProductType } from '@/types/apps/productType'

import ProductoForm from '@/components/dialogs/form-product'
import ImportProductsDialog from '@/components/dialogs/import-products/ImportProductsDialog'
import ProductColumnMenu from './ProductColumnMenu'
import TableFilters from './TableFilters'
import { useProductPreferences } from './useProductPreferences'
import {
  clearProductFilters,
  normalizeProductColumnOrder,
  reorderProductColumns
} from '@/utils/productTablePreferences'
import {
  PRODUCT_FIELDS,
  compareProductValues,
  formatProductFieldValue,
  getDefaultProductColumnVisibility,
  matchesProductFieldFilter
} from '@/utils/productFields'
import { downloadProductsExcel } from '@/utils/productExport'

import CustomTextField from '@core/components/mui/TextField'
import tableStyles from '@core/styles/table.module.css'
import CheckListForm from '@/components/dialogs/form-checklist'
import { userMethods } from '@/utils/userMethods'
import axiosInstance from '@/utils/axiosInterceptor'
import ErrorDialog from '@/components/dialogs/ErrorDialog'
import ProgramacionMantenimiento from '@/components/dialogs/form-shedule/index'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

declare module '@tanstack/table-core' {
  interface FilterFns {
    fuzzy: FilterFn<unknown>
  }
  interface FilterMeta {
    itemRank: RankingInfo
  }
}

type ProductTypeWithAction = ProductType & {
  action?: string
}

const createEmptyProduct = () => ({
  id: undefined,
  productType: '',
  productCode: '',
  productName: '',
  brand: '',
  model: '',
  licensePlate: '',
  productClass: '',
  classification: '',
  clientId: null,
  status: '1',
  dateAdded: null,
  inventoryRegister: '',
  origin: '',
  voltage: '',
  power: '',
  frequency: '',
  amperage: '',
  purchaseDate: '',
  bookValue: 0,
  supplier: '',
  warranty: '',
  warrantyStartDate: '',
  warrantyEndDate: '',
  manual: '',
  periodicity: '',
  location: '',
  placement: ''
})

const fuzzyFilter: FilterFn<any> = (row, columnId, value, addMeta) => {
  const itemRank = rankItem(row.getValue(columnId), value)
  addMeta({ itemRank })
  return itemRank.passed
}

const DebouncedInput = ({
  value: initialValue,
  onChange,
  debounce = 500,
  ...props
}: {
  value: string | number
  onChange: (value: string | number) => void
  debounce?: number
} & Omit<TextFieldProps, 'onChange'>) => {
  const [value, setValue] = useState(initialValue)

  useEffect(() => {
    setValue(initialValue)
  }, [initialValue])

  useEffect(() => {
    const timeout = setTimeout(() => {
      onChange(value)
    }, debounce)

    return () => clearTimeout(timeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return <CustomTextField {...props} value={value} onChange={e => setValue(e.target.value)} />
}

const columnHelper = createColumnHelper<ProductTypeWithAction>()

const ProductsListTable = ({ reload, tableData }: any) => {
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [activeProduct, setActiveProduct] = useState<any>(null)
  const [data, setData] = useState([...tableData].sort((a: any, b: any) => b.id - a.id))
  const [filteredData, setFilteredData] = useState(data)
  const [typeDeviceMap, setTypeDeviceMap] = useState<Record<string, string>>({})
  const [customerMap, setCustomerMap] = useState<Record<string, string>>({})
  const { preferences, setPreferences, preferencesReady } = useProductPreferences()
  const isGlobalRole = Boolean(userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL'))
  const canManageProducts = Boolean(
    userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL') || userMethods.isRole('ADMIN')
  )
  const [draggedColumnId, setDraggedColumnId] = useState<string | null>(null)
  const [dragOverColumnId, setDragOverColumnId] = useState<string | null>(null)
  const globalFilter = preferences.globalFilter
  const setGlobalFilter = (value: any) =>
    setPreferences(previous => ({
      ...previous,
      globalFilter: typeof value === 'function' ? value(previous.globalFilter) : value
    }))
  const [loadForm, setLoadForm] = useState(false)
  const [errorDeleteItem, setErrorDeleteItem] = useState<any | null>(null)
  const [programacionModal, setProgramacionModal] = useState(false)
  const [loadFormCheck, setLoadFormCheck] = useState<any | null>(null)
  const [exporting, setExporting] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const router = useRouter()

  useEffect(() => {
    let active = true
    Promise.all([
      axiosInstance.get(`${API_BASE_URL}/type-device`).catch(() => ({ data: [] })),
      axiosInstance.get(`${API_BASE_URL}/customers`).catch(() => ({ data: [] }))
    ]).then(([tdRes, custRes]) => {
      if (!active) return
      if (Array.isArray(tdRes.data)) {
        const map: Record<string, string> = {}
        tdRes.data.forEach((item: any) => {
          if (item?.id != null && item?.typeDevice) {
            map[String(item.id)] = String(item.typeDevice)
          }
        })
        setTypeDeviceMap(map)
      }
      if (Array.isArray(custRes.data)) {
        const cMap: Record<string, string> = {}
        custRes.data.forEach((item: any) => {
          if (item?.id != null && item?.name) {
            cMap[String(item.id)] = String(item.name)
          }
        })
        setCustomerMap(cMap)
      }
    })
    return () => {
      active = false
    }
  }, [])

  const deleteItem = async (id: any) => {
    try {
      await axiosInstance.delete(`${API_BASE_URL}/products/${id}`)
      setErrorDeleteItem('Eliminado correctamente!')
      reload(true)
    } catch (error: any) {
      console.log('Eliminar el producto:', error)
      setErrorDeleteItem(' Este equipo no se puede eliminar, tiene mantenimientos/solicitudes programados')
    }
  }

  const formatContext = useMemo(() => ({ typeDeviceMap, customerMap }), [typeDeviceMap, customerMap])
  const defaultVisibility = useMemo(
    () => ({
      ...getDefaultProductColumnVisibility(),
      customer: isGlobalRole,
      select: true,
      action: true
    }),
    [isGlobalRole]
  )
  const visibleFields = useMemo(
    () => (isGlobalRole ? PRODUCT_FIELDS : PRODUCT_FIELDS.filter(field => field.key !== 'customer')),
    [isGlobalRole]
  )
  const validDataColumnIds = useMemo(() => visibleFields.map(field => field.key), [visibleFields])
  const columnOrder = useMemo(
    () => normalizeProductColumnOrder(preferences.columnOrder, validDataColumnIds),
    [preferences.columnOrder, validDataColumnIds]
  )

  const handleReorderColumn = (sourceId: string, targetId: string) => {
    setPreferences(previous => ({
      ...previous,
      columnOrder: reorderProductColumns(previous.columnOrder, sourceId, targetId, validDataColumnIds)
    }))
  }

  const columns = useMemo<ColumnDef<ProductTypeWithAction, any>[]>(
    () => [
      {
        id: 'select',
        enableHiding: false,
        enableSorting: false,
        enableColumnFilter: false,
        header: ({ table }) => (
          <Checkbox
            {...{
              checked: table.getIsAllRowsSelected(),
              indeterminate: table.getIsSomeRowsSelected(),
              onChange: table.getToggleAllRowsSelectedHandler()
            }}
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            {...{
              checked: row.getIsSelected(),
              disabled: !row.getCanSelect(),
              indeterminate: row.getIsSomeSelected(),
              onChange: row.getToggleSelectedHandler()
            }}
          />
        )
      },
      ...visibleFields.map(field =>
        columnHelper.accessor(field.key as keyof ProductTypeWithAction, {
          id: field.key,
          header: field.label,
          enableHiding: field.key !== 'productName',
          sortingFn: (rowA, rowB, columnId) =>
            compareProductValues(columnId, rowA.getValue(columnId), rowB.getValue(columnId), formatContext),
          filterFn: (row, columnId, filterValue) =>
            matchesProductFieldFilter(columnId, row.getValue(columnId), filterValue, formatContext),
          cell: ({ row }) => (
            <Typography color='text.primary' className='font-medium'>
              {formatProductFieldValue(field.key, (row.original as any)?.[field.key], formatContext)}
            </Typography>
          )
        })
      ),
      columnHelper.accessor('action', {
        header: 'Acciones',
        cell: ({ row }) => (
          <div className='flex items-center'>
            {(userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL') || userMethods.isRole('ADMIN')) && (
              <Tooltip title='Lista de checkeo'>
                <IconButton
                  onClick={() => {
                    setActiveProduct(row.original)
                    setLoadFormCheck(true)
                  }}
                >
                  <i className='tabler-list text-textSecondary' />
                </IconButton>
              </Tooltip>
            )}

            <Tooltip title='Hoja de vida'>
              <IconButton
                onClick={() => {
                  localStorage.removeItem('productview')
                  localStorage.setItem('productview', JSON.stringify(row.original))
                  setTimeout(() => {
                    router.push('/productos/view')
                  }, 500)
                }}
              >
                <i className='tabler-eye text-textSecondary' />
              </IconButton>
            </Tooltip>

            {canManageProducts && (
                <Tooltip title='Editar'>
                  <IconButton
                    onClick={() => {
                      setActiveProduct(row.original)
                      setLoadForm(true)
                    }}
                  >
                    <i className='tabler-edit text-textSecondary' />
                  </IconButton>
                </Tooltip>
              )}

            {(userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL') || userMethods.isRole('ADMIN')) && (
              <Tooltip title='Eliminar'>
                <IconButton onClick={() => deleteItem(row.original.id)}>
                  <i className='tabler-trash text-textSecondary' />
                </IconButton>
              </Tooltip>
            )}

            {(userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL') || userMethods.isRole('ADMIN')) && (
              <>
                <Tooltip title='Programación de mantenimiento'>
                  <IconButton
                    onClick={() => {
                      setActiveProduct(row.original)
                      setProgramacionModal(true)
                    }}
                  >
                    <i className='tabler-calendar text-textSecondary' />
                  </IconButton>
                </Tooltip>

                {row?.original && (row.original.schedules?.length ?? 0) > 0 && (
                  <Tooltip title='Equipo programado'>
                    <Badge variant='dot' color='success' className='ml-4'>
                      <i className='tabler-dot' />
                    </Badge>
                  </Tooltip>
                )}
              </>
            )}
          </div>
        ),
        enableHiding: false,
        enableColumnFilter: false,
        enableSorting: false
      })
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [formatContext]
  )

  useEffect(() => {
    setData([...tableData].sort((a: any, b: any) => b.id - a.id))
  }, [tableData])

  const table = useReactTable({
    data: filteredData as ProductType[],
    columns,
    defaultColumn: {
      filterFn: (row, id, filter) => matchesProductFieldFilter(id, row.getValue(id), filter, formatContext)
    },
    filterFns: {
      fuzzy: fuzzyFilter
    },
    state: {
      rowSelection,
      globalFilter,
      sorting: preferences.sorting,
      columnFilters: preferences.columnFilters,
      columnOrder,
      columnVisibility: {
        ...defaultVisibility,
        ...preferences.columnVisibility,
        ...(isGlobalRole ? {} : { customer: false }),
        select: true,
        action: true,
        productName: true
      }
    },
    initialState: {
      pagination: {
        pageSize: 10
      }
    },
    onSortingChange: value =>
      setPreferences(previous => ({
        ...previous,
        sorting: typeof value === 'function' ? value(previous.sorting) : value
      })),
    onColumnFiltersChange: value =>
      setPreferences(previous => ({
        ...previous,
        columnFilters: (typeof value === 'function'
          ? value(previous.columnFilters)
          : value) as typeof previous.columnFilters
      })),
    onColumnOrderChange: value =>
      setPreferences(previous => {
        const current = normalizeProductColumnOrder(previous.columnOrder, validDataColumnIds)
        const nextOrder = typeof value === 'function' ? value(current) : value
        return {
          ...previous,
          columnOrder: normalizeProductColumnOrder(nextOrder, validDataColumnIds)
        }
      }),
    onColumnVisibilityChange: value =>
      setPreferences(previous => {
        const nextVisibility =
          typeof value === 'function'
            ? value({ ...defaultVisibility, ...previous.columnVisibility, productName: true })
            : value
        return {
          ...previous,
          columnVisibility: { ...nextVisibility, productName: true }
        }
      }),
    enableRowSelection: true,
    globalFilterFn: fuzzyFilter,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    onGlobalFilterChange: setGlobalFilter,
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    getFacetedMinMaxValues: getFacetedMinMaxValues()
  })

  const hasActiveFilters =
    Boolean(preferences.globalFilter) ||
    preferences.status !== '0' ||
    (isGlobalRole && Boolean(preferences.customer)) ||
    preferences.columnFilters.length > 0

  const handleExportConsulta = async () => {
    if (!canManageProducts) return
    try {
      setExporting(true)
      const exportRows = table.getPrePaginationRowModel().rows.map(row => row.original as Record<string, any>)
      const visibleColumnIds = table
        .getVisibleLeafColumns()
        .map(col => col.id)
        .filter(id => id !== 'select' && id !== 'action')

      await downloadProductsExcel(exportRows, visibleColumnIds, formatContext)
    } catch (error) {
      console.error('Error al exportar productos:', error)
    } finally {
      setExporting(false)
    }
  }

  if (!preferencesReady) return <Typography sx={{ p: 6 }}>Cargando configuración de la tabla...</Typography>

  return (
    <>
      <Card>
        <CardHeader title='Equipos' className='pbe-4' />
        <TableFilters
          setData={setFilteredData}
          tableData={data}
          status={preferences.status}
          customer={preferences.customer}
          onStatusChange={status => setPreferences(previous => ({ ...previous, status }))}
          onCustomerChange={customer => setPreferences(previous => ({ ...previous, customer }))}
        />
        <div className='flex justify-between flex-col items-start md:flex-row md:items-center p-6 border-bs gap-4'>
          <div className='flex items-center gap-3 max-sm:is-full'>
            <CustomTextField
              select
              value={table.getState().pagination.pageSize}
              onChange={e => table.setPageSize(Number(e.target.value))}
              className='sm:is-[70px]'
            >
              <MenuItem value='10'>10</MenuItem>
              <MenuItem value='25'>25</MenuItem>
              <MenuItem value='50'>50</MenuItem>
            </CustomTextField>

            {hasActiveFilters && (
              <Button
                variant='tonal'
                color='secondary'
                size='small'
                startIcon={<i className='tabler-filter-off text-base' />}
                onClick={() => setPreferences(clearProductFilters)}
              >
                Limpiar filtros
              </Button>
            )}
          </div>

          <div className='flex flex-col sm:flex-row max-sm:is-full items-start sm:items-center gap-4'>
            <DebouncedInput
              value={globalFilter ?? ''}
              onChange={value => setGlobalFilter(String(value))}
              placeholder='Buscar'
              className='max-sm:is-full'
            />

            {canManageProducts && (
              <div className='flex items-center gap-2'>
                <Tooltip title={exporting ? 'Exportando...' : 'Exportar'}>
                  <span>
                    <Button
                      variant='contained'
                      disabled={exporting || table.getPrePaginationRowModel().rows.length === 0}
                      onClick={handleExportConsulta}
                      aria-label='Exportar'
                      sx={{ minWidth: 38, width: 38, height: 38, p: 0 }}
                    >
                      <i className='tabler-download text-[20px]' />
                    </Button>
                  </span>
                </Tooltip>

                <Tooltip title='Importar'>
                  <Button
                    variant='contained'
                    onClick={() => setImportOpen(true)}
                    aria-label='Importar'
                    sx={{ minWidth: 38, width: 38, height: 38, p: 0 }}
                  >
                    <i className='tabler-upload text-[20px]' />
                  </Button>
                </Tooltip>

                <Tooltip title='Agregar producto'>
                  <Button
                    variant='contained'
                    onClick={() => {
                      setActiveProduct(createEmptyProduct())
                      setLoadForm(true)
                    }}
                    aria-label='Agregar producto'
                    sx={{ minWidth: 38, width: 38, height: 38, p: 0 }}
                  >
                    <i className='tabler-plus text-[20px]' />
                  </Button>
                </Tooltip>
              </div>
            )}
          </div>
        </div>
        <div className='overflow-x-auto'>
          <table className={tableStyles.table}>
            <thead>
              {table.getHeaderGroups().map(headerGroup => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map(header => {
                    const isReorderable = !['select', 'action'].includes(header.column.id)
                    const isDragging = draggedColumnId === header.column.id
                    const isDragOver = dragOverColumnId === header.column.id

                    return (
                      <th
                        key={header.id}
                        draggable={isReorderable}
                        onDragStart={e => {
                          if (!isReorderable) return
                          setDraggedColumnId(header.column.id)
                          e.dataTransfer.effectAllowed = 'move'
                          e.dataTransfer.setData('text/plain', header.column.id)
                        }}
                        onDragOver={e => {
                          if (!isReorderable || !draggedColumnId || draggedColumnId === header.column.id) return
                          e.preventDefault()
                          e.dataTransfer.dropEffect = 'move'
                          if (dragOverColumnId !== header.column.id) {
                            setDragOverColumnId(header.column.id)
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverColumnId === header.column.id) {
                            setDragOverColumnId(null)
                          }
                        }}
                        onDrop={e => {
                          if (!isReorderable) return
                          e.preventDefault()
                          const sourceId = draggedColumnId || e.dataTransfer.getData('text/plain')
                          if (sourceId && sourceId !== header.column.id) {
                            handleReorderColumn(sourceId, header.column.id)
                          }
                          setDraggedColumnId(null)
                          setDragOverColumnId(null)
                        }}
                        onDragEnd={() => {
                          setDraggedColumnId(null)
                          setDragOverColumnId(null)
                        }}
                        style={{
                          opacity: isDragging ? 0.45 : 1,
                          boxShadow: isDragOver ? 'inset 3px 0 0 var(--mui-palette-primary-main)' : undefined,
                          backgroundColor: isDragOver ? 'rgba(var(--mui-palette-primary-mainChannel) / 0.08)' : undefined,
                          transition: 'background-color 120ms ease, opacity 120ms ease'
                        }}
                      >
                        {header.isPlaceholder ? null : (
                          <div className='flex items-center justify-between gap-1 whitespace-nowrap'>
                            <div
                              className={classnames('flex items-center gap-1', {
                                'cursor-pointer select-none': header.column.getCanSort()
                              })}
                              onClick={header.column.getToggleSortingHandler()}
                            >
                              {isReorderable && (
                                <Tooltip title='Arrastra para mover esta columna'>
                                  <i
                                    className='tabler-grip-vertical text-sm text-textSecondary opacity-60 cursor-grab'
                                    aria-hidden='true'
                                  />
                                </Tooltip>
                              )}
                              {flexRender(header.column.columnDef.header, header.getContext())}
                              {{
                                asc: <i className='tabler-chevron-up text-lg' />,
                                desc: <i className='tabler-chevron-down text-lg' />
                              }[header.column.getIsSorted() as 'asc' | 'desc'] ?? null}
                            </div>
                            {isReorderable && (
                              <span draggable={false} onMouseDown={e => e.stopPropagation()}>
                                <ProductColumnMenu table={table} column={header.column} formatContext={formatContext} />
                              </span>
                            )}
                          </div>
                        )}
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>
            {table.getFilteredRowModel().rows.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={table.getVisibleFlatColumns().length} className='text-center'>
                    No hay productos que coincidan con los filtros
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody>
                {table
                  .getRowModel()
                  .rows.slice(0, table.getState().pagination.pageSize)
                  .map(row => (
                    <tr key={row.id} className={classnames({ selected: row.getIsSelected() })}>
                      {row.getVisibleCells().map(cell => (
                        <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            )}
          </table>
        </div>
        <TablePagination
          component={() => <TablePaginationComponent table={table} />}
          count={table.getFilteredRowModel().rows.length}
          rowsPerPage={table.getState().pagination.pageSize}
          page={table.getState().pagination.pageIndex}
          onPageChange={(_, page) => {
            table.setPageIndex(page)
          }}
        />
      </Card>

      {importOpen && (
        <ImportProductsDialog
          open={importOpen}
          onClose={() => setImportOpen(false)}
          onImported={() => reload(true)}
        />
      )}

      {loadForm && (
        <ProductoForm
          open={loadForm}
          onClose={() => {
            setLoadForm(false)
            setActiveProduct(null)
            reload(true)
          }}
          setOpen={() => setLoadForm(true)}
          rowSelect={activeProduct}
        />
      )}

      {programacionModal && (
        <ProgramacionMantenimiento
          open={programacionModal}
          onClose={() => {
            setProgramacionModal(false)
            setActiveProduct(null)
          }}
          onSuccess={() => reload(true)}
          rowSelect={activeProduct}
        />
      )}

      {errorDeleteItem && (
        <ErrorDialog
          entitYName='Eliminar equipo'
          open={errorDeleteItem}
          error={errorDeleteItem}
          setOpen={setErrorDeleteItem}
        />
      )}

      {loadFormCheck && (
        <CheckListForm
          open={loadFormCheck}
          onClose={() => {
            setLoadFormCheck(false)
            setActiveProduct(null)
          }}
          setOpen={() => setLoadFormCheck(true)}
          rowSelect={activeProduct}
        />
      )}
    </>
  )
}

export default ProductsListTable
