# Seguimiento: productos GM2

Plan: [PLAN_IMPLEMENTACION.md](PLAN_IMPLEMENTACION.md). Rama: `desarrollo`.

## Preparación

- [x] Confirmar rama desarrollo y árbol limpio antes del inicio.
- [x] Inspeccionar tabla, filtros, modelos y permisos actuales.
- [x] Documentar alcance, criterios de aceptación y estrategia TDD.
- [x] Revisar infraestructura de pruebas y establecer comando reproducible: `cd frontend && npm run test:products`.

## 1. Campos y consulta (CA01-CA04)

- [x] ROJO: pruebas de etiquetas, catálogos, filtros y tipos de datos (`tests/productFields.test.ts`).
- [x] VERDE: catálogo compartido (`src/utils/productFields.ts`) y funciones de consulta/ordenamiento.
- [x] Refactorizar menú por columna (alineado a la derecha del encabezado, sin botón superior duplicado), visibilidad y ordenamiento.
- [x] Separar selección de filas (`rowSelection`) del producto abierto en diálogo (`activeProduct`).

## 2. Persistencia (CA05-CA06)

- [x] ROJO: restauración, limpieza, aislamiento e información inválida.
- [x] VERDE: configuración versionada por usuario y navegador.
- [x] Integrar filtros generales y de columna; verificación de recarga lista en `ProductsListTable.tsx`.

## 3. Exportación (CA07-CA08)

- [x] Revisar librería XLSX y fijar dependencia (`exceljs`).
- [x] ROJO: exportar varias páginas, filtros, orden y columnas visibles (`tests/productExport.test.ts`).
- [x] ROJO: series con ceros, fechas, acentos y texto que parece fórmula.
- [x] VERDE: botón Exportar consulta y generación de archivo (`src/utils/productExport.ts`).

## 4. Backend de importación (CA12, CA14-CA19)

- [x] Resolver regla de duplicados (`Cliente+Serie`, fallback `Cliente+Placa` si serie es `NO APLICA`/`N/A`/`NT`/`S/N`) y límites de carga (`10 MB`, `1.000` filas, `10` hojas, fechas `YYYY-MM-DD` y `DD/MM/YYYY`).
- [x] ROJO: validación sin escrituras y permisos por cliente (`ProductImportServiceTest`).
- [x] VERDE: endpoint de validación (`POST /products/import/validate`) y errores por fila/campo.
- [x] ROJO: confirmación, revalidación, transacciones por fila y reintentos idempotentes.
- [x] VERDE: procesamiento (`POST /products/import/commit`) y resumen de resultados (`20/20` tests backend pasando).

## 5. Plantilla y asistente de importación (CA09-CA13, CA18, CA21-CA27)

- [x] ROJO: lectura de plantilla y Excel propio, hojas, mapeo y campos faltantes (`tests/productImport.test.ts`).
- [x] VERDE: plantilla descargable (`buildProductsImportTemplateWorkbook`) y relación de columnas (`src/utils/productImport.ts`).
- [x] ROJO: corregir/excluir invalida resultados anteriores.
- [x] ROJO: navegación de tres pasos conserva ediciones y selección.
- [x] VERDE: «Sube tu archivo», «Revisa tus productos» y «Confirma la importación» con Atrás/Continuar (`ImportProductsDialog.tsx`).
- [x] ROJO: sugerencias de columnas con ejemplos, confirmación y asignaciones incompletas.
- [x] VERDE: sección «Relaciona las columnas de tu archivo» para Excel propio.
- [x] ROJO: errores por celda, editores por tipo y «Mostrar solo errores» conservan filas de origen.
- [x] VERDE: tabla editable con texto, número, calendario y catálogos.
- [x] ROJO: corrección común solo afecta filas seleccionadas y respeta permisos.
- [x] VERDE: selección múltiple, revisión de cantidad/valor y aplicación de corrección común.
- [x] ROJO: reincorporar filas y respuestas de validación antiguas no habilitan confirmación incorrecta.
- [x] VERDE: excluir/reincorporar, «Validar cambios» y control de versión de datos.
- [x] ROJO: cambiar archivo/hoja/asignaciones advierte antes de perder correcciones.
- [x] VERDE: protección del trabajo al cambiar origen o asignaciones.
- [x] ROJO: contadores, importación parcial explícita y botón con cantidad exacta; cero válidas bloquea importar.
- [x] VERDE: resumen, «Importar N productos», resultados por fila y «Ver productos».

## 6. Verificación y entrega (CA01-CA27)

- [x] Publicar primera versión de tabla en la rama remota desarrollo para prueba autorizada.
- [x] Verificar builds de frontend y backend en GitHub Actions: ambos correctos.
- [x] Resolver fallo de copia al VPS: ruta de desarrollo corregida a `/gm2dev` con verificación de archivos persistentes y contenedores `:dev` actualizados.
- [x] Verificar tabla publicada en `https://gm2dev.equibiomedic.co/productos/list` antes de continuar con importación/exportación.

- [ ] Ejecutar flujo completo con ADMIN, USER y roles globales.
- [ ] Probar archivos vacíos, inválidos, excedidos, duplicados y errores parciales.
- [ ] Ejecutar pruebas de regresión y comprobaciones de compilación.
- [ ] Revisar diff y documentar resultados y límites.
- [ ] Organizar commits solo en desarrollo.

## Problemas reportados (problemas gm2.xlsx)

- [x] No carga la imagen en hoja de vida (2bcc5c56).
- [x] No borra reportes ADMIN/SUPERADMIN (499382e1).
- [x] No cambia etiqueta en reportes (499382e1).
- [x] No carga los archivos (499382e1).
- [x] USER no puede crear, editar, exportar ni importar equipos (69f644ec).
- [x] Subir archivos Excel o Word (499382e1).
- [x] Filtro con varios ítems (93178525).
- [x] SUPERADMIN y BIOMEDICAL ven la columna Cliente; se mantiene reordenar columnas arrastrando.
## Registro de ejecución

- 2026-12-07: asistencia con IA registrada como mejora futura, fuera de alcance. Despliegue de prueba bloqueado al crear la carpeta de destino durante SCP; no se actualizaron contenedores en esta ejecución.

- 2026-12-07: documentación creada; implementación de funcionalidades pendiente. Inicio por pruebas de filtros y consulta.
- 2026-12-07: primer ciclo TDD de filtros: prueba fallida por módulo ausente; implementación de comparación textual, catálogo, números y fechas. Pendiente conectar a la tabla y completar pruebas de etiquetas, persistencia e importación.
- 2026-12-07: segundo ciclo TDD completado para persistencia. Nueve pruebas pasan con `npm run test:products`. Se integraron búsqueda, filtros generales y de columna, orden y visibilidad; menú de columnas con etiquetas del encabezado y limpieza. Pendiente verificación interactiva, catálogos legibles, exportación e importación. No se considera completado CA01-CA20.
- 2026-12-07: usuario aprobó el importador como asistente de tres pasos, edición directa por celda, corrección común de filas seleccionadas y revalidación. Plan ampliado con CA21-CA27 y tareas TDD; funcionalidad todavía pendiente de implementar.
