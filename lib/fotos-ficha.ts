"use client";

import type { DocumentoAdjunto } from "@/app/types";

/** Tipo de documento usado para las fotos del terreno / vivienda. */
export const TIPO_FOTO_PREDIO = "Fotografías del Predio";

const EXT_IMAGEN = /\.(jpe?g|png|webp|gif|heic|heif|bmp)(\?|#|$)/i;

export function esImagen(d: Pick<DocumentoAdjunto, "nombre" | "url">): boolean {
  const url = d.url || "";
  return url.startsWith("data:image/") || EXT_IMAGEN.test(d.nombre || "") || EXT_IMAGEN.test(url);
}

/** Fotos del predio con imagen visible (para ponerlas en la ficha PDF). */
export function fotosDelPredio(documentos: DocumentoAdjunto[] | undefined): DocumentoAdjunto[] {
  return (documentos || []).filter((d) => d.tipo === TIPO_FOTO_PREDIO && !!d.url && esImagen(d));
}

function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo abrir la imagen"));
    img.src = src;
  });
}

function aJpeg(img: HTMLImageElement, max: number, calidad: number): string {
  const escala = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * escala));
  c.height = Math.max(1, Math.round(img.naturalHeight * escala));
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", calidad);
}

/**
 * Descarga una foto y la devuelve como data URL JPEG reducida, lista para
 * dibujarse dentro del PDF (evita problemas de CORS en html2canvas).
 * Devuelve null si no se pudo leer.
 */
export async function fotoParaPdf(url: string, max = 1400): Promise<string | null> {
  let objUrl: string | null = null;
  try {
    let src = url;
    if (!url.startsWith("data:")) {
      const res = await fetch(url, { mode: "cors" });
      if (!res.ok) return null;
      objUrl = URL.createObjectURL(await res.blob());
      src = objUrl;
    }
    const img = await cargarImagen(src);
    return aJpeg(img, max, 0.85);
  } catch {
    return null;
  } finally {
    if (objUrl) URL.revokeObjectURL(objUrl);
  }
}

/**
 * Reduce una foto del celular antes de subirla (las fotos de 8–12 MB superan
 * el límite de subida). Si no es imagen o no se puede leer, devuelve el archivo tal cual.
 */
export async function reducirFoto(file: File, max = 2000): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 1.2 * 1024 * 1024) return file;
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await cargarImagen(objUrl);
    const dataUrl = aJpeg(img, max, 0.85);
    const blob = await (await fetch(dataUrl)).blob();
    const nombre = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], nombre, { type: "image/jpeg" });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}
