// Plantilla institucional A4 apaisada (pdfmake) para el Reporte de Stock de Insumos.
import { env } from "@/lib/env";
import { sanitizePdfFilename } from "@/features/comprobantes/pdf/pdfClient";

const PALETTE = Object.freeze({
  primary: "#174A6E",
  onPrimary: "#FFFFFF",
  primaryContainer: "#E7F2FF",
  text: "#17212B",
  muted: "#526170",
  border: "#D6DDE4",
  borderSubtle: "#E6EBF0",
  headerFill: "#F4F6F8",
  zebraFill: "#F8FAFC",
  successBg: "#EBF5EF",
  successText: "#184D33",
  warningBg: "#FDF6E7",
  warningText: "#614000",
  errorBg: "#FEF2F2",
  errorText: "#7A1710",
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

function getEstadoStockCellStyle(estadoStock) {
  switch (String(estadoStock || "").toUpperCase()) {
    case "CON_STOCK":
      return { fillColor: PALETTE.successBg, color: PALETTE.successText };
    case "BAJO_MINIMO":
      return { fillColor: PALETTE.warningBg, color: PALETTE.warningText };
    case "SIN_STOCK":
      return { fillColor: PALETTE.errorBg, color: PALETTE.errorText };
    default:
      return { fillColor: PALETTE.headerFill, color: PALETTE.text };
  }
}

function buildMetaLine(label, value, { boldValue = false } = {}) {
  return {
    columns: [
      {
        width: 82,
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
  totalRegistros,
  filtrosTexto,
}) {
  return {
    table: {
      widths: ["*", 265],
      body: [
        [
          {
            stack: [
              {
                text: "GESTIÓN PATRIMONIAL · STOCK DE INSUMOS",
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
                text: "REPORTE DE STOCK DE INSUMOS",
                fontSize: 11,
                bold: true,
                color: PALETTE.primary,
                margin: [0, 6, 0, 0],
              },
              {
                text: "Existencias actuales de insumos y consumibles según filtros aplicados",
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
              buildMetaLine("Total registros:", String(totalRegistros), {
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
    conStock: Number(summary?.conStock ?? 0),
    bajoMinimo: Number(summary?.bajoMinimo ?? 0),
    sinStock: Number(summary?.sinStock ?? 0),
  };

  return {
    margin: [0, 8, 0, 0],
    table: {
      widths: ["*", "*", "*", "*"],
      body: [
        [
          buildKpiCell("Total registros", safe.total, {
            fillColor: PALETTE.headerFill,
            textColor: PALETTE.text,
          }),
          buildKpiCell("Con stock", safe.conStock, {
            fillColor: PALETTE.successBg,
            textColor: PALETTE.successText,
          }),
          buildKpiCell("Bajo mínimo", safe.bajoMinimo, {
            fillColor: PALETTE.warningBg,
            textColor: PALETTE.warningText,
          }),
          buildKpiCell("Sin stock", safe.sinStock, {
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

function buildCodigoCell(row) {
  return {
    text: row.codigo || (row.insumoId ? `#${row.insumoId}` : "—"),
    fontSize: 7.4,
    bold: true,
    color: PALETTE.primary,
  };
}

function buildInsumoCell(row) {
  const stack = [
    {
      text: row.nombre || "—",
      fontSize: 7.6,
      bold: true,
      color: PALETTE.text,
    },
  ];
  if (row.descripcion) {
    stack.push({
      text: row.descripcion,
      fontSize: 7.1,
      color: PALETTE.muted,
      margin: [0, 1.5, 0, 0],
    });
  }
  return { stack };
}

function buildCategoriaCell(row) {
  const stack = [
    {
      text: row.categoriaNombre || "Sin categoría",
      fontSize: 7.4,
      bold: true,
      color: PALETTE.text,
    },
  ];
  if (row.subcategoriaNombre) {
    stack.push({
      text: row.subcategoriaNombre,
      fontSize: 7.1,
      color: PALETTE.muted,
      margin: [0, 1, 0, 0],
    });
  }
  return { stack };
}

function buildUbicacionCell(row) {
  const stack = [
    {
      text: row.ubicacionPrincipal || row.ubicacionTexto || "—",
      fontSize: 7.4,
      bold: Boolean(row.edificioNombre),
      color: PALETTE.text,
    },
  ];
  if (row.ubicacionSecundaria) {
    stack.push({
      text: row.ubicacionSecundaria,
      fontSize: 7.1,
      color: PALETTE.muted,
      margin: [0, 1.5, 0, 0],
    });
  }
  return { stack };
}

function buildEstadoCell(row) {
  const style = getEstadoStockCellStyle(row.estadoStock);
  return {
    fillColor: style.fillColor,
    text: row.estadoStockLabel || row.estadoStock || "—",
    fontSize: 7.3,
    bold: true,
    color: style.color,
    alignment: "center",
    margin: [0, 2, 0, 2],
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
                  text: "No se encontraron registros de insumos que coincidan con los criterios seleccionados al momento de emitir este reporte.",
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
    { text: "Código", fontSize: 7.8, bold: true, color: PALETTE.text },
    {
      text: "Insumo / Descripción",
      fontSize: 7.8,
      bold: true,
      color: PALETTE.text,
    },
    {
      text: "Categoría / Subcategoría",
      fontSize: 7.8,
      bold: true,
      color: PALETTE.text,
    },
    {
      text: "Ubicación / Edificio",
      fontSize: 7.8,
      bold: true,
      color: PALETTE.text,
    },
    {
      text: "Stock actual",
      fontSize: 7.8,
      bold: true,
      color: PALETTE.text,
      alignment: "right",
    },
    {
      text: "Mínimo",
      fontSize: 7.8,
      bold: true,
      color: PALETTE.text,
      alignment: "right",
    },
    {
      text: "Unidad",
      fontSize: 7.8,
      bold: true,
      color: PALETTE.text,
      alignment: "center",
    },
    {
      text: "Estado",
      fontSize: 7.8,
      bold: true,
      color: PALETTE.text,
      alignment: "center",
    },
  ];

  const bodyRows = rows.map((row) => [
    buildCodigoCell(row),
    buildInsumoCell(row),
    buildCategoriaCell(row),
    buildUbicacionCell(row),
    {
      text: String(row.cantidad ?? 0),
      fontSize: 7.8,
      bold: true,
      alignment: "right",
      color:
        row.estadoStock === "SIN_STOCK"
          ? PALETTE.errorText
          : row.estadoStock === "BAJO_MINIMO"
            ? PALETTE.warningText
            : PALETTE.text,
    },
    {
      text: String(row.stockMinimo ?? 0),
      fontSize: 7.5,
      alignment: "right",
      color: PALETTE.muted,
    },
    {
      text: row.unidadMedida || "UNIDAD",
      fontSize: 7.1,
      alignment: "center",
      color: PALETTE.muted,
    },
    buildEstadoCell(row),
  ]);

  return {
    margin: [0, 10, 0, 0],
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: [74, "*", 116, 152, 54, 46, 58, 68],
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
 * Genera un nombre de archivo seguro para el Reporte de Stock de Insumos.
 */
export function buildReporteInsumosFilename({
  estadoStock = "",
  categoriaNombre = "",
  edificioNombre = "",
  emittedAt = new Date(),
} = {}) {
  const parts = ["reporte-stock-insumos"];
  if (categoriaNombre && categoriaNombre !== "Todas") {
    parts.push(String(categoriaNombre).toLowerCase());
  }
  if (estadoStock) {
    parts.push(String(estadoStock).toLowerCase());
  }
  if (edificioNombre && edificioNombre !== "Todos") {
    parts.push(String(edificioNombre).toLowerCase());
  }
  const stamp = formatFilenameStamp(emittedAt);
  if (stamp) parts.push(stamp);

  return sanitizePdfFilename(parts.join("-"), "reporte-stock-insumos");
}

/**
 * Crea la definición de documento A4 apaisada (pdfmake) del Reporte de Stock de Insumos.
 */
export function createReporteInsumosPdfDocDefinition({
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
      : filtrosResumen?.texto || "Sin filtros (stock completo)";
  const computedSummary = summary ?? {
    total: safeRows.length,
    conStock: safeRows.filter((r) => r.estadoStock === "CON_STOCK").length,
    bajoMinimo: safeRows.filter((r) => r.estadoStock === "BAJO_MINIMO").length,
    sinStock: safeRows.filter((r) => r.estadoStock === "SIN_STOCK").length,
  };

  return {
    info: {
      title: `Reporte de Stock de Insumos - ${organismoNombre}`,
      subject: "Reporte institucional de existencias actuales de insumos",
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
        totalRegistros: computedSummary.total,
        filtrosTexto,
      }),
      buildSummaryStrip(computedSummary),
      buildMainTableSection(safeRows),
    ],
  };
}
