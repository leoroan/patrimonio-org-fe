// Constantes de dominio patrimonial alineadas con las enumeraciones y reglas del backend.

export const TIPOS_UBICACION = Object.freeze(["EDIFICIO", "OFICINA", "DEPOSITO"]);

export const CARGO_EMPLEADO = Object.freeze({
  DIRECTOR: "Director/a",
  ENCARGADO: "Encargado/a",
  EMPLEADO: "Empleado/a",
});

export const CARGOS_EMPLEADO = Object.freeze([
  CARGO_EMPLEADO.DIRECTOR,
  CARGO_EMPLEADO.ENCARGADO,
  CARGO_EMPLEADO.EMPLEADO,
]);

export const CARGOS_EMPLEADO_OPTIONS = Object.freeze([
  Object.freeze({
    value: CARGO_EMPLEADO.DIRECTOR,
    label: "Director/a (responsable general de Dirección)",
    shortLabel: "Director/a",
    nivel: 1,
  }),
  Object.freeze({
    value: CARGO_EMPLEADO.ENCARGADO,
    label: "Encargado/a (responsable operativo de Oficina)",
    shortLabel: "Encargado/a",
    nivel: 2,
  }),
  Object.freeze({
    value: CARGO_EMPLEADO.EMPLEADO,
    label: "Empleado/a (personal del área)",
    shortLabel: "Empleado/a",
    nivel: 3,
  }),
]);

export const JERARQUIA_CARGO_EMPLEADO = Object.freeze({
  [CARGO_EMPLEADO.DIRECTOR]: 1,
  [CARGO_EMPLEADO.ENCARGADO]: 2,
  [CARGO_EMPLEADO.EMPLEADO]: 3,
});

export const CARGOS_RESPONSABILIDAD_OFICINA = Object.freeze([
  CARGO_EMPLEADO.ENCARGADO,
  CARGO_EMPLEADO.DIRECTOR,
]);

export const CARGOS_RESPONSABILIDAD_OFICINA_OPTIONS = Object.freeze([
  Object.freeze({ value: CARGO_EMPLEADO.ENCARGADO, label: "Encargado/a" }),
  Object.freeze({ value: CARGO_EMPLEADO.DIRECTOR, label: "Director/a" }),
]);

export function normalizarCargoEmpleado(valor) {
  if (valor === null || valor === undefined) return "";
  const trimmed = String(valor).trim();
  if (!trimmed) return "";
  if (CARGOS_EMPLEADO.includes(trimmed)) return trimmed;

  const clave = trimmed
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");

  if (
    clave === "director/a" ||
    clave === "director" ||
    clave === "directora" ||
    clave.startsWith("responsable de direcci") ||
    clave.startsWith("administrador")
  ) {
    return CARGO_EMPLEADO.DIRECTOR;
  }
  if (
    clave === "encargado/a" ||
    clave === "encargado" ||
    clave === "encargada" ||
    clave.startsWith("encargad") ||
    clave.startsWith("responsable de oficina") ||
    clave.startsWith("jefe") ||
    clave.startsWith("jefa")
  ) {
    return CARGO_EMPLEADO.ENCARGADO;
  }
  if (
    clave === "empleado/a" ||
    clave === "empleado" ||
    clave === "empleada" ||
    clave.startsWith("agente")
  ) {
    return CARGO_EMPLEADO.EMPLEADO;
  }
  return trimmed;
}

export function puedeSupervisarCargo(cargoSuperior, cargoSubordinado) {
  const sup = normalizarCargoEmpleado(cargoSuperior);
  if (!sup || !(sup in JERARQUIA_CARGO_EMPLEADO)) return false;
  if (sup === CARGO_EMPLEADO.DIRECTOR) return true;
  const sub = normalizarCargoEmpleado(cargoSubordinado) || CARGO_EMPLEADO.EMPLEADO;
  const nivelSup = JERARQUIA_CARGO_EMPLEADO[sup];
  const nivelSub = JERARQUIA_CARGO_EMPLEADO[sub] ?? 3;
  return nivelSup < nivelSub;
}

export const ESTADOS_BIEN = Object.freeze([
  "DISPONIBLE",
  "ASIGNADO",
  "EN_REPARACION",
  "BAJA",
]);

// Mapa de transiciones permitidas para el ciclo de vida de un bien patrimonial (BAJA es estado terminal).
export const TRANSICIONES_ESTADO_BIEN = Object.freeze({
  DISPONIBLE: Object.freeze(["ASIGNADO", "EN_REPARACION", "BAJA"]),
  ASIGNADO: Object.freeze(["DISPONIBLE", "EN_REPARACION", "BAJA"]),
  EN_REPARACION: Object.freeze(["DISPONIBLE", "ASIGNADO", "BAJA"]),
  BAJA: Object.freeze([]),
});

export const ESTADOS_REMITO = Object.freeze([
  "PENDIENTE",
  "CONFIRMADO",
  "ANULADO",
]);

export const TIPOS_OPERACION_PATRIMONIAL = Object.freeze([
  "ALTA",
  "ASIGNACION",
  "DEVOLUCION",
  "TRASLADO",
  "CAMBIO_ESTADO",
  "BAJA",
  "TRASPASO_RESPONSABILIDAD",
]);

export const TIPOS_OPERACION_PATRIMONIAL_LABELS = Object.freeze({
  ALTA: "Alta",
  ASIGNACION: "Asignación",
  DEVOLUCION: "Devolución",
  TRASLADO: "Traslado",
  CAMBIO_ESTADO: "Cambio de estado",
  BAJA: "Baja",
  TRASPASO_RESPONSABILIDAD: "Traspaso de responsabilidad",
});

export const TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES = Object.freeze({
  ALTA: "border border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  ASIGNACION: "border border-sky-600/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  DEVOLUCION: "border border-indigo-600/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400",
  TRASLADO: "border border-teal-600/30 bg-teal-500/10 text-teal-700 dark:text-teal-400",
  CAMBIO_ESTADO: "border border-amber-600/30 bg-amber-500/10 text-amber-800 dark:text-amber-400",
  BAJA: "border border-error/30 bg-error-container text-error",
  TRASPASO_RESPONSABILIDAD:
    "border border-primary/40 bg-primary-container text-on-primary-container",
});

export const ESTADOS_REPARACION = Object.freeze([
  "PENDIENTE",
  "EN_CURSO",
  "FINALIZADA",
  "CANCELADA",
]);

export const TIPOS_DESTINATARIO_ASIGNACION = Object.freeze([
  "EMPLEADO",
  "OFICINA",
  "DIRECCION",
]);

export const NATURALEZA_CATEGORIA = Object.freeze([
  "PATRIMONIAL",
  "CONSUMIBLE",
  "MIXTA",
]);

export const NATURALEZA_CATEGORIA_LABELS = Object.freeze({
  PATRIMONIAL: "Patrimonial",
  CONSUMIBLE: "Consumible",
  MIXTA: "Mixta",
});

export const NATURALEZA_CATEGORIA_OPTIONS = Object.freeze(
  NATURALEZA_CATEGORIA.map((value) =>
    Object.freeze({
      value,
      label: NATURALEZA_CATEGORIA_LABELS[value],
    }),
  ),
);

export const ESTADO_ORDEN_COMPRA = Object.freeze([
  "VIGENTE",
  "CERRADA",
  "ANULADA",
]);

export const ESTADO_ORDEN_COMPRA_LABELS = Object.freeze({
  VIGENTE: "Vigente",
  CERRADA: "Cerrada",
  ANULADA: "Anulada",
});

export const ESTADO_ORDEN_COMPRA_BADGE_CLASSES = Object.freeze({
  VIGENTE: "border border-primary/30 bg-primary-container text-primary",
  CERRADA:
    "border border-outline bg-surface-container text-on-surface-variant",
  ANULADA: "border border-error/30 bg-error/10 text-error",
});

export const TIPO_INSUMO = Object.freeze([
  "GENERAL",
  "TONER_CARTUCHO",
  "LIBRERIA",
  "MERCHANDISING",
  "ACCESORIO_CONSUMIBLE",
]);

export const TIPO_INSUMO_LABELS = Object.freeze({
  GENERAL: "General",
  TONER_CARTUCHO: "Tóner / Cartucho",
  LIBRERIA: "Librería",
  MERCHANDISING: "Merchandising",
  ACCESORIO_CONSUMIBLE: "Accesorio consumible",
});

export const TIPO_INSUMO_OPTIONS = Object.freeze(
  TIPO_INSUMO.map((value) =>
    Object.freeze({
      value,
      label: TIPO_INSUMO_LABELS[value],
    }),
  ),
);

export const TIPO_INSUMO_BADGE_CLASSES = Object.freeze({
  GENERAL:
    "border border-outline bg-surface-container text-on-surface-variant",
  TONER_CARTUCHO:
    "border border-primary/30 bg-primary-container text-primary",
  LIBRERIA: "border border-secondary/30 bg-secondary/10 text-secondary",
  MERCHANDISING: "border border-tertiary/30 bg-tertiary/10 text-tertiary",
  ACCESORIO_CONSUMIBLE:
    "border border-outline bg-surface-container-high text-on-surface",
});

export const TIPO_IMPRESION = Object.freeze(["BN", "COLOR", "AMBOS"]);

export const TIPO_IMPRESION_LABELS = Object.freeze({
  BN: "Blanco y negro",
  COLOR: "Color",
  AMBOS: "Ambos",
});

export const TIPO_IMPRESION_OPTIONS = Object.freeze(
  TIPO_IMPRESION.map((value) =>
    Object.freeze({
      value,
      label: TIPO_IMPRESION_LABELS[value],
    }),
  ),
);

export const TIPO_IMPRESION_BADGE_CLASSES = Object.freeze({
  BN: "border border-outline bg-surface-container text-on-surface",
  COLOR: "border border-primary/30 bg-primary-container text-primary",
  AMBOS: "border border-secondary/30 bg-secondary/10 text-secondary",
});

export const UNIDAD_MEDIDA = Object.freeze([
  "UNIDAD",
  "CAJA",
  "RESMA",
  "PAQUETE",
  "PACK",
  "BOTELLA",
  "LITRO",
  "METRO",
  "ROLLO",
  "KIT",
  "PAR",
]);

export const UNIDAD_MEDIDA_LABELS = Object.freeze({
  UNIDAD: "Unidad",
  CAJA: "Caja",
  RESMA: "Resma",
  PAQUETE: "Paquete",
  PACK: "Pack",
  BOTELLA: "Botella",
  LITRO: "Litro",
  METRO: "Metro",
  ROLLO: "Rollo",
  KIT: "Kit",
  PAR: "Par",
});

export const UNIDAD_MEDIDA_OPTIONS = Object.freeze(
  UNIDAD_MEDIDA.map((value) =>
    Object.freeze({
      value,
      label: UNIDAD_MEDIDA_LABELS[value],
    }),
  ),
);

export const TIPO_OPERACION_REMITO_INSUMO = Object.freeze([
  "INGRESO",
  "ENTREGA",
  "TRASLADO",
  "DEVOLUCION",
  "BAJA",
]);

export const TIPO_OPERACION_REMITO_INSUMO_LABELS = Object.freeze({
  INGRESO: "Ingreso",
  ENTREGA: "Entrega",
  TRASLADO: "Traslado",
  DEVOLUCION: "Devolución",
  BAJA: "Baja",
});

export const TIPO_OPERACION_REMITO_INSUMO_OPTIONS = Object.freeze(
  TIPO_OPERACION_REMITO_INSUMO.map((value) =>
    Object.freeze({
      value,
      label: TIPO_OPERACION_REMITO_INSUMO_LABELS[value],
    }),
  ),
);

export const TIPO_OPERACION_REMITO_INSUMO_BADGE_CLASSES = Object.freeze({
  INGRESO: "border border-primary/30 bg-primary-container text-primary",
  ENTREGA: "border border-secondary/30 bg-secondary/10 text-secondary",
  TRASLADO:
    "border border-outline bg-surface-container text-on-surface-variant",
  DEVOLUCION: "border border-tertiary/30 bg-tertiary/10 text-tertiary",
  BAJA: "border border-error/30 bg-error/10 text-error",
});

export const TIPO_MOVIMIENTO_INSUMO = Object.freeze([
  "INGRESO",
  "ENTREGA",
  "TRASLADO",
  "DEVOLUCION",
  "BAJA",
  "AJUSTE_POSITIVO",
  "AJUSTE_NEGATIVO",
]);

export const TIPO_MOVIMIENTO_INSUMO_LABELS = Object.freeze({
  INGRESO: "Ingreso",
  ENTREGA: "Entrega",
  TRASLADO: "Traslado",
  DEVOLUCION: "Devolución",
  BAJA: "Baja",
  AJUSTE_POSITIVO: "Ajuste positivo",
  AJUSTE_NEGATIVO: "Ajuste negativo",
});

export const TIPO_MOVIMIENTO_INSUMO_OPTIONS = Object.freeze(
  TIPO_MOVIMIENTO_INSUMO.map((value) =>
    Object.freeze({
      value,
      label: TIPO_MOVIMIENTO_INSUMO_LABELS[value],
    }),
  ),
);

export const TIPO_MOVIMIENTO_INSUMO_BADGE_CLASSES = Object.freeze({
  INGRESO: "border border-primary/30 bg-primary-container text-primary",
  ENTREGA: "border border-secondary/30 bg-secondary/10 text-secondary",
  TRASLADO:
    "border border-outline bg-surface-container text-on-surface-variant",
  DEVOLUCION: "border border-tertiary/30 bg-tertiary/10 text-tertiary",
  BAJA: "border border-error/30 bg-error/10 text-error",
  AJUSTE_POSITIVO: "border border-primary/30 bg-primary-container text-primary",
  AJUSTE_NEGATIVO: "border border-error/30 bg-error/10 text-error",
});

export const TIPO_AJUSTE_STOCK = Object.freeze([
  "AJUSTE_POSITIVO",
  "AJUSTE_NEGATIVO",
]);

export const TIPO_AJUSTE_STOCK_LABELS = Object.freeze({
  AJUSTE_POSITIVO: "Ajuste positivo (+)",
  AJUSTE_NEGATIVO: "Ajuste negativo (-)",
});

export const TIPO_AJUSTE_STOCK_OPTIONS = Object.freeze(
  TIPO_AJUSTE_STOCK.map((value) =>
    Object.freeze({
      value,
      label: TIPO_AJUSTE_STOCK_LABELS[value],
    }),
  ),
);

export const TIPO_AJUSTE_STOCK_BADGE_CLASSES = Object.freeze({
  AJUSTE_POSITIVO: "border border-primary/30 bg-primary-container text-primary",
  AJUSTE_NEGATIVO: "border border-error/30 bg-error/10 text-error",
});

// Agrupación de los 26 recursos del sistema por subdominio funcional.
export const SUBDOMINIOS = Object.freeze({
  organizacion: Object.freeze({
    clave: "organizacion",
    etiqueta: "Organización",
    recursos: Object.freeze([
      Object.freeze({ clave: "empresa", nombre: "Empresa", ruta: "/empresa", paranoid: true, inmutable: false }),
      Object.freeze({ clave: "direccion", nombre: "Dirección", ruta: "/direccion", paranoid: true, inmutable: false }),
      Object.freeze({ clave: "empleado", nombre: "Empleado", ruta: "/empleado", paranoid: true, inmutable: false }),
      Object.freeze({ clave: "adscripcionempleado", nombre: "Adscripción de Empleado", ruta: "/adscripcionempleado", paranoid: false, inmutable: false }),
      Object.freeze({ clave: "responsabilidadoficina", nombre: "Responsabilidad de Oficina", ruta: "/responsabilidadoficina", paranoid: false, inmutable: false }),
    ]),
  }),
  infraestructura: Object.freeze({
    clave: "infraestructura",
    etiqueta: "Infraestructura",
    recursos: Object.freeze([
      Object.freeze({ clave: "edificio", nombre: "Edificio", ruta: "/edificio", paranoid: true, inmutable: false }),
      Object.freeze({ clave: "ubicacion", nombre: "Ubicación", ruta: "/ubicacion", paranoid: true, inmutable: false }),
      Object.freeze({ clave: "oficina", nombre: "Oficina", ruta: "/oficina", paranoid: true, inmutable: false }),
      Object.freeze({ clave: "deposito", nombre: "Depósito", ruta: "/deposito", paranoid: true, inmutable: false }),
    ]),
  }),
  inventario: Object.freeze({
    clave: "inventario",
    etiqueta: "Inventario",
    recursos: Object.freeze([
      Object.freeze({ clave: "categoriabien", nombre: "Categoría de Bien", ruta: "/categoriabien", paranoid: true, inmutable: false }),
      Object.freeze({ clave: "bien", nombre: "Bien Patrimonial", ruta: "/bien", paranoid: true, inmutable: false }),
      Object.freeze({ clave: "componentebien", nombre: "Componente de Bien", ruta: "/componentebien", paranoid: false, inmutable: false }),
      Object.freeze({ clave: "reparacionbien", nombre: "Reparación de Bien", ruta: "/reparacionbien", paranoid: false, inmutable: false }),
      Object.freeze({ clave: "lineamovilbien", nombre: "Línea Móvil de Bien", ruta: "/lineamovilbien", paranoid: false, inmutable: false }),
    ]),
  }),
  trazabilidad: Object.freeze({
    clave: "trazabilidad",
    etiqueta: "Trazabilidad",
    recursos: Object.freeze([
      Object.freeze({ clave: "asignacion", nombre: "Asignación", ruta: "/asignacion", paranoid: false, inmutable: false }),
      Object.freeze({ clave: "autorizacionuso", nombre: "Autorización de Uso", ruta: "/autorizacionuso", paranoid: false, inmutable: false }),
      Object.freeze({ clave: "remito", nombre: "Remito", ruta: "/remito", paranoid: false, inmutable: false }),
      Object.freeze({ clave: "remitodetalle", nombre: "Detalle de Remito", ruta: "/remitodetalle", paranoid: false, inmutable: false }),
      Object.freeze({ clave: "movimientobien", nombre: "Movimiento de Bien", ruta: "/movimientobien", paranoid: false, inmutable: true }),
    ]),
  }),
  acceso: Object.freeze({
    clave: "acceso",
    etiqueta: "Acceso y Auditoría",
    recursos: Object.freeze([
      Object.freeze({ clave: "usuario", nombre: "Usuario", ruta: "/usuario", paranoid: true, inmutable: false }),
      Object.freeze({ clave: "rol", nombre: "Rol", ruta: "/rol", paranoid: true, inmutable: false }),
      Object.freeze({ clave: "permiso", nombre: "Permiso", ruta: "/permiso", paranoid: false, inmutable: false }),
      Object.freeze({ clave: "usuariorol", nombre: "Rol de Usuario", ruta: "/usuariorol", paranoid: false, inmutable: false }),
      Object.freeze({ clave: "rolpermiso", nombre: "Permiso de Rol", ruta: "/rolpermiso", paranoid: false, inmutable: false }),
      Object.freeze({ clave: "session", nombre: "Sesión", ruta: "/session", paranoid: false, inmutable: false }),
      Object.freeze({ clave: "auditoria", nombre: "Auditoría", ruta: "/auditoria", paranoid: false, inmutable: true }),
    ]),
  }),
});
