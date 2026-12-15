# DESIGN.md: Constructora Maza Quiroz

Sistema visual compartido por la portada pública (`/`) y el panel interno (`/sistema`).
Referencia elegida por el cliente: rivos.framer.website (calma de estudio de arquitectura, fotos grandes en marcos redondeados, píldoras, etiquetas tipo chip).

## Idea

- **Portada (modo Persuade):** fondo perla, tinta casi negra, la casa real al centro. Nada de sellos ni degradados de folleto.
- **Panel (modo Operate):** la misma lengua en tinta (fondo oscuro), organizada por flujo de trabajo.

## Color (tokens en `app/globals.css` → `@theme`)

| Token | Valor | Uso |
|---|---|---|
| `canvas` | `#F7F7F8` | Fondo de la portada |
| `surface` | `#FFFFFF` | Tarjetas |
| `ink` | `#17181A` | Texto, botones oscuros, marcos de foto, pie |
| `ink-soft` | `#5E6066` | Texto secundario (5.9:1 sobre canvas) |
| `ink-faint` | `#8B8D93` | Solo números de paso y marcadores, nunca texto de lectura |
| `accent` | `#B85C1B` | Punto de los chips, iconos pequeños; blanco sobre él = 4.6:1 |
| `accent-soft` | `#E58B47` | Acento sobre fondo oscuro |
| `accent-tint` | `#F3B27A` | Palabra resaltada del título sobre foto |

Panel: la clase `.theme-sistema` redefine `slate-*` (superficies tinta) y `sky-*`/`indigo-*` (acento cálido). Por eso todos los módulos heredan la paleta sin tocar su lógica. Los semánticos (esmeralda, ámbar, rosa, rojo) no cambian.

## Tipografía

- **Inter** con eje óptico (`next/font`, variable `--font-inter`), peso 500 para títulos y 400 para texto.
- Escala de la portada: hero 40/56/72px, títulos de sección 34/44/52px, texto 16–17px con interlineado 1.65.
- Tracking: títulos entre -0.03em y -0.035em (nunca por debajo de -0.04em); etiquetas en mayúscula +0.06em.
- Las cifras usan `tabular-nums`.
- El CMS puede cambiar la fuente y el color de cada texto (`config.fonts` / `config.colors` vía `getStyle`). En el menú flotante solo se aplica la fuente (`getFont`), porque el texto va sobre la foto.

## Forma

- Marcos de foto a sangre con margen de 8–12px: radio 28px (móvil) / 36px (escritorio).
- Tarjetas: 28–32px. Cajas internas: 18–24px. Botones y campos: píldora (`rounded-full`).
- Sin sombras decorativas: solo una sombra suave al pasar el mouse por las tarjetas que se pueden abrir.

## Componentes (`app/components/landing/ui.tsx`)

- `Chip`: etiqueta de sección "• NOMBRE". Va en la columna izquierda junto al título, no encima.
- `SectionHead`: chip a 4 columnas y título + subtítulo a 8 columnas.
- `PillLink`: botón píldora con un círculo de icono que gira -45° al pasar el mouse. Variantes: `light`, `dark`, `glass` (solo sobre foto) y `accent`.
- `RollText`: el texto del botón rueda hacia arriba al pasar el mouse.
- `RollingNumber`: dígitos rodantes para las cifras del CMS (`hero.stats`, `services.items[].statNum`).
- `RevealText`: revela un texto palabra por palabra con el scroll (disponible; hoy no se usa en ninguna sección).
- `AvnSection` (`app/components/landing/AvnSection.tsx`): proyectos de vivienda nueva, con botones píldora a PDF, imágenes, videos o enlaces.
- `Rise`: aparición suave al entrar en pantalla.

## Movimiento

- Curva única `--ease-out-expo` = `cubic-bezier(0.16, 1, 0.3, 1)`.
- Portada: 0.5–1s para entradas y 1.6s para los dígitos. Panel: 150–300ms.
- Todo respeta `prefers-reduced-motion` (los dígitos y el revelado se muestran fijos).

## Estructura de la portada (ids del menú, no cambiar)

`#consulta-estado` · `#servicios` · `#proyectos-avn` · `#modelos-3d` · `#proceso` (incluye la banda con foto) · `#proyectos` · `#nosotros` · `#contacto`

## Proyectos AVN (reemplaza a "El Estándar")

- Datos en `content.avn` (`AvnSection` en `lib/landing_db.ts`): textos de la sección y lista de proyectos, cada uno con foto, estado, ubicación, descripción y recursos (`pdf` | `image` | `video` | `link`).
- Los enlaces antiguos a `#estandar` del menú y del pie se convierten solos a `#proyectos-avn` (`normalizeNavLinks`).
- Se edita en Sistema → Contenido de la web (`AvnEditor.tsx`). Los archivos suben directo a Supabase (bucket `modelos-3d`, carpeta `avn/`) con `/api/storage/signed-upload` y `purpose: "avn"`.
- Sin proyectos, la web muestra el mensaje `emptyText` con un botón de WhatsApp.

## Navegación del panel (`NAV_GROUPS` en `Sidebar.tsx`)

- **Inicio:** Resumen
- **Expedientes:** Nueva postulación, Beneficiarios, Expediente técnico, Documentos, Consulta DNI
- **Obra y costos:** Cronograma de pagos, Maestros de obra, Contabilidad
- **Sitio web:** Contenido de la web, Modelos 3D

El encabezado muestra siempre "Grupo / Módulo".

## Lo que no se toca

- La barra de progreso del visor 3D (`Visor3DModal`, `ModelViewerWrapper`).
- El anclaje y el chroma key del bot (`LandingChatbot`, `ChromaVideoAvatar`).
- Todos los campos del CMS (`LandingContent`) y sus overrides de fuente y color.
