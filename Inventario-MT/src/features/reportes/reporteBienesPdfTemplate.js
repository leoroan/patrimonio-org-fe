// Plantilla institucional A4 apaisada (pdfmake) para el Reporte de Inventario de Bienes.
import { env } from "@/lib/env";
import { sanitizePdfFilename } from "@/features/comprobantes/pdf/pdfClient";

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

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatDateTimeExact(value) {
  const date = value instanceof Date ? value : new Date(value ?? Date.now());
  if (Number.isNaN(date.getTime())) return "—";
  const dd = pad2(date.getDate());
  const mm = pad2(date.getMonth() + 1);
  const yyyy = date.getFullYear();
  const hh = pad2(date.getHours());
  const min = pad2(date.getMinutes());
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function formatFilenameStamp(value) {
  const date = value instanceof Date ? value : new Date(value ?? Date.now());
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}-${pad2(date.getHours())}${pad2(date.getMinutes())}`;
}

function getEstadoCellStyle(estado) {
  switch (String(estado || "").toUpperCase()) {
    case "DISPONIBLE":
      return { fillColor: PALETTE.successBg, color: PALETTE.successText };
    case "ASIGNADO":
      return { fillColor: PALETTE.primaryContainer, color: PALETTE.primary };
    case "EN_REPARACION":
      return { fillColor: PALETTE.warningBg, color: PALETTE.warningText };
    case "BAJA":
      return { fillColor: PALETTE.errorBg, color: PALETTE.errorText };
    default:
      return { fillColor: PALETTE.headerFill, color: PALETTE.text };
  }
}

function buildMetaLine(label, value, { boldValue = false } = {}) {
  return {
    columns: [
      {
        width: 74,
        text: label,
        fontSize: 7.8,
        bold: true,
        color: PALETTE.muted,
      },
      {
        width: "*",
        text: String(value ?? "—"),
        fontSize: 8,
        bold: boldValue,
        color: PALETTE.text,
      },
    ],
    margin: [0, 1, 0, 1],
  };
}

function buildHeaderSection({
  organismoNombre,
  emittedLabel,
  emittedBy,
  totalBienes,
  filtrosTexto,
}) {
  return {
    table: {
      widths: ["*", 255],
      body: [
        [
          {
            stack: [
              {
                text: "GESTIÓN PATRIMONIAL · INVENTARIO ACTUAL",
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
                text: "REPORTE DE INVENTARIO DE BIENES",
                fontSize: 11,
                bold: true,
                color: PALETTE.primary,
                margin: [0, 6, 0, 0],
              },
              {
                text: "Foto actual del parque patrimonial según filtros aplicados",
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
              buildMetaLine("Fecha y hora:", emittedLabel),
              buildMetaLine("Emitido por:", emittedBy || "Usuario del sistema"),
              buildMetaLine("Total de bienes:", String(totalBienes), {
                boldValue: true,
              }),
              buildMetaLine("Filtros:", filtrosTexto || "Sin filtros"),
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
  };
}

function buildKpiCell(label, value, { fillColor, textColor }) {
  return {
    fillColor,
    stack: [
      {
        text: label.toUpperCase(),
        fontSize: 6.8,
        bold: true,
        color: textColor,
      },
      {
        text: String(value ?? 0),
        fontSize: 12,
        bold: true,
        color: textColor,
        margin: [0, 2, 0, 0],
      },
    ],
  };
}

function buildSummaryStrip(summary) {
  const safe = {
    total: Number(summary?.total ?? 0),
    disponibles: Number(summary?.disponibles ?? 0),
    asignados: Number(summary?.asignados ?? 0),
    enReparacion: Number(summary?.enReparacion ?? 0),
    baja: Number(summary?.baja ?? 0),
  };

  return {
    margin: [0, 8, 0, 0],
    table: {
      widths: ["*", "*", "*", "*", "*"],
      body: [
        [
          buildKpiCell("Total", safe.total, {
            fillColor: PALETTE.headerFill,
            textColor: PALETTE.text,
          }),
          buildKpiCell("Disponibles", safe.disponibles, {
            fillColor: PALETTE.successBg,
            textColor: PALETTE.successText,
          }),
          buildKpiCell("Asignados", safe.asignados, {
            fillColor: PALETTE.primaryContainer,
            textColor: PALETTE.primary,
          }),
          buildKpiCell("En reparación", safe.enReparacion, {
            fillColor: PALETTE.warningBg,
            textColor: PALETTE.warningText,
          }),
          buildKpiCell("Dados de baja", safe.baja, {
            fillColor: PALETTE.errorBg,
            textColor: PALETTE.errorText,
          }),
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0.8,
      vLineWidth: () => 0.8,
      hLineColor: () => PALETTE.border,
      vLineColor: () => PALETTE.border,
      paddingLeft: () => 8,
      paddingRight: () => 8,
      paddingTop: () => 5,
      paddingBottom: () => 5,
    },
  };
}

function buildIdentificacionCell(row) {
  const stack = [];
  if (row.mtEquipo) {
    stack.push({
      text: [
        { text: "MT: ", bold: true, color: PALETTE.muted },
        { text: row.mtEquipo, bold: true, color: PALETTE.primary },
      ],
      fontSize: 7.5,
    });
  }
  if (row.numeroPatrimonio) {
    stack.push({
      text: [
        { text: "Pat.: ", bold: true, color: PALETTE.muted },
        { text: row.numeroPatrimonio, color: PALETTE.text },
      ],
      fontSize: 7.4,
      margin: stack.length > 0 ? [0, 1.5, 0, 0] : [0, 0, 0, 0],
    });
  }
  if (row.numeroSerie) {
    stack.push({
      text: [
        { text: "Serie: ", bold: true, color: PALETTE.muted },
        { text: row.numeroSerie, color: PALETTE.muted },
      ],
      fontSize: 7.1,
      margin: stack.length > 0 ? [0, 1.5, 0, 0] : [0, 0, 0, 0],
    });
  }
  if (stack.length === 0) {
    stack.push({
      text: row.id ? `#${row.id}` : "—",
      fontSize: 7.5,
      color: PALETTE.muted,
    });
  }
  return { stack };
}

function buildBienCell(row) {
  const stack = [
    {
      text: row.descripcion || "—",
      fontSize: 7.6,
      bold: true,
      color: PALETTE.text,
    },
  ];
  if (row.marcaModelo) {
    stack.push({
      text: row.marcaModelo,
      fontSize: 7.2,
      color: PALETTE.muted,
      margin: [0, 1.5, 0, 0],
    });
  }
  return { stack };
}

function buildClasificacionCell(row) {
  const stack = [
    {
      text: row.categoriaNombre || "Sin categoría",
      fontSize: 7.5,
      bold: true,
      color: PALETTE.text,
    },
  ];
  if (row.subcategoriaNombre) {
    stack.push({
      text: row.subcategoriaNombre,
      fontSize: 7.2,
      color: PALETTE.muted,
      margin: [0, 1, 0, 0],
    });
  }
  return { stack };
}

function buildEstadoCell(row) {
  const style = getEstadoCellStyle(row.estado);
  return {
    fillColor: style.fillColor,
    text: row.estadoLabel || row.estado || "—",
    fontSize: 7.4,
    bold: true,
    color: style.color,
    alignment: "center",
    margin: [0, 2, 0, 2],
  };
}

function buildCustodiaCell(row) {
  const stack = [
    {
      text: row.custodiaPrincipal || row.custodiaLabel || "—",
      fontSize: 7.5,
      bold: row.estado === "ASIGNADO",
      color: PALETTE.text,
    },
  ];
  if (row.custodiaSecundaria) {
    stack.push({
      text: row.custodiaSecundaria,
      fontSize: 7.1,
      color: PALETTE.muted,
      margin: [0, 1.5, 0, 0],
    });
  }
  return { stack };
}

function buildDetalleCell(row) {
  return {
    text: row.detalleTexto || "—",
    fontSize: 7.3,
    color: row.estado === "EN_REPARACION" ? PALETTE.warningText : PALETTE.text,
    lineHeight: 1.2,
  };
}

function buildMainTableSection(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      margin: [0, 12, 0, 0],
      table: {
        widths: ["*"],
        body: [
          [
            {
              fillColor: PALETTE.headerFill,
              stack: [
                {
                  text: "SIN RESULTADOS PARA LOS FILTROS APLICADOS",
                  fontSize: 8.5,
                  bold: true,
                  color: PALETTE.primary,
                  alignment: "center",
                },
                {
                  text: "No se encontraron bienes patrimoniales que coincidan con los criterios seleccionados al momento de emitir este reporte.",
                  fontSize: 8,
                  color: PALETTE.muted,
                  alignment: "center",
                  margin: [0, 4, 0, 0],
                },
              ],
              margin: [0, 14, 0, 14],
            },
          ],
        ],
      },
      layout: {
        hLineWidth: () => 1,
        vLineWidth: () => 1,
        hLineColor: () => PALETTE.border,
        vLineColor: () => PALETTE.border,
        paddingLeft: () => 12,
        paddingRight: () => 12,
        paddingTop: () => 8,
        paddingBottom: () => 8,
      },
    };
  }

  const headerRow = [
    { text: "Identificación", fontSize: 7.8, bold: true, color: PALETTE.text },
    { text: "Bien", fontSize: 7.8, bold: true, color: PALETTE.text },
    { text: "Clasificación", fontSize: 7.8, bold: true, color: PALETTE.text },
    {
      text: "Estado",
      fontSize: 7.8,
      bold: true,
      color: PALETTE.text,
      alignment: "center",
    },
    {
      text: "Ubicación / Custodia",
      fontSize: 7.8,
      bold: true,
      color: PALETTE.text,
    },
    {
      text: "Detalle / Estado operativo",
      fontSize: 7.8,
      bold: true,
      color: PALETTE.text,
    },
  ];

  const bodyRows = rows.map((row) => [
    buildIdentificacionCell(row),
    buildBienCell(row),
    buildClasificacionCell(row),
    buildEstadoCell(row),
    buildCustodiaCell(row),
    buildDetalleCell(row),
  ]);

  return {
    margin: [0, 10, 0, 0],
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: [96, 138, 106, 68, 180, "*"],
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
      paddingLeft: () => 5.5,
      paddingRight: () => 5.5,
      paddingTop: () => 4.5,
      paddingBottom: () => 4.5,
    },
  };
}

/**
 * Genera un nombre de archivo seguro para el Reporte de Inventario de Bienes.
 */
export function buildReporteBienesFilename({
  estado = "",
  categoriaNombre = "",
  edificioNombre = "",
  direccionNombre = "",
  emittedAt = new Date(),
} = {}) {
  const parts = ["reporte-inventario-bienes"];
  if (categoriaNombre && categoriaNombre !== "Todas") {
    parts.push(String(categoriaNombre).toLowerCase());
  }
  if (estado) {
    parts.push(String(estado).toLowerCase());
  }
  if (edificioNombre && edificioNombre !== "Todos") {
    parts.push(String(edificioNombre).toLowerCase());
  }
  if (direccionNombre && direccionNombre !== "Todas") {
    parts.push(String(direccionNombre).toLowerCase());
  }
  const stamp = formatFilenameStamp(emittedAt);
  if (stamp) parts.push(stamp);

  return sanitizePdfFilename(parts.join("-"), "reporte-inventario-bienes");
}

/**
 * Crea la definición de documento A4 apaisada (pdfmake) del Reporte de Inventario de Bienes.
 */
export function createReporteBienesPdfDocDefinition({
  rows = [],
  summary = null,
  filtrosResumen = null,
  emittedAt = new Date(),
  emittedBy = "",
  organismoNombre = env.appName || "Inventario MT",
} = {}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const emittedLabel = formatDateTimeExact(emittedAt);
  const filtrosTexto =
    typeof filtrosResumen === "string"
      ? filtrosResumen
      : filtrosResumen?.texto || "Sin filtros (inventario completo)";
  const computedSummary = summary ?? {
    total: safeRows.length,
    disponibles: safeRows.filter((r) => r.estado === "DISPONIBLE").length,
    asignados: safeRows.filter((r) => r.estado === "ASIGNADO").length,
    enReparacion: safeRows.filter((r) => r.estado === "EN_REPARACION").length,
    baja: safeRows.filter((r) => r.estado === "BAJA").length,
  };

  return {
    info: {
      title: `Reporte de Inventario de Bienes - ${organismoNombre}`,
      subject: "Reporte institucional de estado actual de bienes patrimoniales",
      author: emittedBy || organismoNombre,
      creator: organismoNombre,
    },
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [28, 28, 28, 42],
    defaultStyle: {
      font: "Roboto",
      fontSize: 8.2,
      color: PALETTE.text,
      lineHeight: 1.18,
    },
    footer: (currentPage, pageCount) => ({
      margin: [28, 8, 28, 0],
      stack: [
        {
          canvas: [
            {
              type: "line",
              x1: 0,
              y1: 0,
              x2: 786,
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
              text: `Emitido el ${emittedLabel} · ${organismoNombre}`,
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
      buildHeaderSection({
        organismoNombre,
        emittedLabel,
        emittedBy,
        totalBienes: computedSummary.total,
        filtrosTexto,
      }),
      buildSummaryStrip(computedSummary),
      buildMainTableSection(safeRows),
    ],
  };
}
