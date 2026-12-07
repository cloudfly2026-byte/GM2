# Productos GM2: plan de implementación

Fecha: 2026-12-07. Rama: `desarrollo`.

## Alcance

Refactorizar la tabla de productos con menú por columna, etiquetas consistentes, filtros persistentes y ordenamiento. Importar productos desde plantilla Excel o Excel personalizado mediante mapeo, validación y corrección previa. Exportar la consulta completa a Excel respetando filtros, orden y columnas visibles. La migración desde el software anterior no forma parte de este desarrollo.

## Secuencia y arquitectura

1. Definir un catálogo de campos compartido por tabla, filtros, plantilla, mapeador y exportador. Separar valores almacenados y etiquetas de catálogos.
2. Refactorizar los controles de tabla sobre TanStack Table. Aplicar filtros y orden antes de paginar; separar selección de filas del producto abierto en un diálogo.
3. Persistir búsqueda, filtros, orden y visibilidad por usuario y navegador. Recuperar configuraciones de forma segura y versionada.
4. Generar Excel con todos los resultados filtrados, no únicamente la página actual. Excluir acciones y casillas; conservar series como texto.
5. Implementar endpoints de validación sin escritura y procesamiento confirmado. Comprobar permisos y cliente de destino en servidor.
6. Implementar lectura de Excel, selección de hoja, plantilla descargable y mapeador con campos obligatorios y columnas ignoradas.
7. Construir diálogo de previsualización editable: corregir, excluir, revalidar, confirmar y mostrar resultados por fila.
8. Integrar pruebas de permisos, transacciones, reintentos y regresión del módulo existente.

## Criterios de aceptación

| ID | Área | Comportamiento verificable |
|---|---|---|
| CA01 | Etiquetas | Tabla, filtros, selector, plantilla y exportación usan etiquetas coherentes con formulario y hoja de vida; los catálogos muestran nombres legibles. |
| CA02 | Columnas | Mostrar u ocultar columnas de datos individualmente o todas; acciones y casillas no se exportan. |
| CA03 | Orden | Textos, números y fechas se ordenan ascendente o descendentemente sobre la consulta completa antes de paginar. |
| CA04 | Filtros | Combinar filtros de columna, búsqueda, cliente y estado; informar cuando no existan coincidencias. |
| CA05 | Persistencia | Recuperar filtros, búsqueda, orden y columnas al recargar o regresar, aislados por usuario y navegador. |
| CA06 | Limpieza | Limpiar filtros actualiza la persistencia; no reaparecen tras recargar. Una configuración inválida no bloquea la tabla. |
| CA07 | Exportación | Excel contiene todos los resultados filtrados y ordenados con las columnas visibles, aunque ocupen varias páginas. |
| CA08 | Integridad | Preservar acentos, fechas, números y ceros iniciales de series y placas; no interpretar texto de productos como fórmulas. |
| CA09 | Plantilla | Descargar, completar y cargar XLSX con instrucciones, campos obligatorios y valores permitidos. |
| CA10 | Mapeo | Elegir hoja y asignar columnas; impedir continuar con campos obligatorios sin asignar o asignaciones duplicadas. |
| CA11 | Previsualización | Mostrar número de fila de origen, valores interpretados, estado y errores por campo. |
| CA12 | Validación | Servidor valida datos, formatos, fechas, catálogos, cliente, contrato y permisos sin escribir productos. |
| CA13 | Corrección | Editar, excluir y revalidar filas; cualquier cambio invalida la validación previa afectada. |
| CA14 | Duplicados | Detectar coincidencias en archivo y base según regla acordada; no sobrescribir registros silenciosamente. |
| CA15 | Confirmación | No guardar sin confirmación; revalidar en servidor y rechazar filas con errores bloqueantes. |
| CA16 | Transacciones | Cada fila guarda producto y relaciones completos o se revierte; el resumen distingue fallos parciales. |
| CA17 | Reintentos | Doble clic o reintento de la misma operación no duplica productos. |
| CA18 | Resultados | Resumen de creados, excluidos y rechazados con motivos; refrescar listado tras importar. |
| CA19 | Permisos | ADMIN y USER no importan para clientes ajenos ni exportan datos ajenos manipulando peticiones. |
| CA20 | Regresión | Mantener hoja de vida, edición, eliminación y programación con sus permisos existentes. |

## Desarrollo en TDD

Para cada bloque: escribir pruebas de comportamiento, ejecutarlas y observar fallo por funcionalidad ausente (rojo), implementar lo necesario (verde), refactorizar y repetir las pruebas pertinentes. No sustituir pruebas funcionales por verificaciones que solo reproduzcan la implementación.

- Pruebas unitarias: filtros, orden, normalización, etiquetas, mapeo y configuración persistida.
- Pruebas de archivos: leer el XLSX exportado para comprobar columnas, filas, valores y tipos; usar muestras de plantilla y Excel propio.
- Backend: validación sin escrituras, permisos de cliente, relaciones, duplicados, revalidación y transacción por fila.
- Integración: cargar, mapear, validar, corregir, confirmar y verificar el resultado; probar reintentos y errores parciales.
- Regresión: probar las funciones existentes del módulo y los roles autorizados.

## Decisiones pendientes antes del bloque correspondiente

- Definir identidad de duplicados con muestras reales. La serie sola no es suficiente: existen valores como NO APLICA.
- Fijar límites de bytes, filas y hojas, y mensajes de rechazo.
- Confirmar formatos de fechas admitidos; rechazar fechas ambiguas en vez de convertirlas silenciosamente.
- Seleccionar librería XLSX compatible con el proyecto y revisar documentación oficial y mantenimiento antes de incorporarla.
- Verificar contratos requeridos por el alta actual y alcance real de clientes por rol en servidor.

## Entrega

Cambios únicamente en `desarrollo`, organizados por bloque. Documentar pruebas ejecutadas, resultados, límites y pendientes. No desplegar ni modificar `main` como parte de la implementación local.
