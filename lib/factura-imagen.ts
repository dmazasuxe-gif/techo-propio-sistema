"use client";
// Prepara la foto de una factura en el navegador antes de enviarla a la IA:
// - la achica si pesa mucho (Vercel no acepta más de ~4.5 MB por envío)
// - saca dos acercamientos ("zoom"): la cabecera (emisor, RUC, N°) y la parte de totales
// - intenta leer el código QR de SUNAT (RUC|tipo|serie|número|IGV|total|fecha|...)
import jsQR from "jsqr";

export interface FacturaPreparada { archivo: File; zoomSup?: File; zoomInf?: File; qr?: string }

const esImagen = (f: File) => /^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);

function aJpeg(canvas: HTMLCanvasElement, nombre: string, calidad = 0.86): Promise<File | undefined> {
  return new Promise((r) => canvas.toBlob((b) => r(b ? new File([b], nombre, { type: "image/jpeg" }) : undefined), "image/jpeg", calidad));
}

function recorte(src: CanvasImageSource, w: number, h: number, y0: number, y1: number, anchoMax: number): HTMLCanvasElement {
  const sh = Math.round(h * (y1 - y0));
  const k = Math.min(1, anchoMax / w) ;
  const c = document.createElement("canvas");
  c.width = Math.round(w * k);
  c.height = Math.round(sh * k);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, Math.round(h * y0), w, sh, 0, 0, c.width, c.height);
  return c;
}

/** Busca el QR probando la imagen entera y sus partes (el QR suele estar abajo) a varios tamaños. */
function leerQr(src: CanvasImageSource, w: number, h: number): string | undefined {
  const zonas: [number, number, number, number][] = [
    [0, 0, 1, 1], [0, 0.5, 1, 1], [0, 0.55, 0.5, 1], [0.5, 0.55, 1, 1], [0, 0, 1, 0.5], [0.25, 0.4, 0.75, 1],
  ];
  for (const lado of [1400, 900]) {
    for (const [x0, y0, x1, y1] of zonas) {
      const sw = w * (x1 - x0), sh = h * (y1 - y0);
      const k = Math.min(1, lado / Math.max(sw, sh));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(sw * k));
      c.height = Math.max(1, Math.round(sh * k));
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(src, w * x0, h * y0, sw, sh, 0, 0, c.width, c.height);
      const d = ctx.getImageData(0, 0, c.width, c.height);
      const r = jsQR(d.data, c.width, c.height, { inversionAttempts: "attemptBoth" });
      if (r?.data && r.data.includes("|")) return r.data.slice(0, 500);
    }
  }
  return undefined;
}

export async function prepararFactura(file: File): Promise<FacturaPreparada> {
  if (!esImagen(file)) {
    if (file.size > 4 * 1024 * 1024) {
      throw new Error("El PDF pesa más de 4 MB. Vuelve a exportarlo más liviano o sube una foto de la factura.");
    }
    return { archivo: file };
  }
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) {
    if (file.size > 4 * 1024 * 1024) throw new Error("No se pudo abrir la foto. Prueba tomándola en JPG.");
    return { archivo: file };
  }
  const { width: w, height: h } = bitmap;
  let qr: string | undefined;
  try { qr = leerQr(bitmap, w, h); } catch { /* sin QR */ }

  // imagen principal (máx. 2200 px): suficiente para leer letras pequeñas
  const k = Math.min(1, 2200 / Math.max(w, h));
  const main = document.createElement("canvas");
  main.width = Math.round(w * k);
  main.height = Math.round(h * k);
  const mctx = main.getContext("2d")!;
  mctx.imageSmoothingQuality = "high";
  mctx.drawImage(bitmap, 0, 0, main.width, main.height);
  const base = file.name.replace(/\.[^.]+$/, "");
  const archivo = file.size < 1.5 * 1024 * 1024 && /jpe?g|png|webp/i.test(file.type) ? file : (await aJpeg(main, base + ".jpg")) || file;

  // acercamientos: cabecera (0–40 %) y totales (50–100 %)
  const zoomSup = await aJpeg(recorte(bitmap, w, h, 0, 0.4, 1800), base + "_cabecera.jpg", 0.85);
  const zoomInf = await aJpeg(recorte(bitmap, w, h, 0.5, 1, 1800), base + "_totales.jpg", 0.85);
  bitmap.close?.();
  return { archivo, zoomSup, zoomInf, qr };
}
