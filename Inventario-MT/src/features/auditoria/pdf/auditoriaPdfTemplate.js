// Plantilla institucional A4 apaisada (pdfmake) para reportes de auditoría técnica del sistema.
import { env } from "@/lib/env";
import {
  formatAuditAction,
  formatAuditDate,
  formatAuditDateTime,
  formatAuditEntity,
  formatAuditUser,
  summarizeAuditChanges,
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
  if (norm.includes("CREATE") || norm.includes("ALTA")) return PALETTE.successText;
  if (norm.includes("DELETE") || norm.includes("BAJA")) return PALETTE.errorText;
  if (norm.includes("UPDATE") || norm.includes("EDIT")) return PALETTE.primary;
  if (norm.includes("RESTORE") || norm.includes("ACTIV")) return PALETTE.warningText;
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

function buildAuditTableSection(rows, usuarioMap) {
  const headerRow = [
    { text: "Fecha y hora", fontSize: 8, bold: true, color: PALETTE.text },
    { text: "Acción", fontSize: 8, bold: true, color: PALETTE.text },
    { text: "Entidad", fontSize: 8, bold: true, color: PALETTE.text },
    { text: "Usuario", fontSize: 8, bold: true, color: PALETTE.text },
    { text: "Detalle / Resumen", fontSize: 8, bold: true, color: PALETTE.text },
  ];

  const bodyRows =
    rows.length > 0
      ? rows.map((row) => [
          {
            text: formatAuditDateTime(row.fecha ?? row.createdAt),
            fontSize: 7.8,
            color: PALETTE.text,
          },
          {
            text: formatAuditAction(row.accion),
            fontSize: 7.8,
            bold: true,
            color: getActionColor(row.accion),
          },
          {
            text: formatAuditEntity(row),
            fontSize: 8,
            bold: true,
            color: PALETTE.text,
          },
          {
            text: formatAuditUser(row, usuarioMap),
            fontSize: 8,
            color: PALETTE.text,
          },
          {
            text: summarizeAuditChanges(row),
            fontSize: 7.8,
            color: PALETTE.muted,
          },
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
      widths: [96, 98, 118, 96, "*"],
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
      paddingTop: () => 4.5,
      paddingBottom: () => 4.5,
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
 *   usuarioMap?: Map<string, object>|Record<string, object>,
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
      buildAuditTableSection(safeRows, usuarioMap),
    ],
  };
}
