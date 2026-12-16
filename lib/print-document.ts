import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";

/**
 * Utilidad universal para generar, descargar e imprimir cualquier ficha o documento en PDF real (.pdf).
 * Compatible al 100% con:
 * - iPhone y iPad en Modo App / PWA instalada en pantalla de inicio (WebClip standalone)
 * - Navegador Safari Móvil y Chrome en teléfonos y tablets
 * - Computadoras de escritorio (Windows, Mac, Linux)
 * 
 * Resuelve definitivamente el problema de que la pantalla se encoja en iPhone PWA debido a window.print()
 * y entrega directamente un archivo PDF nativo mediante la hoja de compartir de iOS ("Guardar en Archivos" / WhatsApp)
 * o descarga automática del archivo .pdf en computadoras.
 */

export async function printHtmlDocument(options: {
  title: string;
  htmlContent: string;
}): Promise<void> {
  if (typeof window === "undefined") return;

  const { title, htmlContent } = options;
  const cleanTitle = title.replace(/[\\/:*?"<>|]/g, "_").trim() || "Ficha_Techo_Propio";
  const fileName = `${cleanTitle}.pdf`;

  // 1. Toast visual discreto mientras se procesa el PDF
  const toast = document.createElement("div");
  toast.id = "techo-propio-pdf-toast";
  toast.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;background:#090d16;color:#ffffff;padding:12px 20px;border-radius:18px;border:1px solid rgba(56,189,248,0.4);box-shadow:0 20px 30px -10px rgba(0,0,0,0.7);font-family:system-ui,-apple-system,sans-serif;font-size:13px;font-weight:600;backdrop-filter:blur(16px);">
      <svg style="animation:spin 1s linear infinite;width:18px;height:18px;color:#38bdf8;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
        <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
      </svg>
      <span>Generando archivo PDF...</span>
    </div>
    <style>
      @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    </style>
  `;
  toast.style.position = "fixed";
  toast.style.bottom = "24px";
  toast.style.left = "50%";
  toast.style.transform = "translateX(-50%)";
  toast.style.zIndex = "999999999";
  toast.style.transition = "opacity 0.25s ease";
  document.body.appendChild(toast);

  const removeToast = () => {
    if (toast.parentNode) {
      toast.style.opacity = "0";
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 250);
    }
  };

  // 2. Contenedor sandbox fuera de pantalla (renderiza el contenido sin afectar el viewport ni encoger la pantalla)
  const sandbox = document.createElement("div");
  sandbox.id = "techo-propio-pdf-render-sandbox";
  sandbox.style.position = "fixed";
  sandbox.style.top = "0";
  sandbox.style.left = "-99999px";
  sandbox.style.width = "794px"; // 210mm a 96 DPI (ancho exacto A4 estándar)
  sandbox.style.background = "#ffffff";
  sandbox.style.color = "#0f172a";
  sandbox.style.padding = "24px 28px";
  sandbox.style.margin = "0"; // las plantillas a veces ponen margin en body
  sandbox.style.boxSizing = "border-box";
  sandbox.style.zIndex = "-999999";
  sandbox.style.overflow = "visible";

  // Extraer estilos CSS
  const styleMatches = htmlContent.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || [];
  let stylesBlock = styleMatches.join("\n");
  stylesBlock = stylesBlock.replace(/@page\s*\{[^}]*\}/gi, "");
  // Las reglas para html/body de la plantilla se aplican al contenedor del PDF
  // (si no, la letra, el color y el tamaño base de la ficha se pierden)
  stylesBlock = stylesBlock.replace(/(^|[\s,}>])(html|body)(?=\s*[{,.:#\[\s>])/g, "$1#techo-propio-pdf-render-sandbox");

  // Extraer cuerpo HTML
  const bodyMatch = htmlContent.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  let bodyInner = bodyMatch ? bodyMatch[1] : htmlContent;
  bodyInner = bodyInner.replace(/<script[\s\S]*?<\/script>/gi, "");

  sandbox.innerHTML = `
    ${stylesBlock}
    <style>
      #techo-propio-pdf-render-sandbox {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
      }
      #techo-propio-pdf-render-sandbox * {
        box-sizing: border-box !important;
      }
    </style>
    <div class="pdf-inner-content">
      ${bodyInner}
    </div>
  `;

  document.body.appendChild(sandbox);

  try {
    // Esperar fuentes e imágenes (logos, fotos) antes de capturar
    await Promise.race([
      Promise.all([
        document.fonts?.ready,
        ...Array.from(sandbox.querySelectorAll("img")).map((img) =>
          img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = () => r(null); })
        ),
      ]),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
    await new Promise((r) => setTimeout(r, 60));

    // Bloques que no deben partirse entre páginas (filas, campos, títulos, firmas…)
    const SCALE = 2;
    const sandboxTop = sandbox.getBoundingClientRect().top;
    const blocks = Array.from(
      sandbox.querySelectorAll<HTMLElement>(
        "tr, h1, h2, h3, h4, p, li, img, .field, .section-title, .header, .sign-area, .footer, .notes-box, .card, .kpi, [data-pdf-keep]"
      )
    )
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { top: (r.top - sandboxTop) * SCALE, bottom: (r.bottom - sandboxTop) * SCALE };
      })
      .filter((b) => b.bottom - b.top > 2);

    // 3. Captura gráfica de alta resolución (2x escala Retina)
    const canvas = await html2canvas(sandbox, {
      scale: SCALE,
      useCORS: true,
      logging: false,
      backgroundColor: "#ffffff",
      windowWidth: 794,
    });

    // 4. Generación de PDF multi-página A4 (210mm x 297mm)
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    const pdfWidth = 210;
    const pdfHeight = 297;
    const marginMm = 10;
    const pxPerMm = canvas.width / pdfWidth;
    const usablePx = Math.floor((pdfHeight - marginMm * 2) * pxPerMm);

    // Cortes de página: nunca a la mitad de una fila o de una casilla
    const cuts: number[] = [0];
    let start = 0;
    while (canvas.height - start > usablePx) {
      let y = start + usablePx;
      for (let guard = 0; guard < 50; guard++) {
        const hit = blocks.find((bk) => bk.top < y - 1 && bk.bottom > y + 1 && bk.bottom - bk.top < usablePx * 0.9);
        if (!hit || hit.top <= start + usablePx * 0.35) break;
        y = Math.floor(hit.top) - 2;
      }
      cuts.push(y);
      start = y;
    }
    cuts.push(canvas.height);

    for (let i = 0; i < cuts.length - 1; i++) {
      const sliceH = cuts[i + 1] - cuts[i];
      if (sliceH < 4) continue;
      const page = document.createElement("canvas");
      page.width = canvas.width;
      page.height = sliceH;
      const pctx = page.getContext("2d")!;
      pctx.fillStyle = "#ffffff";
      pctx.fillRect(0, 0, page.width, page.height);
      pctx.drawImage(canvas, 0, cuts[i], canvas.width, sliceH, 0, 0, canvas.width, sliceH);
      if (i > 0) pdf.addPage();
      pdf.addImage(page.toDataURL("image/jpeg", 0.95), "JPEG", 0, marginMm, pdfWidth, sliceH / pxPerMm);
      if (cuts.length > 2) {
        pdf.setFontSize(8);
        pdf.setTextColor(148, 163, 184);
        pdf.text(`Página ${i + 1} de ${cuts.length - 1}`, pdfWidth - 12, pdfHeight - 5, { align: "right" });
      }
    }

    const pdfBlob = pdf.output("blob");
    const pdfFile = new File([pdfBlob], fileName, { type: "application/pdf" });

    // 5. Detección de móvil / tablet / PWA standalone
    const isMobileDevice =
      /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    if (
      isMobileDevice &&
      typeof navigator !== "undefined" &&
      navigator.canShare &&
      navigator.canShare({ files: [pdfFile] })
    ) {
      removeToast();
      try {
        await navigator.share({
          files: [pdfFile],
          title: cleanTitle,
          text: `Ficha: ${cleanTitle}`,
        });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") {
          return; // Usuario canceló la acción en el menú
        }
      }
    }

    // 6. En escritorio o fallback: Guardado directo del archivo PDF
    pdf.save(fileName);
  } catch (err) {
    console.error("Error al generar PDF con jsPDF:", err);
    fallbackOpen(fileName, htmlContent);
  } finally {
    removeToast();
    if (sandbox.parentNode) {
      sandbox.parentNode.removeChild(sandbox);
    }
  }
}

function fallbackOpen(title: string, htmlContent: string) {
  try {
    const cleanHtml = htmlContent.replace(/<script[\s\S]*?<\/script>/gi, "");
    const blob = new Blob([cleanHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (e) {
    console.error("Error en fallback:", e);
  }
}
