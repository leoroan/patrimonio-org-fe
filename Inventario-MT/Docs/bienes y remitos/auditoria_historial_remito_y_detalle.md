Sí. Las cuatro tablas (auditoria, historial,remito y remito detalle creo q eran) tienen responsabilidades diferentes y las definimos precisamente para no mezclar conceptos. La distinción fundamental es entre **auditar cambios, registrar la historia patrimonial y documentar operaciones**.

## **1.&#x20;**`Auditoria`

**Responde: quién hizo qué y cuándo dentro del sistema.**

Es una bitácora técnica de acciones relevantes.

Por ejemplo:

- Un administrador modificó los datos de un empleado.
- Un usuario cambió una categoría de bien.
- Un operador confirmó un remito.
- Un usuario modificó información de una oficina.

Registra información como:

- Usuario que realizó la acción.
- Entidad afectada.
- Identificador del registro afectado.
- Acción realizada.
- Fecha y hora.
- Información relevante del cambio, cuando corresponda.

No está limitada al inventario. Puede auditar cualquier entidad del sistema.

## **2.&#x20;**`MovimientoBien`

**Responde: qué le pasó a un bien a lo largo de su vida útil.**

Es el historial cronológico patrimonial de cada elemento.

Por ejemplo, para una notebook:

| Fecha      | Movimiento              |
| ---------- | ----------------------- |
| 01/02/2026 | Alta del bien           |
| 05/02/2026 | Asignación a empleado   |
| 10/04/2026 | Traslado a otra oficina |
| 15/05/2026 | Ingreso a reparación    |
| 20/05/2026 | Reparación finalizada   |
| 30/11/2026 | Baja                    |

Puede registrar:

- Tipo de movimiento.
- Bien afectado.
- Ubicación anterior y nueva.
- Empleado responsable de la operación.
- Remito relacionado, cuando corresponda.
- Fecha y observaciones.

Es un registro histórico, inmutable: no se modifica ni se elimina para corregir el pasado.

## **3.&#x20;**`Remito`

**Responde: qué documento respalda una operación patrimonial.**

Representa el documento administrativo que agrupa una o varias operaciones.

Por ejemplo:

- Entrega de cinco computadoras.
- Devolución de equipamiento.
- Traslado de bienes entre oficinas.
- Baja de determinados bienes.

Tiene su propio estado:

- `PENDIENTE`
- `CONFIRMADO`
- `ANULADO`

El remito permite respaldar documentalmente una operación y conocer si fue confirmada o anulada.

## **4.&#x20;**`RemitoDetalle`

**Responde: qué se hizo concretamente con cada bien dentro de un remito.**

Un remito puede contener varios detalles.

Por ejemplo:

**Remito N.º 000125**

Estado

CONFIRMADO

| Bien             | Operación  |
| ---------------- | ---------- |
| Notebook MT0001  | ASIGNACION |
| Monitor MT0002   | ASIGNACION |
| Impresora MT0003 | TRASLADO   |

Cada fila corresponde a un RemitoDetalle.

Sus tipos de operación definidos son:

- `ALTA`
- `ASIGNACION`
- `DEVOLUCION`
- `TRASLADO`
- `CAMBIO_ESTADO`
- `BAJA`

También conserva las referencias a asignaciones y ubicaciones anteriores y nuevas, según corresponda.

## **Cómo trabajan juntas**

Pensemos en la entrega de una notebook a un empleado.

**Remito**

Documento de entrega

**RemitoDetalle**

Notebook MT0001 · ASIGNACION

**Asignacion**

Empleado responsable del bien

**MovimientoBien**

Registro histórico de la asignación

**Auditoria**

Registra qué usuario ejecutó la operación en el sistema.

## **La diferencia que no debemos perder**

| Modelo           | Pregunta que responde                      |
| ---------------- | ------------------------------------------ |
| `Auditoria`      | ¿Quién hizo qué en el sistema?             |
| `MovimientoBien` | ¿Qué le pasó al bien?                      |
| `Remito`         | ¿Qué documento respalda la operación?      |
| `RemitoDetalle`  | ¿Qué operación se realizó sobre cada bien? |

**Una decisión de diseño importante:** no todo `MovimientoBien` necesita un `Remito`, porque puede haber eventos que no requieran documentación administrativa. Y no toda acción de `Auditoria` tiene que generar un movimiento patrimonial.

Por ejemplo, modificar una observación administrativa puede generar una auditoría, pero no necesariamente un movimiento del bien.

Esta separación es la que permite tener simultáneamente trazabilidad administrativa, documental y patrimonial sin duplicar responsabilidades.
