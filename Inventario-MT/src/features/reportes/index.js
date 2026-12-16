// Exportaciones públicas del módulo de reportes institucionales.
export {
  NATURALEZA_LABELS,
  REPARACION_ESTADO_LABELS,
  buildReporteBienesModel,
} from "./reporteBienesMapper";

export {
  buildReporteBienesFilename,
  createReporteBienesPdfDocDefinition,
} from "./reporteBienesPdfTemplate";

export {
  ESTADO_STOCK_LABELS,
  buildReporteInsumosModel,
} from "./reporteInsumosMapper";

export {
  buildReporteInsumosFilename,
  createReporteInsumosPdfDocDefinition,
} from "./reporteInsumosPdfTemplate";
