Completed

Continuando con los recursos restantes de forma concisa:

4.27 remitoinsumo (/api/remitoinsumo) — continuación
Método Ruta Permiso Acción
PUT /:id/confirmar editar remitoinsumo Confirmar
PUT /:id/anular editar remitoinsumo Anular
PUT /:id editar remitoinsumo Actualizar
DELETE /:id borrar remitoinsumo Eliminar
4.28 remitoinsumodetalle (/api/remitoinsumodetalle)
Método Ruta Permiso Acción
GET /remito-insumo/:remitoInsumoId ver remitoinsumodetalle Buscar por remito insumo
GET /insumo/:insumoId ver remitoinsumodetalle Buscar por insumo
GET /:id/detalle ver remitoinsumodetalle Detalle
GET / ver remitoinsumodetalle Listar todos
GET /:id ver remitoinsumodetalle Buscar por ID
POST /nuevo crear remitoinsumodetalle Crear
PUT /:id editar remitoinsumodetalle Actualizar
DELETE /:id borrar remitoinsumodetalle Eliminar
4.29 reparacionbien (/api/reparacionbien)
Método Ruta Permiso Acción
GET /abiertas ver reparacionbien Listar abiertas
GET /estado/:estado ver reparacionbien Buscar por estado
GET /bien/:bienId ver reparacionbien Buscar por bien
GET /:id/detalle ver reparacionbien Detalle
GET / ver reparacionbien Listar todos
GET /:id ver reparacionbien Buscar por ID
POST /nuevo crear reparacionbien Crear
PUT /:id/iniciar editar reparacionbien Iniciar
PUT /:id/finalizar editar reparacionbien Finalizar
PUT /:id/cancelar editar reparacionbien Cancelar
PUT /:id editar reparacionbien Actualizar
DELETE /:id borrar reparacionbien Eliminar
4.30 responsabilidadoficina (/api/responsabilidadoficina)
Método Ruta Permiso Acción
GET /vigentes ver responsabilidadoficina Listar vigentes
GET /oficina/:oficinaId ver responsabilidadoficina Buscar por oficina
GET /empleado/:empleadoId ver responsabilidadoficina Buscar por empleado
GET /:id/detalle ver responsabilidadoficina Detalle
GET / ver responsabilidadoficina Listar todos
GET /:id ver responsabilidadoficina Buscar por ID
POST /nuevo crear responsabilidadoficina Crear
PUT /:id/finalizar editar responsabilidadoficina Finalizar
PUT /:id editar responsabilidadoficina Actualizar
DELETE /:id borrar responsabilidadoficina Eliminar
4.31 rol (/api/rol)
Método Ruta Permiso Acción
GET /activos ver rol Listar activos
GET /:id/dependencias ver rol Dependencias
GET / ver rol Listar todos
GET /:id ver rol Buscar por ID
POST /nuevo crear rol Crear
PUT /:id/activar editar rol Activar
PUT /:id/desactivar editar rol Desactivar
PUT /restaurar/:id editar rol Restaurar
PUT /:id editar rol Actualizar
DELETE /:id borrar rol Eliminar
4.32 rolpermiso (/api/rolpermiso) — Pivot asignar/revocar
Método Ruta Permiso Acción
GET /rol/:rolId ver rolpermiso Buscar por rol
GET /permiso/:permisoId ver rolpermiso Buscar por permiso
GET /:id/detalle ver rolpermiso Detalle
GET / ver rolpermiso Listar todos
GET /:id ver rolpermiso Buscar por ID
POST /nuevo crear rolpermiso Asignar permiso
DELETE /:id borrar rolpermiso Revocar permiso
4.33 session (/api/session)
Método Ruta Permiso Acción
POST /login PUBLIC Login
POST /logout [] + JWT Logout
POST /register PUBLIC Registro
4.34 stockinsumo (/api/stockinsumo)
Método Ruta Permiso Acción
GET /bajo-minimo ver stockinsumo Bajo stock mínimo
GET /insumo/:insumoId ver stockinsumo Buscar por insumo
GET /ubicacion/:ubicacionId ver stockinsumo Buscar por ubicación
GET / ver stockinsumo Listar todos
GET /:id ver stockinsumo Detalle
POST /ajustar editar stockinsumo Ajuste de inventario
4.35 ubicacion (/api/ubicacion)
Método Ruta Permiso Acción
GET /activos ver ubicacion Listar activos
GET /:id/estructura ver ubicacion Estructura
GET /:id/dependencias ver ubicacion Dependencias
GET / ver ubicacion Listar todos
GET /:id ver ubicacion Buscar por ID
POST /nuevo crear ubicacion Crear
POST /:id/oficinas crear ubicacion Crear oficina
POST /:id/depositos crear ubicacion Crear depósito
POST /:id/bienes crear ubicacion Crear bien
PUT /:id/activar editar ubicacion Activar
PUT /:id/desactivar editar ubicacion Desactivar
PUT /restaurar/:id editar ubicacion Restaurar
PUT /:id editar ubicacion Actualizar
DELETE /:id borrar ubicacion Eliminar
4.36 usuario (/api/usuario)
Método Ruta Permiso Acción
GET / ver usuario Listar todos
GET /perfil ver usuario Perfil propio
GET /:id ver usuario Buscar por ID
POST /nuevo crear usuario Crear
PUT /restaurar/:id editar usuario Rehabilitar
PUT /deshabilitar/:id editar usuario Deshabilitar
PUT /rehabilitar/:id editar usuario Rehabilitar
PUT /:id editar usuario Actualizar
DELETE /:id borrar usuario Eliminar
POST /verificar-email [] Verificar email
POST /reenviar-verificacion [] Reenviar verificación
POST /recuperar-contrasenia [] Recuperar contraseña
POST /establecer-contrasenia-inicial [] Contraseña inicial
POST /reenviar-enlace-contrasenia-inicial [] Reenviar enlace inicial
POST /cambiar-contrasenia [] Cambiar contraseña
4.37 usuariorol (/api/usuariorol) — Pivot asignar/revocar
Método Ruta Permiso Acción
GET /usuario/:usuarioId ver usuariorol Buscar por usuario
GET /rol/:rolId ver usuariorol Buscar por rol
GET /:id/detalle ver usuariorol Detalle
GET / ver usuariorol Listar todos
GET /:id ver usuariorol Buscar por ID
POST /nuevo crear usuariorol Asignar rol
DELETE /:id borrar usuariorol Revocar rol 5. Resumen estadístico
Métrica Valor
Recursos con rutas RBAC 39
Endpoints totales (aprox.) ~200
Permisos únicos por recurso 4 (ver, crear, editar, borrar)
Roles predefinidos 4 (ADMIN, DIRECTOR, ENCARGADO, EMPLEADO)
Endpoints públicos (sin JWT) health, session/login, session/register, 6 endpoints de usuario autoservicio
Recursos de solo lectura (inmutables) auditoria, movimientobien, movimientoinsumo
Nota clave: Los recursos auditoria, movimientobien y movimientoinsumo solo permiten ver (no tienen crear/editar/borrar). El rol ADMIN tiene todos los permisos; DIRECTOR y EMPLEADO solo ver; ENCARGADO tiene ver + editar.
