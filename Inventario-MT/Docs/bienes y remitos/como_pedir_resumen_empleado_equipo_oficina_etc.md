si tengo que pedir un historial, yasea de una oficina, de un empleado, de un equipo, que se abarquen entre ellos, a quien o como debo referirme?

Depende de qué parte del historial quieras ver, porque hoy cada tabla guarda una dimensión distinta y no hay una única tabla que mezcle todo:

De un equipo (Bien):

- Vida patrimonial (alta, asignaciones, devoluciones, traslados, cambios de estado, baja): "MovimientoBien" (por bienId).
- Cambios administrativos/técnicos (ej. editar marca, descripción, observaciones): Auditoria (entidadTipo: "Bien", entidadId).
- Respaldo documental: RemitoDetalle + Remito (por bienId).

De un empleado (Empleado):

Equipos asignados / recibidos: Asignacion y MovimientoBien (por empleadoId), más Remito (empleadoEmisorId / empleadoReceptorId).
Paso por oficinas/direcciones: AdscripcionEmpleado y ResponsabilidadOficina (por empleadoId).
Cambios en su ficha: Auditoria (entidadTipo: "Empleado", entidadId). (Y si querés ver qué hizo él operando el sistema, Auditoria por usuarioId.)

De una oficina (Oficina):

Equipos asignados o trasladados hacia/desde ahí: Asignacion (por oficinaId) y MovimientoBien (por la ubicacionId de la oficina en ubicacionAnteriorId / ubicacionNuevaId).
Empleados y responsables que pasaron por esa oficina: AdscripcionEmpleado y ResponsabilidadOficina (por oficinaId).
Cambios en la oficina: Auditoria (entidadTipo: "Oficina", entidadId).

¿Y si los querés cruzados ("que se abarquen entre ellos")?

La forma correcta no es crear otra tabla ni duplicar registros, sino armar un endpoint de consulta/agregación (por ejemplo GET /api/bienes/ :id/historial, GET /api/empleados/:id/historial, GET /api/oficinas/ :id/historial) que lea esas fuentes relacionadas, normalice cada evento con { fecha, tipo, origen, descripcion, actor, detalle } y devuelva una única línea de tiempo ordenada por fecha.
