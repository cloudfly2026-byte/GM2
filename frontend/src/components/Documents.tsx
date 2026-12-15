import React, { useEffect, useRef, useState } from 'react';

import { useRouter } from 'next/navigation';

import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  Chip,
  Grid,
  Snackbar,
  TextField,
  Typography,
} from '@mui/material';

import axios from 'axios';
import dotenv from "dotenv";

import ConfirmationDialog from './dialogs/ConfirmationDialog';
import { userMethods } from '@/utils/userMethods';

interface DocumentsProps {
  product_id: any;
  reportDocs: (data: any[]) => void;
  toDelete: string | null;
  clearToDelete?: () => void;
}

const Documents: React.FC<DocumentsProps> = ({ product_id,reportDocs, toDelete, clearToDelete }) => {
  const [file, setFile] = useState<File | null>(null);
  const [tag, setTag] = useState<string>('');
  const [isReport, setIsReport] = useState<boolean>(false);
  const [documents, setDocuments] = useState<any[]>([]);
  const [reportDocuments, setReportDocuments] = useState<any[]>([]);
  const [normalDocuments, setNormalDocuments] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [selectedDocToDelete, setSelectedDocToDelete] = useState<{ id?: number; name: string; tag?: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [canMarkAsReport, setCanMarkAsReport] = useState(false);
  const [feedback, setFeedback] = useState<{ open: boolean; message: string; severity: 'success' | 'error' | 'warning' | 'info' }>({
    open: false,
    message: '',
    severity: 'info'
  });

  const [canDelete, setCanDelete] = useState(false);

  const router = useRouter();

  useEffect(() => {
    // Cualquier rol existente puede eliminar documentos menos 'USER' (por ejemplo SUPERADMIN, ADMIN, BIOMEDICAL)
    const hasAuthorizedRole = Boolean(
      userMethods.isRole('SUPERADMIN') ||
      userMethods.isRole('ADMIN') ||
      userMethods.isRole('BIOMEDICAL')
    );
    setCanDelete(hasAuthorizedRole);
  }, []);

  // Función para separar documentos en reportes y no reportes
  const separateDocuments = (docs: any[]) => {
    if (!Array.isArray(docs)) {
      console.error('separateDocuments recibió datos inválidos:', docs);
      return;
    }
    console.log('Separando documentos:', docs);
    
    const reports = docs.filter(doc => {
      console.log('Documento siendo evaluado:', doc, 'report value:', doc.report);
      return doc.report === true;
    });

    const normal = docs.filter(doc => doc.report === false);
    
    console.log('Reportes encontrados:', reports.length, 'documentos');
    console.log('Documentos normales:', normal.length, 'documentos');
    
    setReportDocuments(reports);
    setNormalDocuments(normal);
    reportDocs(docs);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      setFile(event.target.files[0]);
    }
  };



  useEffect(() => {
    if(toDelete){
      handleDeleteConfirm(toDelete)
      // limpiar el disparador: sin esto, repetir el mismo borrado no reaccionaba
      clearToDelete?.()
    }
  }, [toDelete]);

  useEffect(() => {
    const fetchOptions = async () => {
      console.log('fetchOptions')

      try {
        const token = localStorage.getItem('AuthToken')

        if (!token) {
          throw new Error('Token no disponible. Por favor, inicia sesión nuevamente.')
        }

        const [documentsRes] = await Promise.all([
          axios.get(`${process.env.NEXT_PUBLIC_API_URL}/document/list/${product_id}`, {
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            }
          })
        ])

        console.log('Documentos recibidos del backend:', documentsRes.data);
        
        setDocuments(documentsRes.data);
        separateDocuments(documentsRes.data);

        return true
      } catch (error) {
        console.error('Error al obtener datos:', error)
      }
    }

    if (!product_id) return;
    fetchOptions()

  }, [product_id])

  const handleUpload = async () => {
    if (!file) {
      setFeedback({ open: true, message: 'Por favor, selecciona un archivo.', severity: 'warning' });
      return;
    }

    const formData = new FormData();
    
    console.log('Preparando datos para enviar:', {
      file: file.name,
      tag,
      isReport,
      product_id
    });

    formData.append('file', file);
    formData.append('tag', tag);
    formData.append('report', isReport.toString());
    formData.append('product_id', String(product_id));
    
    // Debug para ver qué se está enviando
    console.log('Enviando al backend:', {
      file: file,
      tag: tag,
      report: isReport,
      product_id: product_id
    });

    try {

      const token = localStorage.getItem('AuthToken')

      console.log('token ', token)

      if (!token) {
        throw new Error('Token no disponible. Por favor, inicia sesión nuevamente.')
      }

      const method = 'post'; // Crear documento
      const apiUrl = `${process.env.NEXT_PUBLIC_API_URL}/document`; // Ruta de la API

      const response = await axios({
        method: method,
        url: apiUrl,
        data: formData,
        headers: {
          'Content-Type': 'multipart/form-data',
          Authorization: `Bearer ${token}`
        }
      });

      console.log('Respuesta del backend:', response.data);
      console.log('Valor de report enviado:', formData.get('report'));

      setFeedback({ open: true, message: 'Archivo cargado exitosamente', severity: 'success' });

      setDocuments(response.data);
      separateDocuments(response.data);

      // Resetear el estado después de la carga
      setFile(null);
      setTag('');
      setIsReport(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (error: any) {
      console.error('Error al cargar el archivo:', error);
      setFeedback({
        open: true,
        message: error?.response?.data?.message || 'Hubo un error al cargar el archivo.',
        severity: 'error'
      });
    }
  };

  const handleDeleteConfirm = async (documentItem: string | { id?: number; name: string; tag?: string }) => {
    if (!canDelete) {
      setFeedback({ open: true, message: 'No tienes permisos para eliminar documentos.', severity: 'warning' });
      return;
    }
    if (typeof documentItem === 'string') {
      setSelectedDocToDelete({ name: documentItem });
      setName(documentItem);
    } else {
      setSelectedDocToDelete(documentItem);
      setName(documentItem.tag || documentItem.name);
    }
    setOpen(true);
  }

  const handleDelete = async (document_name: string) => {
    if (!canDelete) {
      setFeedback({ open: true, message: 'No tienes permisos para eliminar documentos.', severity: 'warning' });
      return;
    }
    const target = selectedDocToDelete;
    const docToDelete = target?.name || document_name || name;

    if (docToDelete || target?.id != null) {
      try {
        const token = localStorage.getItem('AuthToken');

        if (!token) {
          throw new Error('Token no disponible. Por favor, inicia sesión nuevamente.');
        }

        const apiUrl =
          target?.id != null
            ? `${process.env.NEXT_PUBLIC_API_URL}/document/id/${target.id}`
            : `${process.env.NEXT_PUBLIC_API_URL}/document/${encodeURIComponent(docToDelete)}`;

        await axios.delete(apiUrl, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        // Refrescar lista tanto de documentos normales como de reportes fuera del actualizador
        const next =
          target?.id != null
            ? documents.filter((doc) => doc.id !== target.id)
            : documents.filter((doc) => doc.name !== docToDelete);
        setDocuments(next);
        separateDocuments(next);

        setFeedback({ open: true, message: 'Documento eliminado exitosamente', severity: 'success' });
        setSelectedDocToDelete(null);
        setOpen(false);
      } catch (error) {
        console.error('Error al eliminar el documento:', error);
        setFeedback({ open: true, message: 'No se pudo eliminar el documento. Inténtalo de nuevo.', severity: 'error' });
        setOpen(false);
      }
    }
  }

  return (
    <>
      {/* Card para subir documentos */}
      <Card>
        <CardHeader title="Agregar Documentos" />
        <CardContent>
          <Box display="flex" alignItems="center" sx={{ mb: 2 }}>
            {/* Input para cargar archivos */}
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileChange}
              className="btn"
              style={{ marginRight: '16px' }}
            />

            {/* Campo de etiqueta */}
            <TextField
              placeholder="Etiqueta"
              size="small"
              sx={{ flexGrow: 1, mr: 2 }}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
            />

            {/* Checkbox para reporte */}
            <Checkbox
              checked={isReport}
              onChange={(e) => setIsReport(e.target.checked)}
            />
            <Typography variant="body2" sx={{ mr: 2 }}>
              Reporte
            </Typography>

            {/* Botón para cargar */}
            <Button
              variant="contained"
              color="primary"
              onClick={handleUpload}
              disabled={!file || !tag}
            >
              Cargar
            </Button>
          </Box>
        </CardContent>
      </Card>

      {/* Card para reportes
      <Card sx={{ mb: 4, mt:4 }}>
        <CardHeader title="Documentos de Reporte" />
        <CardContent>
          <Grid container spacing={2}>
            {reportDocuments.map((document) => (
              <Grid item xs={3} key={document.id}>
                
                <Chip
                  label={document.tag}
                  color='success'
                  variant='tonal'
                  onClick={() => {
                    window.open(`${process.env.NEXT_PUBLIC_API_URL}/document/${document.name}`, '_blank');
                  }}
                  onDelete={() => (userMethods.isRole('SUPERADMIN') || userMethods.isRole('BIOMEDICAL') || userMethods.isRole('ADMIN')) ? handleDeleteConfirm(document.name) : null }
                  deleteIcon={<i className='tabler-trash-x' />}
                  title={document.name}
                />
              </Grid>
            ))}
            {reportDocuments.length === 0 && (
              <Grid item xs={12}>
                <Typography variant="body2" color="textSecondary">
                  No hay reportes disponibles
                </Typography>
              </Grid>
            )}
          </Grid>
        </CardContent>
      </Card> */}

      {/* Card para documentos normales */}
      <Card>
        <CardHeader title="Documentos" />
        <CardContent>
          <Grid container spacing={2}>
            {normalDocuments.map((document) => (
              <Grid item xs={3} key={document.id}>
                <Chip
                  label={document.tag}
                  color='primary'
                  variant='tonal'
                  onClick={() => {
                    window.open(`${process.env.NEXT_PUBLIC_API_URL}/document/${encodeURIComponent(document.name)}`, '_blank');
                  }}
                  onDelete={canDelete ? () => handleDeleteConfirm({ id: document.id, name: document.name, tag: document.tag }) : undefined}
                  deleteIcon={canDelete ? <i className='tabler-trash-x' /> : undefined}
                  title={document.name}
                />
              </Grid>
            ))}
            {normalDocuments.length === 0 && (
              <Grid item xs={12}>
                <Typography variant="body2" color="textSecondary">
                  No hay documentos disponibles
                </Typography>
              </Grid>
            )}
          </Grid>
        </CardContent>
      </Card>
      <ConfirmationDialog
        entitYName='Documento'
        open={open}
        setOpen={setOpen}
        name={name}
        onConfirmation={(dv:string) => {
          console.log('Documento eliminado desde c',dv)
          handleDelete(dv)
        }}
      />
      <Snackbar
        open={feedback.open}
        autoHideDuration={4000}
        onClose={() => setFeedback((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setFeedback((prev) => ({ ...prev, open: false }))}
          severity={feedback.severity}
          variant="filled"
          sx={{ width: '100%' }}
        >
          {feedback.message}
        </Alert>
      </Snackbar>
    </>
  );
};

export default Documents;
