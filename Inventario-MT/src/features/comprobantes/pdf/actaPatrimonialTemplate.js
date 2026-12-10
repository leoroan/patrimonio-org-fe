// Plantilla institucional A4 para comprobantes y actas de bienes patrimoniales (pdfmake).
import { buildActaPatrimonialData } from "@/features/comprobantes/pdf/actaPatrimonialMapper";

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

const DOTTED_HANDWRITING_LINE = "........................................................";

function getEstadoStyle(estadoDocumento) {
  switch (estadoDocumento) {
    case "CONFIRMADO":
      return {
        label: "CONFIRMADO",
        bg: PALETTE.successBg,
        color: PALETTE.successText,
      };
    case "PENDIENTE":
      return {
        label: "PENDIENTE (BORRADOR)",
        bg: PALETTE.warningBg,
        color: PALETTE.warningText,
      };
    case "ANULADO":
      return {
        label: "ANULADO",
        bg: PALETTE.errorBg,
        color: PALETTE.errorText,
      };
    case "CONSTANCIA":
      return {
        label: "ACTA DE CONSTANCIA",
        bg: PALETTE.primaryContainer,
        color: PALETTE.onPrimaryContainer,
      };
    default:
      return {
        label: String(estadoDocumento || "REGISTRADO"),
        bg: PALETTE.headerFill,
        color: PALETTE.text,
      };
  }
}

function createBoxTableLayout({
  borderColor = PALETTE.border,
  innerBorderColor = PALETTE.borderSubtle,
  headerFill = null,
  paddingX = 8,
  paddingY = 6,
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
    fillColor: (rowIndex) =>
      headerFill && rowIndex === 0 ? headerFill : null,
    paddingLeft: () => paddingX,
    paddingRight: () => paddingX,
    paddingTop: () => paddingY,
    paddingBottom: () => paddingY,
  };
}

function buildKeyValueRow(label, value, { highlight = false, handwritingIfEmpty = false } = {}) {
  const cleanVal = value && value !== "—" ? String(value).trim() : "";
  const displayVal = cleanVal
    ? cleanVal
    : handwritingIfEmpty
      ? DOTTED_HANDWRITING_LINE
      : "—";

  return {
    columns: [
      {
        width: 84,
        text: label,
        fontSize: 8,
        color: PALETTE.muted,
        bold: true,
      },
      {
        width: "*",
        text: displayVal,
        fontSize: 8.5,
        color: cleanVal ? PALETTE.text : PALETTE.muted,
        bold: Boolean(highlight && cleanVal),
      },
    ],
    columnGap: 6,
    margin: [0, 1.5, 0, 1.5],
  };
}

function buildHeaderSection(data) {
  const estadoBadge = getEstadoStyle(data.estadoDocumento);
  const orgSublineParts = [
    data.organismoRazonSocial,
    data.organismoCuit ? `CUIT: ${data.organismoCuit}` : "",
  ].filter(Boolean);

  const extraRefs = [
    data.ordenCompraNumero ? `Orden de compra: ${data.ordenCompraNumero}` : "",
    data.remitoProveedor ? `Remito proveedor: ${data.remitoProveedor}` : "",
  ].filter(Boolean);

  const stack = [
    {
      table: {
        widths: ["*", 172],
        body: [
          [
            {
              stack: [
                {
                  text: "CONTROL PATRIMONIAL · DOCUMENTACIÓN RESPALDATORIA",
                  fontSize: 7.5,
                  bold: true,
                  color: PALETTE.primary,
                },
                {
                  text: data.organismoNombre,
                  fontSize: 13,
                  bold: true,
                  color: PALETTE.text,
                  margin: [0, 2, 0, 0],
                },
                ...(orgSublineParts.length > 0
                  ? [
                      {
                        text: orgSublineParts.join(" · "),
                        fontSize: 8,
                        color: PALETTE.muted,
                        margin: [0, 1, 0, 0],
                      },
                    ]
                  : []),
                {
                  text: data.tituloDocumento,
                  fontSize: 10.5,
                  bold: true,
                  color: PALETTE.primary,
                  margin: [0, 8, 0, 0],
                },
                ...(extraRefs.length > 0
                  ? [
                      {
                        text: extraRefs.join("   |   "),
                        fontSize: 8,
                        color: PALETTE.muted,
                        margin: [0, 4, 0, 0],
                      },
                    ]
                  : []),
              ],
            },
            {
              fillColor: PALETTE.headerFill,
              stack: [
                {
                  text: String(data.tipoDocumentoLabel || "Comprobante").toUpperCase(),
                  fontSize: 7.5,
                  bold: true,
                  color: PALETTE.muted,
                },
                {
                  text: data.codigoReferencia,
                  fontSize: 11,
                  bold: true,
                  color: PALETTE.primary,
                  margin: [0, 2, 0, 4],
                },
                {
                  columns: [
                    {
                      width: 52,
                      text: "Fecha:",
                      fontSize: 8,
                      color: PALETTE.muted,
                      bold: true,
                    },
                    {
                      width: "*",
                      text: data.fechaDocumento,
                      fontSize: 8.5,
                      color: PALETTE.text,
                      bold: true,
                    },
                  ],
                  margin: [0, 1, 0, 1],
                },
                {
                  columns: [
                    {
                      width: 52,
                      text: "Operación:",
                      fontSize: 8,
                      color: PALETTE.muted,
                      bold: true,
                    },
                    {
                      width: "*",
                      text: data.tipoOperacionLabel,
                      fontSize: 8.5,
                      color: PALETTE.text,
                    },
                  ],
                  margin: [0, 1, 0, 4],
                },
                {
                  table: {
                    widths: ["*"],
                    body: [
                      [
                        {
                          text: `ESTADO: ${estadoBadge.label}`,
                          fontSize: 7.5,
                          bold: true,
                          color: estadoBadge.color,
                          fillColor: estadoBadge.bg,
                          alignment: "center",
                        },
                      ],
                    ],
                  },
                  layout: {
                    hLineWidth: () => 0.75,
                    vLineWidth: () => 0.75,
                    hLineColor: () => PALETTE.border,
                    vLineColor: () => PALETTE.border,
                    paddingLeft: () => 4,
                    paddingRight: () => 4,
                    paddingTop: () => 2.5,
                    paddingBottom: () => 2.5,
                  },
                },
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
  ];

  if (data.esAnulado) {
    stack.push({
      margin: [0, 6, 0, 0],
      table: {
        widths: ["*"],
        body: [
          [
            {
              fillColor: PALETTE.errorBg,
              stack: [
                {
                  text: "ADVERTENCIA: COMPROBANTE ANULADO — SIN VALIDEZ OPERATIVA NI PATRIMONIAL",
                  fontSize: 8.5,
                  bold: true,
                  color: PALETTE.errorText,
                },
                ...(data.motivoAnulacion
                  ? [
                      {
                        text: `Motivo registrado: ${data.motivoAnulacion}`,
                        fontSize: 8,
                        color: PALETTE.errorText,
                        margin: [0, 2, 0, 0],
                      },
                    ]
                  : []),
              ],
            },
          ],
        ],
      },
      layout: createBoxTableLayout({
        borderColor: PALETTE.errorBorder,
        paddingX: 8,
        paddingY: 5,
      }),
    });
  } else if (data.esPendiente) {
    stack.push({
      margin: [0, 6, 0, 0],
      table: {
        widths: ["*"],
        body: [
          [
            {
              fillColor: PALETTE.warningBg,
              text: "AVISO: Este remito se encuentra en estado PENDIENTE (borrador). Los movimientos patrimoniales definitivos se consolidan al confirmar el comprobante.",
              fontSize: 8,
              bold: true,
              color: PALETTE.warningText,
            },
          ],
        ],
      },
      layout: createBoxTableLayout({
        borderColor: PALETTE.warningBorder,
        paddingX: 8,
        paddingY: 5,
      }),
    });
  }

  return stack;
}

function buildPartiesSection(data) {
  const { entrega, recepcion } = data;

  return {
    margin: [0, 10, 0, 0],
    table: {
      widths: ["*", "*"],
      body: [
        [
          {
            text: entrega.tituloSeccion,
            fontSize: 8,
            bold: true,
            color: PALETTE.primary,
          },
          {
            text: recepcion.tituloSeccion,
            fontSize: 8,
            bold: true,
            color: PALETTE.primary,
          },
        ],
        [
          {
            stack: [
              buildKeyValueRow(`${entrega.tipoCustodiaLabel}:`, entrega.titular, {
                highlight: true,
              }),
              buildKeyValueRow("Unidad / Área:", entrega.unidadOrganizativa),
              buildKeyValueRow("Interviniente:", entrega.responsableNombre, {
                highlight: true,
                handwritingIfEmpty: true,
              }),
              buildKeyValueRow("DNI / Legajo:", entrega.responsableDocumento),
              buildKeyValueRow("Cargo / Función:", entrega.responsableCargo),
              buildKeyValueRow("Ubicación física:", entrega.ubicacion),
            ],
          },
          {
            stack: [
              buildKeyValueRow(
                `${recepcion.tipoCustodiaLabel}:`,
                recepcion.titular,
                { highlight: true },
              ),
              buildKeyValueRow("Unidad / Área:", recepcion.unidadOrganizativa),
              buildKeyValueRow(
                "Responsable firmante:",
                recepcion.responsableNombre,
                { highlight: true, handwritingIfEmpty: true },
              ),
              buildKeyValueRow("DNI / Legajo:", recepcion.responsableDocumento),
              buildKeyValueRow("Cargo / Función:", recepcion.responsableCargo),
              buildKeyValueRow("Ubicación física:", recepcion.ubicacion),
            ],
          },
        ],
      ],
    },
    layout: createBoxTableLayout({
      headerFill: PALETTE.headerFill,
      paddingX: 8,
      paddingY: 5,
    }),
  };
}

function buildAssetsTableSection(data) {
  const rows = Array.isArray(data.bienes) ? data.bienes : [];

  const headerRow = [
    { text: "Nº Patrimonio", fontSize: 8, bold: true, color: PALETTE.text },
    { text: "MT / Equipo", fontSize: 8, bold: true, color: PALETTE.text },
    {
      text: "Bien / Descripción (Marca · Modelo)",
      fontSize: 8,
      bold: true,
      color: PALETTE.text,
    },
    { text: "Nº Serie", fontSize: 8, bold: true, color: PALETTE.text },
    { text: "Estado / Detalle", fontSize: 8, bold: true, color: PALETTE.text },
  ];

  const bodyRows =
    rows.length > 0
      ? rows.map((item) => {
          const metaParts = [item.marcaModelo, item.categoria]
            .filter(Boolean)
            .join(" · ");

          const estadoStack = [
            {
              text: item.estado || "—",
              fontSize: 8,
              bold: true,
              color: PALETTE.text,
            },
          ];

          if (data.tipoOperacion === "OPERACION_MULTIPLE" && item.tipoOperacionLabel) {
            estadoStack.push({
              text: `Op.: ${item.tipoOperacionLabel}`,
              fontSize: 7.5,
              color: PALETTE.primary,
              margin: [0, 1, 0, 0],
            });
          }

          if (item.observaciones) {
            estadoStack.push({
              text: item.observaciones,
              fontSize: 7.5,
              color: PALETTE.muted,
              margin: [0, 1.5, 0, 0],
            });
          }

          return [
            {
              text: item.numeroPatrimonio || "—",
              fontSize: 8.5,
              bold: true,
              color: PALETTE.text,
            },
            {
              text: item.mtEquipo || "—",
              fontSize: 8.5,
              color: PALETTE.text,
            },
            {
              stack: [
                {
                  text: item.descripcion || "Bien patrimonial",
                  fontSize: 8.5,
                  bold: true,
                  color: PALETTE.text,
                },
                ...(metaParts
                  ? [
                      {
                        text: metaParts,
                        fontSize: 7.5,
                        color: PALETTE.muted,
                        margin: [0, 1.5, 0, 0],
                      },
                    ]
                  : []),
              ],
            },
            {
              text: item.numeroSerie || "—",
              fontSize: 8,
              color: PALETTE.text,
            },
            {
              stack: estadoStack,
            },
          ];
        })
      : [
          [
            {
              colSpan: 5,
              text: "Sin bienes patrimoniales detallados en el comprobante.",
              fontSize: 8.5,
              italics: true,
              color: PALETTE.muted,
              alignment: "center",
              margin: [0, 6, 0, 6],
            },
            {},
            {},
            {},
            {},
          ],
        ];

  const totalLabel =
    rows.length === 1 ? "1 bien registrado" : `${rows.length} bienes registrados`;

  return {
    margin: [0, 12, 0, 0],
    stack: [
      {
        columns: [
          {
            width: "*",
            text: "DETALLE DE BIENES PATRIMONIALES",
            fontSize: 8.5,
            bold: true,
            color: PALETTE.primary,
          },
          {
            width: "auto",
            text: `Total: ${totalLabel}`,
            fontSize: 8,
            bold: true,
            color: PALETTE.muted,
          },
        ],
        margin: [0, 0, 0, 4],
      },
      {
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: [68, 60, "*", 80, 96],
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
      },
    ],
  };
}

function buildObservationsSection(data) {
  const contentItems = [];

  if (data.observaciones) {
    contentItems.push({
      stack: [
        {
          text: "Observaciones registradas:",
          fontSize: 7.5,
          bold: true,
          color: PALETTE.muted,
        },
        {
          text: data.observaciones,
          fontSize: 8.5,
          color: PALETTE.text,
          margin: [0, 1.5, 0, 0],
        },
      ],
      margin: [0, 0, 0, data.aclaracionAdicional ? 6 : 0],
    });
  }

  if (data.aclaracionAdicional) {
    contentItems.push({
      stack: [
        {
          text: "Aclaraciones adicionales de emisión:",
          fontSize: 7.5,
          bold: true,
          color: PALETTE.muted,
        },
        {
          text: data.aclaracionAdicional,
          fontSize: 8.5,
          color: PALETTE.text,
          margin: [0, 1.5, 0, 0],
        },
      ],
    });
  }

  if (data.incluirRenglonesManuscritos) {
    contentItems.push({
      stack: [
        ...(contentItems.length === 0
          ? [
              {
                text: "Sin observaciones preimpresas. Espacio reservado para constancias manuales al momento de la firma:",
                fontSize: 7.5,
                color: PALETTE.muted,
                margin: [0, 0, 0, 10],
              },
            ]
          : [
              {
                text: "Notas manuales complementarias:",
                fontSize: 7.5,
                color: PALETTE.muted,
                margin: [0, 8, 0, 10],
              },
            ]),
        {
          canvas: [
            {
              type: "line",
              x1: 0,
              y1: 0,
              x2: 505,
              y2: 0,
              lineWidth: 0.6,
              dash: { length: 2, space: 2 },
              lineColor: PALETTE.border,
            },
          ],
          margin: [0, 0, 0, 14],
        },
        {
          canvas: [
            {
              type: "line",
              x1: 0,
              y1: 0,
              x2: 505,
              y2: 0,
              lineWidth: 0.6,
              dash: { length: 2, space: 2 },
              lineColor: PALETTE.border,
            },
          ],
          margin: [0, 0, 0, 2],
        },
      ],
    });
  }

  return {
    margin: [0, 10, 0, 0],
    table: {
      widths: ["*"],
      body: [
        [
          {
            text: "OBSERVACIONES Y ACLARACIONES",
            fontSize: 8,
            bold: true,
            color: PALETTE.primary,
          },
        ],
        [
          {
            stack: contentItems,
          },
        ],
      ],
    },
    layout: createBoxTableLayout({
      headerFill: PALETTE.headerFill,
      paddingX: 8,
      paddingY: 5,
    }),
  };
}

function buildSignatureBox(firmante) {
  const aclaracion = firmante?.nombreCompleto
    ? firmante.nombreCompleto
    : DOTTED_HANDWRITING_LINE;
  const documento = firmante?.documentoLegajo
    ? firmante.documentoLegajo
    : DOTTED_HANDWRITING_LINE;
  const cargo = firmante?.cargo
    ? firmante.cargo
    : DOTTED_HANDWRITING_LINE;
  const fecha = firmante?.fecha && firmante.fecha !== "—"
    ? firmante.fecha
    : "....../....../..........";

  return {
    table: {
      widths: ["*"],
      body: [
        [
          {
            fillColor: PALETTE.headerFill,
            stack: [
              {
                text: firmante?.etiquetaRol || "CONFORMIDAD",
                fontSize: 8,
                bold: true,
                color: PALETTE.primary,
              },
              ...(firmante?.subtituloRol
                ? [
                    {
                      text: firmante.subtituloRol,
                      fontSize: 7.5,
                      color: PALETTE.muted,
                      margin: [0, 1, 0, 0],
                    },
                  ]
                : []),
            ],
          },
        ],
        [
          {
            stack: [
              { text: "", margin: [0, 38, 0, 0] },
              {
                canvas: [
                  {
                    type: "line",
                    x1: 16,
                    y1: 0,
                    x2: 218,
                    y2: 0,
                    lineWidth: 0.8,
                    lineColor: PALETTE.muted,
                  },
                ],
              },
              {
                text: "Firma y sello",
                fontSize: 7.5,
                color: PALETTE.muted,
                alignment: "center",
                margin: [0, 2, 0, 8],
              },
              buildKeyValueRow("Aclaración:", aclaracion, { highlight: true }),
              buildKeyValueRow("DNI / Legajo:", documento),
              buildKeyValueRow("Cargo:", cargo),
              buildKeyValueRow("Fecha:", fecha),
            ],
          },
        ],
      ],
    },
    layout: createBoxTableLayout({
      paddingX: 8,
      paddingY: 5,
    }),
  };
}

function buildConformityAndSignaturesSection(data) {
  return {
    margin: [0, 10, 0, 0],
    unbreakable: true,
    stack: [
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                fillColor: PALETTE.zebraFill,
                stack: [
                  {
                    text: "DECLARACIÓN DE CONFORMIDAD Y RESPONSABILIDAD PATRIMONIAL",
                    fontSize: 7.5,
                    bold: true,
                    color: PALETTE.primary,
                    margin: [0, 0, 0, 2],
                  },
                  {
                    text: data.clausulaConformidad,
                    fontSize: 8,
                    color: PALETTE.text,
                    lineHeight: 1.25,
                  },
                ],
              },
            ],
          ],
        },
        layout: createBoxTableLayout({
          paddingX: 8,
          paddingY: 6,
        }),
      },
      {
        margin: [0, 10, 0, 0],
        columns: [
          {
            width: "*",
            ...buildSignatureBox(data.firmanteEntrega),
          },
          {
            width: 14,
            text: "",
          },
          {
            width: "*",
            ...buildSignatureBox(data.firmanteRecibe),
          },
        ],
      },
    ],
  };
}

/**
 * Crea la definición de documento A4 institucional para pdfmake a partir de un modelo normalizado
 * (o de datos crudos que se normalizan defensivamente con buildActaPatrimonialData).
 *
 * @param {object} actaInput Modelo devuelto por buildActaPatrimonialData o parámetros equivalentes.
 * @returns {object} docDefinition compatible con pdfmake.
 */
export function createActaPatrimonialDocDefinition(actaInput = {}) {
  const data =
    actaInput &&
    typeof actaInput === "object" &&
    actaInput.tituloDocumento &&
    actaInput.entrega &&
    actaInput.recepcion
      ? actaInput
      : buildActaPatrimonialData(actaInput);

  const watermark = data.esAnulado
    ? {
        text: "ANULADO",
        color: PALETTE.errorBorder,
        opacity: 0.09,
        bold: true,
      }
    : data.esPendiente
      ? {
          text: "PENDIENTE",
          color: PALETTE.warningBorder,
          opacity: 0.07,
          bold: true,
        }
      : undefined;

  return {
    info: {
      title: `${data.codigoReferencia} - ${data.organismoNombre}`,
      subject: data.tituloDocumento,
      author: data.organismoNombre,
      creator: data.organismoNombre,
    },
    pageSize: "A4",
    pageOrientation: "portrait",
    pageMargins: [36, 32, 36, 46],
    ...(watermark ? { watermark } : {}),
    defaultStyle: {
      font: "Roboto",
      fontSize: 8.5,
      color: PALETTE.text,
      lineHeight: 1.18,
    },
    footer: (currentPage, pageCount) => ({
      margin: [36, 8, 36, 0],
      stack: [
        {
          canvas: [
            {
              type: "line",
              x1: 0,
              y1: 0,
              x2: 523,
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
              text: `${data.organismoNombre} · Ref.: ${data.codigoReferencia} · Emitido: ${data.fechaHoraEmision}`,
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
      ...buildHeaderSection(data),
      buildPartiesSection(data),
      buildAssetsTableSection(data),
      buildObservationsSection(data),
      buildConformityAndSignaturesSection(data),
    ],
  };
}
