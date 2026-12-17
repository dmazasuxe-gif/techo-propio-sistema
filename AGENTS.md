<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Project Knowledge & Updates (Techo Propio Sistema)
> 📚 **DOCUMENTO TÉCNICO MAESTRO:** Toda la arquitectura, componentes, landing page, visor 3D, bot con chroma key, módulo contable y motor de PDFs están consolidados y documentados en **[`DOCUMENTACION_SISTEMA_MAZA_QUIROZ.md`](DOCUMENTACION_SISTEMA_MAZA_QUIROZ.md)**.

- **Visor 3D**: La landing page cuenta con un visor interactivo de modelos 3D (`.glb`). Hemos implementado una **barra de progreso de carga** y un **filtro de errores no fatales**. Si el archivo `.glb` (que idealmente debe pesar menos de 10MB) presenta un error menor o advertencia al cargar, el visor lo ignora o muestra un aviso con opción a "Cerrar mensaje", permitiendo que el modelo renderizado en el fondo se vea sin bloqueos.
- **Tarjetas de Modelos**: Las tarjetas que muestran la descripción de la vivienda (`ModeloCard.tsx`) implementan una funcionalidad de **"Leer más"** para expandir los textos largos, en lugar de cortarlos abruptamente, mejorando la usabilidad.
- **Personaje Bot con Video y Chroma Key en Vivo (`ChromaVideoAvatar.tsx` y `LandingChatbot.tsx`)**:
  - **Ubicación**: Anclado firmemente a la esquina inferior derecha (`bottom-2 right-1 sm:bottom-4 sm:right-3`) para no obstaculizar la información de la landing page.
  - **Procesador Chroma Key a 60fps**: Remueve el fondo verde en tiempo real mediante un `<canvas>` acelerado por hardware con despill (eliminación de halos verdes en piel/ropa) y proyecta una sombra de suelo dinámica debajo de los pies.
  - **Estabilidad de Aspecto y Sin Saltos**: El canvas se inicializa con dimensiones fijas (`width={475} height={690}` con `aspectRatio: "475 / 690"`). Esto previene desplazamientos iniciales de derecha a izquierda en la carga.
  - **Recorte Exacto y Margen de Mano**: El video `public/personaje-bot.mp4` tiene resolución panorámica (1280x720) con el personaje abarcando `X: 244 a 660`. Se encuadra con `sx = 210` y `sw = 475` para que la mano al saludar (en `X: 244`) nunca se corte.
  - **Bucle Continuo sin Desplazamiento**: En el video original, los primeros 0.48s tenían al personaje desfasado 80px a la derecha (`X: 612` vs `X: 532` del resto del video). Se implementó un bucle fluido de `0.55s` a `duration - 0.08s` junto con compensación de offset (`sx = 290` para `t < 0.48s`), asegurando que el personaje permanezca 100% estático en el píxel 322 en cualquier fotograma.
  - **Ventana de Chat**: El título principal de la ventana desplegable del chat es **`ASISTENTE VIRTUAL`** con estado *"En línea"*.
- **Visual Builder CMS (`LandingCMS.tsx` & `lib/landing_db.ts`)**:
  - Subpanel de **"Personajes y Avatar del Bot (Cuerpo Completo)"** en `/sistema` -> Landing Page -> Chatbot Inteligente.
  - Permite activar personajes, alternar "Fondo Verde", subir videos/fotos a Supabase (`/api/upload`) y eliminar personajes.
  - **Bocadillo Flotante Editable con Emojis**: Cada personaje cuenta con el campo `"Texto del Bocadillo (Globito)"` y una barra de emojis rápidos (`👋 🏠 💬 👷 🏗️ ✨ 🇵🇪 📞 💡`), sincronizado en tiempo real con la landing page.
- **Requisitos para Nuevos Videos del Bot**:
  - Formato: `.mp4` (H.264) con pantalla verde uniforme bien iluminada.
  - Peso recomendado: 1 a 5 MB para optimizar el consumo de datos y velocidad en smartphones.
  - En el panel `/sistema`, mantener marcada la casilla "Tiene pantalla verde".
- **Objetivo General**: Mantener la estabilidad de estas implementaciones sin sobreescribir la barra de progreso del visor 3D, el anclaje lateral del bot, ni las fórmulas de compensación de coordenadas en futuras actualizaciones.
- **Experiencia Móvil y Panel Administrador (Octubre 2026)**:
  - Interfaz nativa estilo iOS/iPadOS con barra superior de vidrio translúcido (`backdrop-blur-2xl`), soporte de safe-areas (`env(safe-area-inset-top)` y `env(safe-area-inset-bottom)`), y eliminación definitiva de la barra inferior de navegación para maximizar el área de trabajo en smartphones.
  - Drawer lateral deslizable con secciones agrupadas y microinteracciones táctiles hápticas.
  - Vista adaptativa de tarjetas en móvil para el listado de expedientes/beneficiarios en `ExpedientesView.tsx` evitando scroll horizontal en teléfonos.
- **Mejoras UX/UI de Registro**: Formularios con formato automático de fecha (auto-slashes) y consultas directas de DNI (sin modales secundarios) para un flujo de registro ininterrumpido.
- **Icono Web y PWA Nativo para iPhone (Apple Touch Icon)**:
  - Generado a partir del logo oficial en alta resolución (`MAZA QUIROZ CONSTRUCTORA`) con margen seguro (*safe area* de 12%) en un lienzo cuadrado 1:1, evitando que el *squircle* de iOS recorte bordes o tipografía.
  - Archivos: `public/apple-touch-icon.png`, `public/apple-touch-icon-precomposed.png`, `app/apple-icon.png`, `public/icon-192.png`, `public/icon-512.png`.
  - Configurado en `public/manifest.json` y `app/layout.tsx` con modo `standalone`, `apple-mobile-web-app-capable: yes` y `viewport-fit=cover`.
- **Limpieza de Cabecera en el Panel `/sistema`**:
  - Eliminado definitivamente el botón `+` ("Nuevo") de la cabecera superior de `app/sistema/page.tsx` que causaba redirecciones accidentales a la Ficha de Registro.
- **Módulo de Contabilidad Inteligente con IA (`DocumentosContables.tsx` y `/api/documentos-contables/procesar`)**:
  - **Lector Híbrido de Facturas (PDF y Fotos)**: Extractor nativo en memoria de streams PDF (`zlib.inflateSync`) que decodifica operadores `Tj` y `TJ`, resolviendo bloqueos de workers en Vercel Linux.
  - **Requisito de Bundling**: `pdf-parse` agregado a `serverExternalPackages` en `next.config.ts`.
  - **Reglas SUNAT Perú en Prompt**: Distingue rigurosamente el proveedor emisor (vendedor) frente a Constructora Maza Quiroz (cliente), extrayendo RUC (11 dígitos), emisor, monto decimal, fecha YYYY-MM-DD y el desglose íntegro de productos/cantidades en `concepto`.
  - **Almacenamiento Permanente**: Archivos subidos directamente a Supabase Storage (`documentos_beneficiarios/facturas/...`), garantizando URLs inmutables en `url_archivo`.
  - **Tratamiento de Facturas Previas de Telegram**: El bot anterior guardaba links temporales `api.telegram.org` que expiraban con 404. El sistema ahora detecta estos links y ofrece el botón "Adjuntar Archivo" para migrarlos a Supabase Storage definitivo.
  - **Entrega al Contador (Diciembre 2026)**: el banner "Alerta de Entrega al Contador" se eliminó. En la cabecera de Contabilidad hay una **campanita** (activa alertas en el celular/PC vía `public/sw-alertas.js` + `showNotification`) y un botón **calendario** para elegir el día fijo de cada mes (ej. todos los 20) y cuántos días antes avisar. Se guarda en `presupuesto_master` fila `config_contabilidad` (`/api/config-contabilidad`, protegida). Sin día fijo se usa la regla antigua de 25 días (`[ENTREGA_CONTADOR: YYYY-MM-DD]`). Al tocar la campanita el equipo se suscribe a **Web Push** (`lib/push.ts`, `/api/push/clave`, `/api/push/suscribir`; suscripciones en la fila `push_suscripciones`, claves VAPID en env `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` o, si faltan, generadas y guardadas en la fila `push_vapid`). **Vercel Cron** (`vercel.json`, 13:00 UTC = 8:00 Perú) llama `/api/cron/alertas-contador` (pública en proxy; exige `CRON_SECRET` si existe; máximo 1 aviso por día, fila `push_ultimo_aviso`). Avisa dentro de los días de anticipación elegidos; facturas atrasadas solo los lunes. Lógica compartida en `lib/contabilidad.ts`.
  - **Lectura de facturas (Diciembre 2026)**: los PDF se envían completos a OpenAI como `type: "file"` (la IA ve las páginas como imagen + el texto extraído), así se leen PDF escaneados o hechos con el celular. Las fotos se preparan en el navegador (`lib/factura-imagen.ts`): imagen principal ≤2200 px + acercamientos de cabecera (0–40 %) y totales (50–100 %) con `detail: "high"`, y lectura del **QR SUNAT** con `jsqr` (RUC|tipo|serie|número|IGV|total|fecha), que manda sobre lo leído por la IA. Si faltan RUC/monto/emisor/concepto/fecha/N° se hace una segunda lectura enfocada en esos datos.
  - **Subida con IA**: la factura se guarda automáticamente con su archivo al leerla (salvo duplicado RUC+N°); el formulario queda en modo edición para corregir.
  - **Acciones por fila**: Ver, Compartir (envía el ARCHIVO con `navigator.share({ files })` sin texto, porque WhatsApp iOS omite el archivo si hay texto; si el permiso del toque vence muestra un botón "Compartir archivo"; en PC ofrece Descargar), Descargar, Editar, Marcar entregado y Eliminar. Tabla con `table-fixed` desde `xl`; debajo de `xl`, tarjetas.
- **Fotos del predio en la ficha (Diciembre 2026)**: en la Ficha de Registro la casilla "Fotos de la Vivienda / Predio" (tipo `Fotografías del Predio`) acepta varias imágenes (se reducen a ≤2000 px antes de subir, `lib/fotos-ficha.ts`). `BeneficiaryFicha` las incrusta en el PDF (sección "Fotografías del Predio / Vivienda") como data URL y pone el distintivo "Con fotos / Sin fotos del predio" en la cabecera.
- **Asistente de voz de la ficha (Diciembre 2026)**: botón "Dictar ficha" en `FullRegistrationForm` (`AsistenteVozFicha.tsx`). Graba con MediaRecorder → `/api/asistente-ficha/transcribir` (OpenAI `gpt-4o-mini-transcribe`; si no hay clave usa el dictado del navegador) → `/api/asistente-ficha`, que usa **Claude** (`@anthropic-ai/sdk`, `claude-opus-5-5`, salida JSON estricta, fallbacks del servidor) si existe `ANTHROPIC_API_KEY`, y si no OpenAI (`gpt-4o-mini`). Catálogo de casillas y validación en `lib/asistente-ficha.ts` (DNI 8 dígitos, fechas DD/MM/AAAA, opciones exactas). Conversación guiada: pide el siguiente dato pendiente (`ORDEN_PREGUNTAS`), salta los que el usuario descarta (`omitir`), detecta silencio (1,6 s) para enviar solo y vuelve a escuchar tras responder (modo Conversación). Acciones: llenar casillas, agregar carga familiar, consultar DNI, guardar (usa el mismo submit del formulario), limpiar; botón Deshacer. Ambas rutas requieren sesión.
- **Descarga e Impresión Universal de Fichas en Móvil, Tablet y iPhone PWA (`lib/print-document.ts`)**:
  - **Problema en iPhone PWA instalada**: Al ejecutar `window.print()` dentro de una PWA de iOS (WebClip standalone añadida a inicio), WebKit activa `@media print` contrayendo la pantalla ("todo se encoge") pero cancela de inmediato al carecer de diálogo de AirPrint en modo standalone.
  - **Solución definitiva con Generación de PDF Real**: `lib/print-document.ts` utiliza renderizado sandbox con `html2canvas` (escala 2x Retina) y `jsPDF` (formato A4 multi-página) generando en memoria un archivo binario `.pdf` inmutable.
  - **Entrega nativa sin encoger la pantalla**:
    - En iPhone/iPad (PWA o Safari): Se invoca `navigator.share({ files: [pdfFile] })`, abriendo la hoja nativa de iOS para seleccionar "Guardar en Archivos", "WhatsApp", "Mail" o "Imprimir" con el PDF ya generado.
    - En PC / Escritorio: Descarga automática inmediata del archivo `.pdf` mediante `pdf.save(...)`.
  - **Archivos actualizados**: `BeneficiaryFicha.tsx`, `PresupuestoSheet.tsx`, `CronogramaObra.tsx`, `CronogramaMaestros.tsx`, `PlanosIngenieria.tsx` y `DocumentManager.tsx`.
