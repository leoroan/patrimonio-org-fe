// Plantilla institucional A4 apaisada (pdfmake) para reportes de auditoría técnica del sistema.
import { env } from "@/lib/env";
import {
  buildAuditDetailModel,
  formatAuditAction,
  formatAuditDate,
  formatAuditDateTime,
  formatAuditEntityType,
  formatAuditUser,
} from "@/features/auditoria/utils/auditoriaFormatters";

const PALETTE = Object.freeze({
  primary: "#174A6E",
  onPrimary: "#FFFFFF",
  primaryContainer: "#E7F2FF",
  onPrimaryContainer: "#001D32",
  text: "#17212B",
  muted: "#526170",
  border: "#D6DDE4",
  borderSubtle: "#E6EBF0",
  headerFill: "#F4F6F8",
  zebraFill: "#F8FAFC",
  surface: "#FFFFFF",
  successBg: "#EBF5EF",
  successText: "#184D33",
  warningBg: "#FDF6E7",
  warningText: "#614000",
  warningBorder: "#946200",
  errorBg: "#FEF2F2",
  errorText: "#7A1710",
  errorBorder: "#B42318",
});

function getActionColor(accion) {
  const norm = String(accion || "").toUpperCase();
  if (
    norm.includes("CREATE") ||
    norm.includes("ALTA") ||
    norm.includes("FINALIZ") ||
    norm.includes("APROB") ||
    norm.includes("CONFIRM")
  ) {
    return PALETTE.successText;
  }
  if (
    norm.includes("DELETE") ||
    norm.includes("BAJA") ||
    norm.includes("ANUL") ||
    norm.includes("RECHAZ") ||
    norm.includes("CANCEL")
  ) {
    return PALETTE.errorText;
  }
  if (
    norm.includes("RESTORE") ||
    norm.includes("RESTAUR") ||
    norm.includes("DEVOLV") ||
    norm.includes("ACTIV")
  ) {
    return PALETTE.warningText;
  }
  if (
    norm.includes("UPDATE") ||
    norm.includes("EDIT") ||
    norm.includes("CAMBIO_ESTADO") ||
    norm.includes("INICI") ||
    norm.includes("ASIGN") ||
    norm.includes("TRANSFER") ||
    norm.includes("ENTREG")
  ) {
    return PALETTE.primary;
  }
  return PALETTE.text;
}

function createBoxTableLayout({
  borderColor = PALETTE.border,
  innerBorderColor = PALETTE.borderSubtle,
  paddingX = 8,
  paddingY = 5,
} = {}) {
  return {
    hLineWidth: (i, node) =>
      i === 0 || i === node.table.body.length ? 1 : 0.75,
    vLineWidth: (i, node) =>
      i === 0 || i === node.table.widths.length ? 1 : 0.75,
    hLineColor: (i, node) =>
      i === 0 || i === node.table.body.length ? borderColor : innerBorderColor,
    vLineColor: (i, node) =>
      i === 0 || i === node.table.widths.length ? borderColor : innerBorderColor,
    paddingLeft: () => paddingX,
    paddingRight: () => paddingX,
    paddingTop: () => paddingY,
    paddingBottom: () => paddingY,
  };
}

function buildMetaLine(label, value, { boldValue = false } = {}) {
  return {
    columns: [
      {
        width: 78,
        text: label,
        fontSize: 8,
        bold: true,
        color: PALETTE.muted,
      },
      {
        width: "*",
        text: String(value ?? "—"),
        fontSize: 8.5,
        bold: boldValue,
        color: PALETTE.text,
      },
    ],
    margin: [0, 1, 0, 1],
  };
}

function buildHeaderSection({
  organismoNombre,
  days,
  fromDate,
  toDate,
  emittedAt,
  totalRows,
  retentionDays,
}) {
  const tituloDocumento = `Reporte de Auditoría — Últimos ${days} días`;

  return [
    {
      table: {
        widths: ["*", 220],
        body: [
          [
            {
              stack: [
                {
                  text: "CONTROL PATRIMONIAL · AUDITORÍA TÉCNICA DEL SISTEMA",
                  fontSize: 7.5,
                  bold: true,
                  color: PALETTE.primary,
                },
                {
                  text: organismoNombre,
                  fontSize: 13,
                  bold: true,
                  color: PALETTE.text,
                  margin: [0, 2, 0, 0],
                },
                {
                  text: tituloDocumento,
                  fontSize: 11,
                  bold: true,
                  color: PALETTE.primary,
                  margin: [0, 6, 0, 0],
                },
                {
                  text: "Registro cronológico de eventos auditados ordenados del más reciente al más antiguo.",
                  fontSize: 8,
                  color: PALETTE.muted,
                  margin: [0, 2, 0, 0],
                },
              ],
            },
            {
              fillColor: PALETTE.headerFill,
              stack: [
                {
                  text: "DATOS DEL REPORTE",
                  fontSize: 7.5,
                  bold: true,
                  color: PALETTE.muted,
                  margin: [0, 0, 0, 3],
                },
                buildMetaLine("Desde:", formatAuditDate(fromDate)),
                buildMetaLine("Hasta:", formatAuditDate(toDate)),
                buildMetaLine("Emitido:", formatAuditDateTime(emittedAt)),
                buildMetaLine("Registros:", String(totalRows), {
                  boldValue: true,
                }),
              ],
            },
          ],
        ],
      },
      layout: {
        hLineWidth: (i) => (i === 0 ? 2.5 : 1),
        vLineWidth: () => 1,
        hLineColor: (i) => (i === 0 ? PALETTE.primary : PALETTE.border),
        vLineColor: () => PALETTE.border,
        paddingLeft: () => 10,
        paddingRight: () => 10,
        paddingTop: () => 8,
        paddingBottom: () => 8,
      },
    },
    {
      margin: [0, 8, 0, 0],
      table: {
        widths: ["*"],
        body: [
          [
            {
              fillColor: PALETTE.warningBg,
              stack: [
                {
                  text: `POLÍTICA DE RETENCIÓN DE AUDITORÍA (${retentionDays} DÍAS)`,
                  fontSize: 7.5,
                  bold: true,
                  color: PALETTE.warningText,
                },
                {
                  text: `Los registros de auditoría técnica se conservan en el sistema durante ${retentionDays} días y se depuran automáticamente todos los días a las 03:00 hs. Solo se elimina el registro de auditoría; los bienes, propiedades, asignaciones, movimientos, remitos, ubicaciones y demás datos patrimoniales NO se borran.`,
                  fontSize: 8,
                  color: PALETTE.warningText,
                  margin: [0, 2, 0, 0],
                  lineHeight: 1.25,
                },
              ],
            },
          ],
        ],
      },
      layout: createBoxTableLayout({
        borderColor: PALETTE.warningBorder,
        paddingX: 8,
        paddingY: 5,
      }),
    },
  ];
}

function buildEntityCell(row, resolver) {
  const header =
    resolver && typeof resolver.resolveEntityHeader === "function"
      ? resolver.resolveEntityHeader(row)
      : {
          typeLabel: formatAuditEntityType(row?.entidadTipo || row?.entidad),
          title:
            row?.entidadId != null && row?.entidadId !== ""
              ? `Referencia #${row.entidadId}`
              : "—",
        };

  const stack = [
    {
      text: header.typeLabel || "Registro",
      fontSize: 7.8,
      bold: true,
      color: PALETTE.primary,
    },
  ];

  if (header.title) {
    stack.push({
      text: header.title,
      fontSize: 7.8,
      color: PALETTE.text,
      margin: [0, 1.5, 0, 0],
    });
  }

  if (header.subtitle) {
    stack.push({
      text: header.subtitle,
      fontSize: 7.3,
      color: PALETTE.muted,
      margin: [0, 1, 0, 0],
    });
  }

  return { stack };
}

function buildDetailCell(row, resolver) {
  const detail = buildAuditDetailModel(row, resolver);

  if (detail.kind === "empty") {
    return {
      text: detail.message || "Sin detalle de cambios",
      fontSize: 7.6,
      italics: true,
      color: PALETTE.muted,
    };
  }

  if (detail.kind === "diff") {
    return {
      stack: detail.items.map((item, idx) => ({
        text: [
          { text: `${item.label}: `, bold: true, color: PALETTE.text },
          { text: String(item.prev ?? "—"), color: PALETTE.muted },
          { text: "  ->  ", bold: true, color: PALETTE.primary },
          { text: String(item.next ?? "—"), bold: true, color: PALETTE.text },
        ],
        fontSize: 7.6,
        lineHeight: 1.2,
        margin: idx === 0 ? [0, 0, 0, 0] : [0, 2, 0, 0],
      })),
    };
  }

  const headerLabel =
    detail.kind === "delete" ? "Datos eliminados:" : "Datos registrados:";
  const headerColor =
    detail.kind === "delete" ? PALETTE.errorText : PALETTE.successText;

  return {
    stack: [
      {
        text: headerLabel,
        fontSize: 7.4,
        bold: true,
        color: headerColor,
        margin: [0, 0, 0, 2],
      },
      ...detail.items.map((item, idx) => ({
        text: [
          { text: `${item.label}: `, bold: true, color: PALETTE.text },
          { text: String(item.value ?? "—"), color: PALETTE.text },
        ],
        fontSize: 7.6,
        lineHeight: 1.2,
        margin: idx === 0 ? [0, 0, 0, 0] : [0, 1.5, 0, 0],
      })),
    ],
  };
}

function buildAuditTableSection(rows, usuarioMap, resolver) {
  const headerRow = [
    { text: "Fecha y hora", fontSize: 8, bold: true, color: PALETTE.text },
    { text: "Acción", fontSize: 8, bold: true, color: PALETTE.text },
    { text: "Entidad", fontSize: 8, bold: true, color: PALETTE.text },
    { text: "Usuario", fontSize: 8, bold: true, color: PALETTE.text },
    { text: "Detalle", fontSize: 8, bold: true, color: PALETTE.text },
  ];

  const bodyRows =
    rows.length > 0
      ? rows.map((row) => [
          {
            text: formatAuditDateTime(row.fecha ?? row.createdAt),
            fontSize: 7.6,
            color: PALETTE.text,
          },
          {
            text: formatAuditAction(row.accion),
            fontSize: 7.8,
            bold: true,
            color: getActionColor(row.accion),
          },
          buildEntityCell(row, resolver),
          {
            text:
              resolver && typeof resolver.resolveUser === "function"
                ? resolver.resolveUser(row)
                : formatAuditUser(row, usuarioMap),
            fontSize: 7.8,
            color: PALETTE.text,
          },
          buildDetailCell(row, resolver),
        ])
      : [
          [
            {
              colSpan: 5,
              text: "No se registraron eventos de auditoría en el período consultado.",
              fontSize: 8.5,
              italics: true,
              color: PALETTE.muted,
              alignment: "center",
              margin: [0, 8, 0, 8],
            },
            {},
            {},
            {},
            {},
          ],
        ];

  return {
    margin: [0, 10, 0, 0],
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: [86, 86, 154, 84, "*"],
      body: [headerRow, ...bodyRows],
    },
    layout: {
      hLineWidth: (i, node) =>
        i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.6,
      vLineWidth: (i, node) =>
        i === 0 || i === node.table.widths.length ? 1 : 0.6,
      hLineColor: (i, node) =>
        i === 0 || i === 1 || i === node.table.body.length
          ? PALETTE.border
          : PALETTE.borderSubtle,
      vLineColor: (i, node) =>
        i === 0 || i === node.table.widths.length
          ? PALETTE.border
          : PALETTE.borderSubtle,
      fillColor: (rowIndex) => {
        if (rowIndex === 0) return PALETTE.headerFill;
        return rowIndex % 2 === 0 ? PALETTE.zebraFill : null;
      },
      paddingLeft: () => 6,
      paddingRight: () => 6,
      paddingTop: () => 5,
      paddingBottom: () => 5,
    },
  };
}

/**
 * Crea la definición de documento A4 apaisado para pdfmake con los eventos de auditoría.
 * @param {{
 *   rows: object[],
 *   days: number,
 *   fromDate: Date|string,
 *   toDate: Date|string,
 *   emittedAt?: Date|string,
 *   usuarioMap?: Map<string, object>|Record<string, object>|null,
 *   resolver?: { resolveEntityHeader: Function, resolveFieldValue: Function, resolveUser: Function }|null,
 *   retentionDays?: number,
 *   organismoNombre?: string,
 * }} options
 * @returns {object}
 */
export function createAuditoriaPdfDocDefinition({
  rows = [],
  days = 30,
  fromDate,
  toDate,
  emittedAt = new Date(),
  usuarioMap = null,
  resolver = null,
  retentionDays = env.auditRetentionDays,
  organismoNombre = env.appName || "Inventario MT",
} = {}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const emittedLabel = formatAuditDateTime(emittedAt);
  const title = `Reporte de Auditoría — Últimos ${days} días`;

  return {
    info: {
      title: `${title} - ${organismoNombre}`,
      subject: title,
      author: organismoNombre,
      creator: organismoNombre,
    },
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [32, 30, 32, 44],
    defaultStyle: {
      font: "Roboto",
      fontSize: 8.5,
      color: PALETTE.text,
      lineHeight: 1.18,
    },
    footer: (currentPage, pageCount) => ({
      margin: [32, 8, 32, 0],
      stack: [
        {
          canvas: [
            {
              type: "line",
              x1: 0,
              y1: 0,
              x2: 777,
              y2: 0,
              lineWidth: 0.6,
              lineColor: PALETTE.border,
            },
          ],
          margin: [0, 0, 0, 4],
        },
        {
          columns: [
            {
              width: "*",
              text: `${organismoNombre} · ${title} · Emitido: ${emittedLabel}`,
              fontSize: 7.5,
              color: PALETTE.muted,
            },
            {
              width: "auto",
              text: `Página ${currentPage} de ${pageCount}`,
              fontSize: 7.5,
              bold: true,
              color: PALETTE.muted,
            },
          ],
        },
      ],
    }),
    content: [
      ...buildHeaderSection({
        organismoNombre,
        days,
        fromDate,
        toDate,
        emittedAt,
        totalRows: safeRows.length,
        retentionDays,
      }),
      buildAuditTableSection(safeRows, usuarioMap, resolver),
    ],
  };
}
