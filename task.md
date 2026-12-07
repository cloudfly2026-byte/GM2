# Seguimiento: productos GM2

Plan: [PLAN_IMPLEMENTACION.md](PLAN_IMPLEMENTACION.md). Rama: `desarrollo`.

## Preparación

- [x] Confirmar rama desarrollo y árbol limpio antes del inicio.
- [x] Inspeccionar tabla, filtros, modelos y permisos actuales.
- [x] Documentar alcance, criterios de aceptación y estrategia TDD.
- [x] Revisar infraestructura de pruebas y establecer comando reproducible: `cd frontend && npm run test:products`.

## 1. Campos y consulta (CA01-CA04)

- [ ] ROJO: pruebas de etiquetas, catálogos, filtros y tipos de datos.
- [ ] VERDE: catálogo compartido y funciones de consulta.
- [ ] Refactorizar menú por columna, visibilidad y ordenamiento.
- [ ] Separar selección de filas del producto abierto.

## 2. Persistencia (CA05-CA06)

- [x] ROJO: restauración, limpieza, aislamiento e información inválida.
- [x] VERDE: configuración versionada por usuario y navegador.
- [ ] Integrar filtros generales y de columna; verificar recarga.

## 3. Exportación (CA07-CA08)

- [ ] Revisar librería XLSX y fijar dependencia.
- [ ] ROJO: exportar varias páginas, filtros, orden y columnas visibles.
- [ ] ROJO: series con ceros, fechas, acentos y texto que parece fórmula.
- [ ] VERDE: botón Exportar consulta y generación de archivo.

## 4. Backend de importación (CA12, CA14-CA19)

- [ ] Resolver regla de duplicados y límites de carga.
- [ ] ROJO: validación sin escrituras y permisos por cliente.
- [ ] VERDE: endpoint de validación y errores por fila/campo.
- [ ] ROJO: confirmación, revalidación, transacciones y reintentos.
- [ ] VERDE: procesamiento y resumen de resultados.

## 5. Plantilla y diálogo (CA09-CA13, CA18)

- [ ] ROJO: lectura de plantilla y Excel propio, hojas, mapeo y campos faltantes.
- [ ] VERDE: plantilla descargable y mapeador.
- [ ] ROJO: corregir/excluir invalida resultados anteriores.
- [ ] VERDE: diálogo editable, validación, confirmación y resultado.

## 6. Verificación y entrega (CA01-CA20)

- [ ] Ejecutar flujo completo con ADMIN, USER y roles globales.
- [ ] Probar archivos vacíos, inválidos, excedidos, duplicados y errores parciales.
- [ ] Ejecutar pruebas de regresión y comprobaciones de compilación.
- [ ] Revisar diff y documentar resultados y límites.
- [ ] Organizar commits solo en desarrollo.

## Registro de ejecución

- 2026-12-07: documentación creada; implementación de funcionalidades pendiente. Inicio por pruebas de filtros y consulta.
- 2026-12-07: primer ciclo TDD de filtros: prueba fallida por módulo ausente; implementación de comparación textual, catálogo, números y fechas. Pendiente conectar a la tabla y completar pruebas de etiquetas, persistencia e importación.
- 2026-12-07: segundo ciclo TDD completado para persistencia. Nueve pruebas pasan con `npm run test:products`. Se integraron búsqueda, filtros generales y de columna, orden y visibilidad; menú de columnas con etiquetas del encabezado y limpieza. Pendiente verificación interactiva, catálogos legibles, exportación e importación. No se considera completado CA01-CA20.
