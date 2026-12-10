// Cliente PDF diferido (lazy): carga pdfmake y sus fuentes virtuales solo al emitir o previsualizar un comprobante.

let pdfMakePromise = null;

/**
 * Extrae el diccionario de fuentes virtuales (VFS) sin asumir una única forma de exportación entre versiones de pdfmake.
 * Soporta pdfmake v0.2.x (pdfMake.vfs) y v0.3.x (export directo del mapa de archivos .ttf).
 * @param {unknown} vfsModule
 * @returns {Record<string, string>|null}
 */
function extractVfsDictionary(vfsModule) {
  if (!vfsModule || typeof vfsModule !== "object") return null;

  const candidates = [
    vfsModule.pdfMake?.vfs,
    vfsModule.default?.pdfMake?.vfs,
    vfsModule.vfs,
    vfsModule.default?.vfs,
    vfsModule.default,
    vfsModule,
  ];

  for (const candidate of candidates) {
    if (
      candidate &&
      typeof candidate === "object" &&
      !Array.isArray(candidate) &&
      Object.keys(candidate).some((key) => /\.ttf$/i.test(key))
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Resuelve la instancia ejecutable de pdfmake a partir del módulo importado dinámicamente.
 * @param {unknown} pdfMakeModule
 * @returns {object|null}
 */
function resolvePdfMakeInstance(pdfMakeModule) {
  const candidates = [
    pdfMakeModule?.default,
    pdfMakeModule?.pdfMake,
    pdfMakeModule,
    typeof globalThis !== "undefined" ? globalThis.pdfMake : null,
  ];

  for (const candidate of candidates) {
    if (candidate && typeof candidate.createPdf === "function") {
      return candidate;
    }
  }

  return null;
}

/**
 * Normaliza un nombre de archivo PDF seguro para descarga local.
 * @param {string} [filename]
 * @param {string} [fallbackBase]
 * @returns {string}
 */
export function sanitizePdfFilename(
  filename,
  fallbackBase = "acta-patrimonial",
) {
  const raw = String(filename ?? "").trim() || fallbackBase;
  const withoutExt = raw.replace(/\.pdf$/i, "");
  const safeBase =
    withoutExt
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || fallbackBase;

  return `${safeBase}.pdf`;
}

/**
 * Obtiene un Blob PDF compatible tanto con pdfmake v0.3.x (basado en promesas) como con v0.2.x (basado en callbacks).
 * @param {object} pdfDoc Documento creado mediante pdfMake.createPdf(docDefinition).
 * @returns {Promise<Blob>}
 */
function resolvePdfBlob(pdfDoc) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const resolveOnce = (blob) => {
      if (settled) return;
      settled = true;
      if (blob instanceof Blob) {
        resolve(blob);
      } else {
        reject(new Error("No fue posible generar el archivo PDF."));
      }
    };
    const rejectOnce = (err) => {
      if (settled) return;
      settled = true;
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    try {
      const maybePromise = pdfDoc.getBlob((blob) => {
        resolveOnce(blob);
      });

      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(resolveOnce, rejectOnce);
      }
    } catch (error) {
      rejectOnce(error);
    }
  });
}

/**
 * Dispara una descarga directa de un Blob en el navegador mediante un enlace efímero.
 * @param {Blob} blob
 * @param {string} filename
 */
function triggerBrowserBlobDownload(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = sanitizePdfFilename(filename);
    anchor.rel = "noopener";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 10000);
  }
}

/**
 * Carga e inicializa pdfmake bajo demanda (0 KB en el paquete inicial de la aplicación).
 * La promesa queda memorizada tras la primera carga exitosa y se libera si ocurre un fallo de red.
 * @returns {Promise<{createPdf: Function}>}
 */
export function loadPdfMake() {
  if (!pdfMakePromise) {
    pdfMakePromise = (async () => {
      const [pdfMakeModule, vfsModule] = await Promise.all([
        import("pdfmake/build/pdfmake"),
        import("pdfmake/build/vfs_fonts"),
      ]);

      const instance = resolvePdfMakeInstance(pdfMakeModule);
      if (!instance) {
        throw new Error(
          "No se pudo inicializar el motor de generación de documentos PDF.",
        );
      }

      const vfs = extractVfsDictionary(vfsModule);
      if (vfs) {
        if (typeof instance.addVirtualFileSystem === "function") {
          instance.addVirtualFileSystem(vfs);
        } else {
          instance.vfs = vfs;
        }
      }

      return instance;
    })().catch((error) => {
      pdfMakePromise = null;
      throw error;
    });
  }

  return pdfMakePromise;
}

/**
 * Genera una URL de objeto (blob:) lista para previsualizar el comprobante en un elemento iframe.
 * El consumidor es responsable de revocar la URL con URL.revokeObjectURL cuando deje de utilizarla.
 * @param {object} docDefinition
 * @returns {Promise<string>}
 */
export async function getActaPdfBlobUrl(docDefinition) {
  const pdfMake = await loadPdfMake();
  const pdfDoc = pdfMake.createPdf(docDefinition);
  const blob = await resolvePdfBlob(pdfDoc);
  return URL.createObjectURL(blob);
}

/**
 * Genera y descarga el comprobante PDF con el nombre de archivo indicado.
 * @param {object} docDefinition
 * @param {string} [filename]
 * @returns {Promise<void>}
 */
export async function downloadActaPdf(
  docDefinition,
  filename = "acta-patrimonial.pdf",
) {
  const safeFilename = sanitizePdfFilename(
    filename,
    docDefinition?.info?.title || "acta-patrimonial",
  );
  const pdfMake = await loadPdfMake();
  const pdfDoc = pdfMake.createPdf(docDefinition);

  if (typeof pdfDoc.download === "function") {
    const maybePromise = pdfDoc.download(safeFilename);
    if (maybePromise && typeof maybePromise.then === "function") {
      await maybePromise;
      return;
    }
    return;
  }

  const blob = await resolvePdfBlob(pdfDoc);
  triggerBrowserBlobDownload(blob, safeFilename);
}

/**
 * Genera el comprobante PDF y lo abre en una nueva pestaña del navegador.
 * Si el navegador bloquea la ventana emergente, descarga automáticamente el archivo como respaldo.
 * @param {object} docDefinition
 * @param {{filename?: string}} [options]
 * @returns {Promise<{opened: boolean, fallbackDownload: boolean}>}
 */
export async function openActaPdf(docDefinition, options = {}) {
  const fallbackFilename = sanitizePdfFilename(
    options?.filename || docDefinition?.info?.title || "acta-patrimonial",
  );

  // Se abre la pestaña de forma sincrónica antes de esperar la carga diferida para evitar bloqueos de ventanas emergentes.
  let popup = null;
  if (typeof window !== "undefined" && typeof window.open === "function") {
    try {
      popup = window.open("", "_blank");
      if (popup && popup.document) {
        popup.document.title = "Generando comprobante PDF...";
        popup.document.body.innerHTML =
          '<p style="font-family: Inter, Arial, sans-serif; font-size: 14px; color: #17212B; padding: 24px;">Generando comprobante patrimonial en formato PDF...</p>';
      }
    } catch {
      popup = null;
    }
  }

  try {
    const pdfMake = await loadPdfMake();
    const pdfDoc = pdfMake.createPdf(docDefinition);
    const blob = await resolvePdfBlob(pdfDoc);

    if (popup && !popup.closed) {
      const objectUrl = URL.createObjectURL(blob);
      try {
        popup.opener = null;
      } catch {
        // Algunos navegadores restringen la reasignación de opener; la navegación continúa siendo segura.
      }
      popup.location.replace(objectUrl);

      setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 120000);

      return { opened: true, fallbackDownload: false };
    }

    triggerBrowserBlobDownload(blob, fallbackFilename);
    return { opened: false, fallbackDownload: true };
  } catch (error) {
    if (popup && !popup.closed) {
      try {
        popup.close();
      } catch {
        // Ignorar errores al cerrar pestaña auxiliar tras fallo de generación.
      }
    }
    throw error;
  }
}
