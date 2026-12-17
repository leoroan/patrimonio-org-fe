// Punto de entrada del módulo de comprobantes y actas patrimoniales (PDF diferido, transformadores, servicio y modales).
export {
  loadPdfMake,
  openActaPdf,
  downloadActaPdf,
  getActaPdfBlobUrl,
  sanitizePdfFilename,
} from "@/features/comprobantes/pdf/pdfClient";

export {
  buildActaPatrimonialData,
  parseSnapshotDocumental,
  toEntityMap,
  ESTADOS_BIEN_LABELS,
  TITULOS_ACTA_POR_OPERACION,
} from "@/features/comprobantes/pdf/actaPatrimonialMapper";

export { createActaPatrimonialDocDefinition } from "@/features/comprobantes/pdf/actaPatrimonialTemplate";

export {
  operacionPatrimonialService,
  generarNumeroRemitoSugerido,
  obtenerResponsablesVigentesOficina,
  registrarEntregaPatrimonial,
  registrarDevolucionPatrimonial,
  registrarTraspasoResponsableOficina,
  registrarTraspasoDirectorDireccion,
  resolverComprobanteParaImpresion,
} from "@/features/comprobantes/services/operacionPatrimonialService";

export { default as ModalComprobantePdf } from "@/features/comprobantes/components/ModalComprobantePdf";
export { default as ModalEntregaPatrimonial } from "@/features/comprobantes/components/ModalEntregaPatrimonial";
export { default as ModalDevolucionPatrimonial } from "@/features/comprobantes/components/ModalDevolucionPatrimonial";
export { default as ModalTraspasoResponsable } from "@/features/comprobantes/components/ModalTraspasoResponsable";
export { default as ModalTraspasoDirector } from "@/features/comprobantes/components/ModalTraspasoDirector";
