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
7. Construir un asistente de tres pasos en un diálogo amplio: subir archivo, revisar y corregir productos, confirmar importación. Mostrar el resultado al finalizar.
8. Integrar pruebas de permisos, transacciones, reintentos y regresión del módulo existente.

## Experiencia del importador aprobada

El asistente muestra tres pasos con avance visible y botones «Atrás» y «Continuar». Usar lenguaje de usuario, sin términos técnicos como «mapeador» en la interfaz.

### 1. Sube tu archivo

- Arrastrar o seleccionar un Excel y ofrecer «Descargar plantilla».
- Elegir hoja cuando exista más de una; mostrar el archivo y la hoja seleccionados.
- Reconocer las columnas de la plantilla oficial automáticamente.

### 2. Revisa tus productos

- Para Excel propio, mostrar primero «Relaciona las columnas de tu archivo», con coincidencias sugeridas y ejemplos de valores para confirmar o cambiar cada asignación. Esto es una sección del paso de revisión, no un cuarto paso obligatorio.
- Mostrar una tabla editable con número de fila original, valores y estado. Resaltar celdas con errores y explicar el motivo junto a cada campo, sin depender únicamente del color.
- Al pulsar una celda, ofrecer texto, número, calendario o lista de opciones según el tipo de campo. Las listas muestran valores válidos del catálogo de GM2.
- Incluir «Mostrar solo errores», contadores de filas listas, pendientes y excluidas, y acceso a todas las filas aunque exista paginación.
- Permitir seleccionar varias filas y aplicar una corrección común a un campo, por ejemplo el cliente. Mostrar el número de filas y el valor que se aplicará antes de confirmar; afectar solamente la selección explícita, no todas las filas filtradas. Respetar los permisos de cliente en servidor.
- Permitir excluir y reincorporar filas sin modificar el Excel original. Las filas reincorporadas deben validarse antes de importarlas.
- «Validar cambios» revalida los datos y actualiza los errores. Una respuesta de validación anterior no debe reemplazar el estado de una edición posterior.
- Permitir volver a relacionar columnas. Si cambiar el archivo, la hoja o las asignaciones reemplazará correcciones manuales, avisar antes de descartarlas. Volver entre pasos sin cambiar esos elementos conserva el trabajo de la sesión.

### 3. Confirma la importación

- Mostrar un resumen explícito, por ejemplo «48 productos listos · 2 con errores», y las filas excluidas por separado.
- El botón indica la cantidad exacta: «Importar 48 productos». Si hay filas con errores, indicar que no se importarán y permitir volver a corregirlas. No permitir confirmar cuando no haya filas válidas o existan cambios sin validar.
- El backend revalida las filas confirmadas antes de guardar. La confirmación cubre solo esa selección y esa versión de datos.
- Al finalizar mostrar creados y rechazados con sus motivos y el botón «Ver productos». No reportar éxito para registros que fallaron.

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
| CA21 | Asistente | Tres pasos visibles: subir, revisar, confirmar; navegación Atrás/Continuar conserva el trabajo dentro de la sesión. |
| CA22 | Asignación intuitiva | Excel propio ofrece coincidencias sugeridas con ejemplos bajo «Relaciona las columnas de tu archivo»; usuario confirma o cambia las asignaciones. |
| CA23 | Edición de errores | Celdas con errores muestran motivo y editor según el tipo de dato; «Mostrar solo errores» permite localizar pendientes sin perder el número de fila original. |
| CA24 | Corrección común | Aplicar un valor a varias filas afecta únicamente las seleccionadas, previa confirmación de cantidad y valor, y respeta permisos de cliente. |
| CA25 | Revalidación | Editar, cambiar asignaciones o reincorporar filas exige revalidar; respuestas antiguas no habilitan la confirmación de datos modificados. |
| CA26 | Importación parcial explícita | Contadores y botón reflejan exactamente las filas válidas confirmadas; pendientes y excluidas quedan identificadas. Sin válidas no se puede importar. |
| CA27 | Protección del trabajo | Excluir no altera el archivo original; cambiar archivo, hoja o asignaciones advierte antes de reemplazar correcciones. El resultado ofrece «Ver productos». |

## Desarrollo en TDD

Para cada bloque: escribir pruebas de comportamiento, ejecutarlas y observar fallo por funcionalidad ausente (rojo), implementar lo necesario (verde), refactorizar y repetir las pruebas pertinentes. No sustituir pruebas funcionales por verificaciones que solo reproduzcan la implementación.

- Pruebas unitarias: filtros, orden, normalización, etiquetas, mapeo y configuración persistida.
- Pruebas de archivos: leer el XLSX exportado para comprobar columnas, filas, valores y tipos; usar muestras de plantilla y Excel propio.
- Backend: validación sin escrituras, permisos de cliente, relaciones, duplicados, revalidación y transacción por fila.
- Integración: cargar, mapear, validar, corregir, confirmar y verificar el resultado; probar reintentos y errores parciales.
- Asistente: probar navegación sin pérdida de ediciones, validaciones fuera de orden, filtros de errores, reincorporación, corrección común solo sobre selección explícita y confirmación con contadores exactos.
- Regresión: probar las funciones existentes del módulo y los roles autorizados.

## Decisiones pendientes antes del bloque correspondiente

- Definir identidad de duplicados con muestras reales. La serie sola no es suficiente: existen valores como NO APLICA.
- Fijar límites de bytes, filas y hojas, y mensajes de rechazo.
- Confirmar formatos de fechas admitidos; rechazar fechas ambiguas en vez de convertirlas silenciosamente.
- Seleccionar librería XLSX compatible con el proyecto y revisar documentación oficial y mantenimiento antes de incorporarla.
- Verificar contratos requeridos por el alta actual y alcance real de clientes por rol en servidor.

## Entrega

## Mejora futura: asistencia con IA

Fuera del alcance actual. Posibles ayudas: sugerir relaciones entre columnas, equivalencias de catálogos y posibles inconsistencias o duplicados. Toda propuesta deberá mostrar valor original, sugerencia y motivo, y requerir confirmación del usuario. Las validaciones obligatorias y permisos seguirán en backend. No implementar esta asistencia durante el desarrollo aprobado.

## Estado de despliegue de prueba

El 2026-12-07 se publicaron los cambios iniciales de tabla en `desarrollo`. Tras corregir la ruta de desarrollo hacia `/gm2dev` y verificar la copia de archivos persistentes (`documents` 5/5, `uploads` 9/9, `firmas` 10/10, `firma_soporte` 2/2), GitHub Actions completó los builds y actualizó los contenedores `:dev` en el VPS. Se confirmó `https://gm2dev.equibiomedic.co/productos/list` operativo en producción aislada de desarrollo, sin modificar `main`.

Cambios únicamente en `desarrollo`, organizados por bloque. Documentar pruebas ejecutadas, resultados, límites y pendientes. El usuario autorizó el despliegue y las pruebas en desarrollo; comprobar GitHub Actions y el entorno antes de continuar con nuevas funcionalidades. No modificar ni desplegar `main`.
