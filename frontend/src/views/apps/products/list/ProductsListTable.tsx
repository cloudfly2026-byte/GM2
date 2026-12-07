'use client'

// React Imports
import { useEffect, useState, useMemo } from 'react'
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'
// MUI Imports
import { useRouter } from 'next/navigation'

import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import Checkbox from '@mui/material/Checkbox'
import IconButton from '@mui/material/IconButton'

import TablePagination from '@mui/material/TablePagination'
import type { TextFieldProps } from '@mui/material/TextField'
import MenuItem from '@mui/material/MenuItem'
import dotenv from 'dotenv'

// Third-party Imports

import { toast } from 'react-toastify'

// Third-party Importss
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
import type { ColumnDef, FilterFn } from '@tanstack/react-table'
import type { RankingInfo } from '@tanstack/match-sorter-utils'

import TablePaginationComponent from '@components/TablePaginationComponent'
import type { ProductType } from '@/types/apps/productType'

import ProductoForm from '@/components/dialogs/form-product'
import ProductColumnMenu from './ProductColumnMenu'

// Component Imports
import TableFilters from './TableFilters'
import { useProductPreferences } from './useProductPreferences'
import { clearProductFilters } from '@/utils/productTablePreferences'
import { matchesProductFilter } from '@/utils/productQuery'

//import AddProductDrawer from './AddProductDrawer'

import CustomTextField from '@core/components/mui/TextField'

// Style Imports
import tableStyles from '@core/styles/table.module.css'

import CheckListForm from '@/components/dialogs/form-checklist'
import { userMethods } from '@/utils/userMethods'
import { getProductClassificationLabel } from '@/utils/productClassification'
import { Badge, Switch, Tooltip } from '@mui/material'
import axiosInstance from '@/utils/axiosInterceptor'
import ErrorDialog from '@/components/dialogs/ErrorDialog'
import ProgramacionMantenimiento from '@/components/dialogs/form-shedule/index'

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

const fuzzyFilter: FilterFn<any> = (row, columnId, value, addMeta) => {
  // Rank the item
  const itemRank = rankItem(row.getValue(columnId), value)

  // Store the itemRank info
  addMeta({
    itemRank
  })

  // Return if the item should be filtered in/out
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
  // States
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

// Column Definitions
const columnHelper = createColumnHelper<ProductTypeWithAction>()

const ProductsListTable = ({ reload, tableData }: any) => {
  // States
  // const [addProductOpen, setAddProductOpen] = useState(false)
  const [rowSelection, setRowSelection] = useState({})
  const [data, setData] = useState([...tableData].sort((a:any, b:any) => b.id - a.id))
  const [filteredData, setFilteredData] = useState(data)
  const { preferences, setPreferences, preferencesReady } = useProductPreferences()
  const globalFilter = preferences.globalFilter
  const setGlobalFilter = (value: any) => setPreferences(previous => ({ ...previous, globalFilter: typeof value === 'function' ? value(previous.globalFilter) : value }))
  const [loadForm, setLoadForm] = useState(false)
  const [errorUpdateItem, setErrorUpdateItem] = useState<any | null>(null)
  const [errorDeleteItem, setErrorDeleteItem] = useState<any | null>(null)

  const [programacionModal, setProgramacionModal] = useState(false)

  const [loadFormCheck, setLoadFormCheck] = useState<any | null>(null)
  const router = useRouter()

  const handleInputChange = async (id: number, value: any) => {
    console.log('value:', value)

    try{

      const res = await axiosInstance.put(`${API_BASE_URL}/products/verification/${id}`, JSON.stringify({ verification: value }), {
        headers: {
          'Content-Type': 'application/json'
        }
      });

       console.log("res.data", res.data)
       setErrorUpdateItem("Actualizado correctamente!")

       reload(true)

    } catch (error:any) {
      console.log('Actualizar el producto:', error)
      setErrorUpdateItem(error.response.data)

    }


  }

  const deleteItem = async (id: any) => {

    try{

    const res = await axiosInstance.delete(`${API_BASE_URL}/products/${id}`)

     //console.log("res.data", res.data)
     setErrorDeleteItem("Eliminado correctamente!")

     reload(true)

  } catch (error:any) {
    console.log('Eliminar el producto:', error)
    setErrorDeleteItem(" Este equipo no se puede eliminar, tiene mantenimientos/solicitudes programados")

  }

    }

  const columns = useMemo<ColumnDef<ProductTypeWithAction, any>[]>(
    () => [
      {
        id: 'select',
        enableHiding: false,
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

      columnHelper.accessor('productName', {
        header: 'Nombre',
        cell: ({ row }) => (
          <Typography color='text.primary' className='font-medium'>
            {row.original.productName}
          </Typography>
        )
      }),
      columnHelper.accessor('brand', {
        header: 'Marca',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.brand}
          </Typography>
        )
      }),
      columnHelper.accessor('model', {
        header: 'Modelo',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.model}
          </Typography>
        )
      }),
      columnHelper.accessor('productCode', {
        header: 'Serie',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.productCode}
          </Typography>
        )
      }),
      columnHelper.accessor('licensePlate', {
        header: 'Placa',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.licensePlate}
          </Typography>
        )
      }),
      columnHelper.accessor('location', {
        header: 'Ubicación',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.location}
          </Typography>
        )
      }),
      columnHelper.accessor('invimaRegister', {
        header: 'Invima',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.invimaRegister}
          </Typography>
        )
      }),
      columnHelper.accessor('origin', {
        header: 'Clasificación del riesgo',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.origin}
          </Typography>
        )
      }),
      columnHelper.accessor('typeDevice', {
        header: 'Tipo de producto',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.typeDevice}
          </Typography>
        )
      }),
      columnHelper.accessor('productClass', {
        header: 'Clase',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.productClass}
          </Typography>
        )
      }),
      columnHelper.accessor('classification', {
        header: 'Clasificación',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {getProductClassificationLabel(row.original.classification)}
          </Typography>
        )
      }),
      columnHelper.accessor('status', {
        header: 'Estado',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.status}
          </Typography>
        )
      }),

      columnHelper.accessor('voltage', {
        header: 'Voltaje',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.voltage}
          </Typography>
        )
      }),
      columnHelper.accessor('power', {
        header: 'Potencia',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.power}
          </Typography>
        )
      }),
      columnHelper.accessor('frequency', {
        header: 'Frecuencia',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.frequency}
          </Typography>
        )
      }),
      columnHelper.accessor('amperage', {
        header: 'Amperaje',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.amperage}
          </Typography>
        )
      }),
      columnHelper.accessor('purchaseDate', {
        header: 'Fecha de compra',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.purchaseDate}
          </Typography>
        )
      }),
      columnHelper.accessor('bookValue', {
        header: 'Valor libro',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.bookValue}
          </Typography>
        )
      }),
      columnHelper.accessor('supplier', {
        header: 'Proveedor',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.supplier}
          </Typography>
        )
      }),
      columnHelper.accessor('warranty', {
        header: 'Garantía',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.warranty}
          </Typography>
        )
      }),
      columnHelper.accessor('warrantyStartDate', {
        header: 'Inicio garantía',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.warrantyStartDate}
          </Typography>
        )
      }),
      columnHelper.accessor('warrantyEndDate', {
        header: 'Fin garantía',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.warrantyEndDate}
          </Typography>
        )
      }),
      columnHelper.accessor('manual', {
        header: 'Manual',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.manual}
          </Typography>
        )
      }),
      columnHelper.accessor('periodicity', {
        header: 'Periodicidad',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.periodicity}
          </Typography>
        )
      }),
      columnHelper.accessor('placement', {
        header: 'Ubicación específica',
        cell: ({ row }) => (
          <Typography className='font-medium' color='text.primary'>
            {row.original.placement}
          </Typography>
        )
      }),
      columnHelper.accessor('action', {
        header: 'Acciones',
        cell: ({ row }) => (
          <div className='flex items-center'>


          {(userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL') || userMethods.isRole('ADMIN')) &&
            <Tooltip title='Lista de checkeo'>
            <IconButton
              onClick={() => {
                setRowSelection(row.original)
                setLoadFormCheck(true)
              }}
            >
              <i className='tabler-list text-textSecondary' />
            </IconButton>
            </Tooltip>
            }

            <Tooltip title='Hoja de vida'>
            <IconButton
              onClick={() => {
                localStorage.removeItem('productview')
                console.log('asignando p', row.original)

                localStorage.setItem('productview', JSON.stringify(row.original))
                setTimeout(() => {
                  router.push('/productos/view')
                }, 500)
              }}
            >
              <i className='tabler-eye text-textSecondary' />
            </IconButton>
            </Tooltip>
            {(userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL') || userMethods.isRole('ADMIN') || userMethods.isRole('USER')) ? (
              <Tooltip title='Editar'>
                <IconButton
                  onClick={() => {
                    console.log('row', row.original)
                    setRowSelection(row.original)
                    setLoadForm(true)
                  }}
                >
                  <i className='tabler-edit text-textSecondary' />
                </IconButton>
              </Tooltip>
            ) : null}
            {(userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL') || userMethods.isRole('ADMIN')) ? (
              <Tooltip title='Eliminar'>
                <IconButton onClick={() => deleteItem(row.original.id)}>
                  <i className='tabler-trash text-textSecondary' />
                </IconButton>
              </Tooltip>
            ) : null}
            {(userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL') || userMethods.isRole('ADMIN')) ? (
              <>

              <Tooltip title="Programación de mantenimiento">

                  <IconButton
                    onClick={() => {
                      setRowSelection(row.original)
                      setProgramacionModal(true)

                    }}
                  >

                    <i className='tabler-calendar text-textSecondary' />
                  </IconButton>
                  </Tooltip>


                 {row && row.original && (row.original.schedules?.length ?? 0) > 0 && <Tooltip title="Equipo programado">
                  <Badge variant='dot' color='success' className='ml-4'>
                    <i className='tabler-dot' />
                    </Badge>

                  </Tooltip>}
</>

            ):null}
          </div>
        ),
        enableHiding: false,
        enableColumnFilter: false,
        enableSorting: false
      })
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, filteredData]
  )

  useEffect(() => {
    console.log('data in table reload', tableData)
    setData(tableData)
  }, [tableData])

  const defaultVisibility = {
        productName: true,    // Nombre
        brand: true,         // Marca
        model: true,         // Modelo
        productCode: true,   // Serie
        licensePlate: false, // Placa
        location: false,     // Ubicación
        invimaRegister: false, // Invima
        origin: false,       // Clasificación del riesgo
        select: true,        // Checkbox column
        action: true,        // Action column
        productType: false,      // Tipo de producto
        productClass: false,     // Clase
        classification: false,    // Clasificación
        status: false,           // Estado

        voltage: false,          // Voltaje
        power: false,           // Potencia
        frequency: false,        // Frecuencia
        amperage: false,         // Amperaje
        purchaseDate: false,     // Fecha de compra
        bookValue: false,        // Valor libro
        supplier: false,         // Proveedor
        warranty: false,         // Garantía
        warrantyStartDate: false, // Inicio garantía
        warrantyEndDate: false,   // Fin garantía
        manual: false,           // Manual
        periodicity: false,      // Periodicidad
        placement: false         // Ubicación específica
      }

  const table = useReactTable({
    data: filteredData as ProductType[],
    columns,
    defaultColumn: { filterFn: (row, id, filter) => matchesProductFilter(row.getValue(id), filter, id === 'bookValue' ? 'number' : id.endsWith('Date') ? 'date' : 'text') },
    filterFns: {
      fuzzy: fuzzyFilter
    },
    state: {
      rowSelection,
      globalFilter,
      sorting: preferences.sorting,
      columnFilters: preferences.columnFilters,
      columnVisibility: { ...defaultVisibility, ...preferences.columnVisibility, select: true, action: true }
    },
    initialState: {
      pagination: {
        pageSize: 10
      },

    },
    onSortingChange: value => setPreferences(previous => ({ ...previous, sorting: typeof value === 'function' ? value(previous.sorting) : value })),
    onColumnFiltersChange: value => setPreferences(previous => ({ ...previous, columnFilters: (typeof value === 'function' ? value(previous.columnFilters) : value) as typeof previous.columnFilters })),
    onColumnVisibilityChange: value => setPreferences(previous => ({ ...previous, columnVisibility: typeof value === 'function' ? value({ ...defaultVisibility, ...previous.columnVisibility }) : value })),
    enableRowSelection: true, //enable row selection for all rows
    // enableRowSelection: row => row.original.age > 18, // or enable row selection conditionally per row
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

  useEffect(() => {
    console.log('columnas visibles ', table)
  }, [])

  if (!preferencesReady) return <Typography>Cargando configuración de la tabla...</Typography>

  return (
    <>
      <Card>
        <CardHeader title='Equipos' className='pbe-4' />
        <TableFilters setData={setFilteredData} tableData={data} status={preferences.status} customer={preferences.customer} onStatusChange={status => setPreferences(previous => ({ ...previous, status }))} onCustomerChange={customer => setPreferences(previous => ({ ...previous, customer }))} />
        <div className='flex justify-between flex-col items-start md:flex-row md:items-center p-6 border-bs gap-4'>
          <CustomTextField
            select
            value={table.getState().pagination.pageSize}
            onChange={e => table.setPageSize(Number(e.target.value))}
            className='max-sm:is-full sm:is-[70px]'
          >
            <MenuItem value='10'>10</MenuItem>
            <MenuItem value='25'>25</MenuItem>
            <MenuItem value='50'>50</MenuItem>
          </CustomTextField>

          <ProductColumnMenu table={table} />
          <Button onClick={() => setPreferences(clearProductFilters)}>Limpiar filtros</Button>

          <div className='flex flex-col sm:flex-row max-sm:is-full items-start sm:items-center gap-4'>
            <DebouncedInput
              value={globalFilter ?? ''}
              onChange={value => setGlobalFilter(String(value))}
              placeholder='Buscar'
              className='max-sm:is-full'
            />
            {/* <Button
              color='secondary'
              variant='tonal'
              startIcon={<i className='tabler-upload' />}
              className='max-sm:is-full'
            >
              Exportar
            </Button>

            <Button
              color='secondary'
              variant='tonal'
              startIcon={<i className='tabler-download' />}
              className='max-sm:is-full'
            >
              Importar
            </Button> */}

            {(userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL') || userMethods.isRole('ADMIN') || userMethods.isRole('USER')) && (
            <Button
              onClick={() => {
                setLoadForm(true)
                setRowSelection({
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
              }}
              variant='contained'
              startIcon={<i className='tabler-plus' />}
              className='max-sm:is-full'
            >
              Agregar producto
            </Button>
            )}
          </div>
        </div>
        <div className='overflow-x-auto'>
          <div className='px-1 border-b border-black'></div>

          <table className={tableStyles.table}>
            <thead>
              {table.getHeaderGroups().map(headerGroup => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map(header => (
                    <th key={header.id}>
                      {header.isPlaceholder ? null : (
                        <>
                          <div
                            className={classnames({
                              'flex items-center': header.column.getIsSorted(),
                              'cursor-pointer select-none': header.column.getCanSort()
                            })}
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {{
                              asc: <i className='tabler-chevron-up text-xl' />,
                              desc: <i className='tabler-chevron-down text-xl' />
                            }[header.column.getIsSorted() as 'asc' | 'desc'] ?? null}
                          </div>
                          {!['select', 'action'].includes(header.column.id) && <ProductColumnMenu table={table} column={header.column} />}
                        </>
                      )}
                    </th>
                  ))}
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
                  .map(row => {
                    return (
                      <tr key={row.id} className={classnames({ selected: row.getIsSelected() })}>
                        {row.getVisibleCells().map(cell => (
                          <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                        ))}
                      </tr>
                    )
                  })}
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
      {/* <AddProductDrawer
        open={addProductOpen}
        handleClose={() => setAddProductOpen(!addProductOpen)}
        productData={data}
        setData={setData}
      /> */}

      {loadForm && <ProductoForm
        open={loadForm}
        onClose={() => {
          setLoadForm(false)
          reload(true)

          setRowSelection({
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
        }}
        setOpen={() => setLoadForm(true)}
        rowSelect={rowSelection}
      />

    }

 {programacionModal && <ProgramacionMantenimiento
        open={programacionModal}
        onClose={() => setProgramacionModal(false)}
        onSuccess={() => reload(true)}
        rowSelect={rowSelection}
      />}

{errorDeleteItem && <ErrorDialog entitYName='Eliminar equipo' open={errorDeleteItem} error={errorDeleteItem} setOpen={setErrorDeleteItem} />}

    {loadFormCheck &&  <CheckListForm
        open={loadFormCheck}
        onClose={() => setLoadFormCheck(false)}
        setOpen={() => setLoadFormCheck(true)}
        rowSelect={rowSelection}
      />
    }
    </>
  )
}

export default ProductsListTable
