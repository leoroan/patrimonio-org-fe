# Plan de Implementación: Comprobantes PDF a Demanda y Simplificación de Entregas / Devoluciones

## 1. Diagnóstico Técnico (Evidencia de Frontend + Backend)

A partir del análisis de los modelos y servicios del backend (`Asignacion`, `MovimientoBien`, `Remito`, `AsignacionService`, `RemitoService`) cruzados con el frontend en `Inventario-MT`, quedan confirmados cuatro puntos clave:

1. **`Remito` es puramente documental; `Asignacion` es puramente operativa**:
   - `RemitoService.confirmar()` solo cambia el estado del remito a `CONFIRMADO` tras validar sus renglones. **No modifica `Bien`, ni crea/cierra `Asignacion`, ni genera `MovimientoBien`**.
   - `AsignacionService.create()` y `AsignacionService.finalizar()` ejecutan toda la transacción real de custodia, ubicación física, cambio de estado del bien y creación automática de `MovimientoBien`.
   - En la UI actual ([BienDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/inventario/BienDetallePage.jsx#L883-L990) vs. [RemitoDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/trazabilidad/RemitoDetallePage.jsx#L427-L470)), ambos mundos están desconectados y obligan al operador a cargar remitos manualmente tipeando IDs numéricos de base de datos.

2. **Pérdida de observaciones originales al devolver un bien**:
   - En `AsignacionService.finalizar()`, cuando se envían `observaciones` de devolución, el servicio ejecuta `asignacion.observaciones = "[ORIGEN] " + observaciones`, **sobrescribiendo** las observaciones originales de la entrega. Además, `MovimientoBien.descripcion` guarda un texto fijo (`"Finalización de asignación #..."`) sin incluir las aclaraciones ingresadas por el usuario.

3. **Snapshot histórico de Emisor y Responsable de Oficina**:
   - `Asignacion` solo registra el destinatario (`empleadoId` XOR `oficinaId` XOR `direccionId`). No guarda quién entregó el bien (`emisor`) ni quién firmó como responsable de la `Oficina` en esa fecha.
   - `Remito` **sí posee** `numero`, `fecha`, `empleadoEmisorId`, `empleadoReceptorId` y `observaciones` propias (además de `RemitoDetalle.observaciones` por bien, `ubicacionOrigenId`, `ubicacionDestinoId`, `asignacionNuevaId` y `asignacionAnteriorId`).

4. **Inconsistencias de UX actuales**:
   - [OperacionesInventarioPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/inventario/OperacionesInventarioPage.jsx#L217-L241) finaliza asignaciones enviando `{}` sin permitir cargar observaciones ni ubicación de retorno.
   - [EmpleadoDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/organizacion/EmpleadoDetallePage.jsx#L274-L309) no filtra bienes solo `DISPONIBLE` ni contempla `ubicacionNuevaId` cuando el empleado carece de adscripción física activa.
   - [MovimientosBienPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/trazabilidad/MovimientosBienPage.jsx#L260-L351) expone un formulario `+ Nuevo movimiento` manual que contradice la inmutabilidad y permisos RBAC (`ver` únicamente) documentados en [auditoria_apis_y_permisos.md](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/Docs/bienes%20y%20remitos/auditoria_apis_y_permisos.md#L127-L130).

---

## 2. Arquitectura Propuesta

> [!IMPORTANT]
> **Cero almacenamiento de archivos PDF**: Ningún PDF se guarda en base de datos ni en disco del servidor. El sistema persiste los **hechos estructurados** (`Asignacion` + `Remito`/`RemitoDetalle`) y proyecta el documento PDF en el navegador a demanda, tantas veces como se requiera, tanto en el momento de la operación como meses o años después.

```mermaid
flowchart LR
    UI["Accion Unificada UI (Entregar o Devolver Bien)"] --> ASIG["1. AsignacionService (POST /asignacion/nuevo o PUT /asignacion/:id/finalizar)"]
    ASIG --> REM["2. Snapshot Documental Automatico (Remito + RemitoDetalle CONFIRMADO)"]
    REM --> ADAPT["3. Mapper Documental (buildActaPatrimonialData)"]
    HIST["Historial (Asignacion / Remito / Movimiento)"] --> ADAPT
    ADAPT --> PDF["4. Motor PDF Lazy (pdfmake -> Vista Previa / Impresion A4)"]
```

### Cómo se unifican "Asignaciones", "Movimientos" y "Remitos"

Para el usuario final deja de existir la doble carga:

1. **El usuario ejecuta una sola acción de negocio**: **Entregar bien** o **Registrar devolución**.
2. **Resolución automática de Oficina → Responsable firmante**:
   - Cuando el destino es `OFICINA`, el formulario consulta `GET /responsabilidadoficina/oficina/:oficinaId` (filtrando responsables vigentes con `fechaHasta === null`), muestra quién es el responsable a cargo que firmará el acta y permite confirmarlo o seleccionar otro agente receptor si fuera necesario.
3. **Resolución automática del Emisor**:
   - Se toma por defecto de la sesión activa (`useAuth().user.empleado`), permitiendo cambiarlo si retira/entrega otro operador autorizado.
4. **Orquestación transparente del `Remito` documental**:
   - Inmediatamente después de crear o finalizar la `Asignacion`, un servicio de aplicación en el frontend crea el `Remito`, adjunta el `RemitoDetalle` vinculado (`asignacionNuevaId` en entrega, `asignacionAnteriorId` en devolución) y lo confirma (`CONFIRMADO`).
   - Esto congela para siempre: **número de comprobante**, **quién entregó**, **quién recibió/firmó (incluso si luego cambia el jefe de la oficina)** y **las observaciones específicas de entrega y de devolución por separado**.
5. **Fallback retrocompatible para registros históricos sin `Remito`**:
   - Si se pide imprimir un comprobante de una asignación/movimiento antiguo (previo a esta implementación, o ejecutado por un rol sin permiso `crear remito`), el mapper construye el PDF directamente desde `Asignacion` + `Bien` + `MovimientoBien` + destinatario, ofreciendo un modal rápido para agregar una aclaración u observación antes de abrir el PDF.

---

## 3. Elección de Librería PDF para React 19 + Vite 8

| Librería                        | Compatibilidad React 19                           | Manejo de tablas + textos largos + firmas                                                                                                                                        | Veredicto          |
| :------------------------------ | :------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------- |
| **`pdfmake` (lazy `import()`)** | Total (agnóstica de React)                        | **Excelente**: layout declarativo JSON, saltos de página automáticos, bloques `unbreakable: true` para que las firmas nunca queden cortadas ni pisadas por observaciones largas. | **Recomendada**    |
| **`jspdf` + `jspdf-autotable`** | Total (agnóstica de React)                        | **Media**: API imperativa por coordenadas `(x, y)`. Requiere calcular alturas manualmente cuando hay párrafos de aclaraciones y bloques de firmas debajo de tablas.              | Alternativa viable |
| **`@react-pdf/renderer`**       | Frágil (acoplada a internals de React reconciler) | Buena, pero pesada en bundle (~1.5 MB) y propensa a conflictos con React `19.3.x`.                                                                                               | Descartada         |

> [!TIP]
> Cargando `pdfmake/build/pdfmake` y `pdfmake/build/vfs_fonts` mediante `import()` dinámico únicamente cuando el usuario pulsa **"Imprimir / Ver PDF"**, el impacto en la carga inicial de la SPA es **0 KB**.

---

## 4. Diseño de las Plantillas Documentales (A4 Institucional)

Se implementará una fábrica de plantillas puras con estética institucional sobria alineada al sistema (`#174A6E`, bordes limpios, tipografía legible y códigos en ancho tabular):

1. ** Plantilla A — Acta / Remito de Entrega de Bienes (`ASIGNACION`)**:
   - **Encabezado**: Nombre del organismo (`Empresa` / `env.appName`), título _"REMITO / ACTA DE ENTREGA DE BIENES PATRIMONIALES"_, Nº de comprobante (o referencia de operación), Fecha y Hora (`DD/MM/AAAA`).
   - **Bloque de Partes**:
     - _Área / Agente Emisor_: Nombre completo, Legajo / DNI, Cargo.
     - _Destinatario de Custodia_: Empleado (Nombre, DNI, Legajo, Cargo) u Oficina / Dirección + **Responsable firmante a cargo**.
     - _Ubicación Física_: Origen → Destino (Edificio / Piso / Oficina).
   - **Tabla de Bienes**: Nº Patrimonio, MT / Equipo, Descripción (Categoría, Marca, Modelo), Nº de Serie, Estado / Accesorios.
   - **Observaciones y Aclaraciones**: Bloque destacado para dejar constancia del estado físico, accesorios incluidos (cargador, funda, cables) o condiciones particulares.
   - **Cláusula de Conformidad y Firmas (`unbreakable`)**: Texto breve de recepción y custodia patrimonial + dos columnas con línea de firma, aclaración preimpresa, DNI/Legajo y fecha (_Entregué Conforme_ / _Recibí Conforme_).

2. **Plantilla B — Acta / Remito de Devolución / Retiro (`DEVOLUCION`)**:
   - Invierte los roles de firma (_Devuelve / Entrega_ el empleado o responsable de oficina → _Recibe en conformidad_ el operador de Patrimonio).
   - Muestra ubicación de origen, nueva ubicación de depósito/guarda, estado de recepción y **observaciones/aclaraciones de la devolución** (por ejemplo, faltantes, desgaste o motivo del retiro).

3. **Modal Liviano Pre-Impresión (Opcional / Edición de Aclaración)**:
   - Permite previsualizar o agregar una **"Nota / Aclaración adicional al pie del comprobante"** justo antes de generar el PDF (útil al reimprimir un registro histórico que no tenía observaciones cargadas), además de un botón rápido de descarga/apertura directa en 1 clic.

---

## 5. Fases de Implementación en `Inventario-MT`

### Fase 1: Motor PDF y Adaptador Documental (`src/features/comprobantes/` o `src/lib/pdf/`)

- Instalar `pdfmake`.
- Crear `pdfClient.js` con carga diferida (`import()`) y helpers `openPdfInNewTab(docDefinition)` y `downloadPdf(docDefinition, filename)`.
- Crear `actaPatrimonialMapper.js`: normaliza los datos ya sea desde un `Remito` confirmado o desde una `Asignacion` / `MovimientoBien` histórico (fallback).
- Crear `actaPatrimonialTemplate.js`: genera la definición A4 tanto para **Entrega (`ASIGNACION`)** como para **Devolución (`DEVOLUCION`)**, soportando 1 o múltiples bienes.

### Fase 2: Servicio Orquestador de Operaciones con Comprobante

- Crear `operacionPatrimonialService.js` que encapsule:
  - **Entregar bien**: ejecuta `asignacionService.create(...)` y, si el usuario cuenta con permisos de remito, genera y confirma automáticamente `Remito` + `RemitoDetalle` con numeración legible (`REM-ENT-YYYYMMDD-XXXX`), `empleadoEmisorId`, `empleadoReceptorId` (resolviendo responsable de oficina) y `observaciones`. Si el rol no tiene permiso `crear remito`, completa igualmente la asignación y habilita el PDF vía fallback directo.
  - **Devolver / Retirar bien**: ejecuta `asignacionService.finalizar(...)` y registra el `Remito` + `RemitoDetalle` de `DEVOLUCION` con las observaciones de recepción.
  - **Entrega / Devolución múltiple (lote)**: permite seleccionar varios bienes disponibles para un mismo empleado u oficina y emitir un único remito multi-renglón con una sola hoja de firmas.

### Fase 3: Componente Unificado de Entrega / Devolución + Impresión Inmediata

- Crear un modal/panel reutilizable (`ModalEntregaBien.jsx`, `ModalDevolucionBien.jsx`, `ModalVistaPreviaComprobante.jsx`):
  - Selección clara de destinatario (`Empleado`, `Oficina` con auto-detección de `ResponsabilidadOficina` vigente, o `Dirección`).
  - Detección limpia de `ubicacionNuevaId` cuando falta ubicación física.
  - Campo explícito de **Observaciones / Estado y accesorios / Aclaraciones para el acta**.
  - Estado post-confirmación con botón primario **"Imprimir / Ver Remito PDF"** inmediato.
- Integrar este flujo unificado en:
  - [BienDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/inventario/BienDetallePage.jsx) (reemplazando o potenciando los formularios inline actuales y agregando botón **PDF** en cada fila de Asignaciones e Historial).
  - [EmpleadoDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/organizacion/EmpleadoDetallePage.jsx) (corrigiendo de paso el filtro de bienes `DISPONIBLE` y ubicación manual, más botón **PDF** por bien asignado/devuelto).
  - [OperacionesInventarioPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/inventario/OperacionesInventarioPage.jsx) (permitiendo cargar ubicación de retorno, observaciones e imprimir el acta al finalizar, además de reimprimir comprobantes de entregas vigentes).
  - [EdificioDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/infraestructura/EdificioDetallePage.jsx) (permitiendo ver/imprimir los bienes asignados a una oficina con su responsable).

### Fase 4: Simplificación de las Vistas de Trazabilidad

- **[RemitosPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/trazabilidad/RemitosPage.jsx) y [RemitoDetallePage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/trazabilidad/RemitoDetallePage.jsx)**:
  - Reenfocar como **Comprobantes Emitidos**: mostrar nombres reales de Emisor y Receptor (no IDs crudos), estado, bienes incluidos y botón directo **"Descargar / Imprimir PDF"**.
  - Eliminar los inputs de texto de IDs internos de base de datos (`asignacionNuevaId`, `asignacionAnteriorId`, `ubicacionOrigenId`) reemplazándolos por un asistente guiado para entregas/traslados por lote.
- **[MovimientosBienPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/trazabilidad/MovimientosBienPage.jsx)**:
  - Eliminar el botón/formulario manual `+ Nuevo movimiento` (respetando que es una bitácora inmutable de solo lectura) y agregar acción directa para abrir el comprobante PDF asociado cuando corresponda a una entrega o devolución.

---

## 6. Recomendación Opcional en Backend (No Bloqueante)

El plan anterior funciona **100% con los endpoints actuales del backend**. Sin embargo, se recomiendan dos ajustes menores en el repositorio backend para blindar aún más los datos:

1. **En `AsignacionService.finalizar()`**: no pisar `asignacion.observaciones` de la entrega original, e incluir las observaciones de devolución en `MovimientoBien.descripcion`:

   ```javascript
   // Preservar observación de entrega y anexar la de devolución
   const notaDevolucion =
     typeof observaciones === "string" && observaciones.trim() !== ""
       ? `[DEVOLUCION ${origen}] ${observaciones.trim()}`
       : null;

   if (notaDevolucion) {
     asignacion.observaciones = asignacion.observaciones
       ? `${asignacion.observaciones}\n${notaDevolucion}`
       : notaDevolucion;
   }
   // Y en MovimientoBien.create(...) concatenar notaDevolucion a `descripcion`.
   ```

2. **Permisos del rol `ENCARGADO`**: verificar en los seeds de RBAC que quien opera entregas y devoluciones posea `crear asignacion`, `crear remito`, `crear remitodetalle` y `editar remito` (ya que según [auditoria_apis_y_permisos.md](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/Docs/bienes%20y%20remitos/auditoria_apis_y_permisos.md#L130) el rol predefinido `ENCARGADO` figura solo con `ver` + `editar`).
