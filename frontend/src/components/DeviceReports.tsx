import React, { useState, useEffect, useCallback } from 'react';

import axios from 'axios';

import { Alert, Box, Button, Card, CardContent, CardHeader, Snackbar, Tooltip } from '@mui/material';
import { userMethods } from '@/utils/userMethods';
import ReportViewver from './ReportViewver';
import axiosInstance from '@/utils/axiosInterceptor';
import ConfirmationDialog from '@components/dialogs/ConfirmationDialog';

function DeviceReports({product_id, reportDocs, handleDeleteConfirm}:{product_id:any, reportDocs:any[], handleDeleteConfirm?: (document_name:string) => void}) {
  const [reportes, setReportes] = useState<any[]>([]);
  const [openReport, setOpenReport] = useState(false);
  const [rowSelect, setRowSelect] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ open: boolean; message: string; severity: 'success' | 'error' | 'warning' | 'info' }>({
    open: false,
    message: '',
    severity: 'info'
  });

  const verReporte = (reporte:any) => {
    setRowSelect(reporte)
    setOpenReport(true)
  }

  const eliminarReporte = async (item: any) => {
    if (!item) return;
    try {
      if (item.tipo === 'documento') {
        await axiosInstance.delete(`${process.env.NEXT_PUBLIC_API_URL}/document/id/${item.idSolicitud}`);
      } else {
        await axiosInstance.delete(`${process.env.NEXT_PUBLIC_API_URL}/reportes/${item.idSolicitud}`);
      }
      setFeedback({ open: true, message: 'Reporte eliminado exitosamente.', severity: 'success' });
      await fetchOptions();
    } catch (error: any) {
      console.error('Error eliminando reporte:', error);
      setFeedback({
        open: true,
        message: error?.response?.data?.message || 'No se pudo eliminar el reporte.',
        severity: 'error'
      });
    }
  }

  const convertirFecha = (mmddaa?: string): string => {
    if (!mmddaa || typeof mmddaa !== 'string') return '';
    const parts = mmddaa.split('-');
    if (parts.length !== 3) return mmddaa;
    const [mm, dd, aa] = parts;
    const yearNum = parseInt(aa, 10);
    if (Number.isNaN(yearNum)) return mmddaa;
    const yyyy = yearNum < 50 ? 2000 + yearNum : 1900 + yearNum;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }

  const fetchOptions = useCallback(async () => {
    if (!product_id) return;

    try {
      const token = localStorage.getItem('AuthToken')

      if (!token) {
        throw new Error('Token no disponible. Por favor, inicia sesión nuevamente.')
      }

      const [reportsRes, documentsRes] = await Promise.all([
        axios.get(`${process.env.NEXT_PUBLIC_API_URL}/solicitudes/finalizadas/${product_id}`, {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          }
        }),
        axios.get(`${process.env.NEXT_PUBLIC_API_URL}/document/list/${product_id}`, {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          }
        })
      ]);

      const items: any[] = [];

      if (Array.isArray(documentsRes.data)) {
        documentsRes.data.filter((d: any) => d.report === true).forEach((doc: any) => {
          items.push({
            idSolicitud: doc.id,
            color: '#004aadff',
            nombreTipoServicio: doc.tag?.trim() || doc.name,
            tag: doc.tag?.trim() || '',
            fileName: doc.name,
            fecha: convertirFecha(doc.date),
            tipo: 'documento'
          });
        });
      }

      if (Array.isArray(reportsRes.data)) {
        reportsRes.data.forEach((report: any) => {
          items.push({ ...report, tipo: 'reporte' });
        });
      }

      setReportes(items.sort((a, b) => {
        const fechaA = new Date(a.fecha).getTime() || 0;
        const fechaB = new Date(b.fecha).getTime() || 0;
        return fechaB - fechaA; // descendente
      }));
    } catch (error) {
      console.error('Error al obtener los datos:', error)
    }
  }, [product_id])

  useEffect(() => {
    fetchOptions()
  }, [fetchOptions]);

  useEffect(() => {
    fetchOptions();
  }, [reportDocs, fetchOptions]);

  return (
    <>
    <Card>
    <CardHeader title='Reportes de Mantenimiento y Calibración' />
    <CardContent>
      <Box display='flex' flexWrap='wrap' gap={1}>
      {reportes.map((reporte, index) => {
        const buttonLabel =
          reporte.tipo === 'documento'
            ? (reporte.tag || reporte.fecha || reporte.fileName)
            : reporte.fecha;
        const tooltipLabel =
          reporte.tipo === 'documento'
            ? (reporte.tag ? `${reporte.tag}${reporte.fecha ? ` (${reporte.fecha})` : ''}` : reporte.fileName)
            : reporte.nombreTipoServicio;

        return (
          <Box
            key={`${reporte.tipo}-${reporte.idSolicitud}-${index}`}
            display='flex'
            alignItems='center'
            gap={1}
            sx={{
              backgroundColor: reporte.color,
              padding: 1,
              borderRadius: 1
            }}
          >
            <Tooltip title={tooltipLabel || ''}>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  variant='outlined'
                  color="primary"
                  sx={{ backgroundColor: "white", minWidth: 100 }}
                  onClick={() =>
                    reporte.tipo === 'reporte'
                      ? verReporte(reporte)
                      : window.open(`${process.env.NEXT_PUBLIC_API_URL}/document/${encodeURIComponent(reporte.fileName || reporte.nombreTipoServicio)}`, '_blank')
                  }
                  startIcon={<i className='tabler-eye'></i>}
                >
                  {buttonLabel}
                </Button>

                {(userMethods.isRole('SUPERADMIN') || userMethods.isRole('ADMIN')) && (
                  <Button
                    variant='outlined'
                    sx={{ backgroundColor: "white" }}
                    onClick={() => {
                      setRowSelect(reporte)
                      setOpen(true)
                    }}
                  >
                    <i className='tabler-trash' />
                  </Button>
                )}
              </Box>
            </Tooltip>
          </Box>
        );
      })}
      </Box>
    </CardContent>
    </Card>
    <ConfirmationDialog
      open={open}
      setOpen={(p: any) => setOpen(p)}
      entitYName='Reporte'
      onConfirmation={() => {
        eliminarReporte(rowSelect)
        setOpen(false)
      }}
      name={rowSelect?.tag || rowSelect?.nombreTipoServicio || rowSelect?.fileName || ''}
    />
    {openReport && <ReportViewver
      open={openReport}
      onClose={() => setOpenReport(false)}
      rowSelect={rowSelect}
    />}
    <Snackbar
      open={feedback.open}
      autoHideDuration={4000}
      onClose={() => setFeedback(prev => ({ ...prev, open: false }))}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert
        onClose={() => setFeedback(prev => ({ ...prev, open: false }))}
        severity={feedback.severity}
        variant='filled'
        sx={{ width: '100%' }}
      >
        {feedback.message}
      </Alert>
    </Snackbar>
    </>
  );
}

export default DeviceReports;
