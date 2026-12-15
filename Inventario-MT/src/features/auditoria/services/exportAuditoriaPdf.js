// Servicio de exportación de auditoría a PDF para ventanas móviles (30 / 60 días).
import { env } from "@/lib/env";
import { auditoriaService } from "@/services";
import { downloadActaPdf } from "@/features/comprobantes/pdf/pdfClient";
import { createAuditoriaPdfDocDefinition } from "@/features/auditoria/pdf/auditoriaPdfTemplate";
import { buildAuditEntityResolver } from "@/features/auditoria/services/auditoriaEntityResolver";

function formatLocalIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeList(result) {
  const payload = result?.payload ?? result;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.rows)) return payload.rows;
  return [];
}

/**
 * Consulta la auditoría de los últimos `days` días y descarga el reporte PDF institucional.
 * @param {{
 *   days?: number,
 *   usuarioMap?: Map<string, object>|Record<string, object>|null,
 *   retentionDays?: number,
 * }} [options]
 * @returns {Promise<{exported: boolean, count: number, filename?: string}>}
 */
export async function exportAuditoriaPdf({
  days = 30,
  usuarioMap = null,
  retentionDays = env.auditRetentionDays,
} = {}) {
  const safeDays =
    Number.isFinite(Number(days)) && Number(days) > 0
      ? Math.floor(Number(days))
      : 30;
  const safeRetentionDays =
    Number.isFinite(Number(retentionDays)) && Number(retentionDays) > 0
      ? Math.floor(Number(retentionDays))
      : env.auditRetentionDays;

  const now = new Date();
  const fromDate = new Date(now);
  fromDate.setDate(fromDate.getDate() - safeDays);

  const fromIsoDate = formatLocalIsoDate(fromDate);
  const todayIsoDate = formatLocalIsoDate(now);

  const response = await auditoriaService.getAll({
    createdAt__gte: `${fromIsoDate}T00:00:00`,
    noPagination: true,
    order: "createdAt",
    direction: "DESC",
  });

  const rows = normalizeList(response);
  if (rows.length === 0) {
    return { exported: false, count: 0 };
  }

  const resolver = await buildAuditEntityResolver(rows, { usuarioMap });
  const docDefinition = createAuditoriaPdfDocDefinition({
    rows,
    days: safeDays,
    fromDate,
    toDate: now,
    emittedAt: now,
    usuarioMap,
    resolver,
    retentionDays: safeRetentionDays,
  });

  const filename = `auditoria-ultimos-${safeDays}-dias-${todayIsoDate}.pdf`;
  await downloadActaPdf(docDefinition, filename);

  return {
    exported: true,
    count: rows.length,
    filename,
  };
}
