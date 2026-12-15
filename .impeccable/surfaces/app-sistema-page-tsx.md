---
version: 1
slug: "app-sistema-page-tsx"
primary_target: "app/sistema/page.tsx"
related_targets: ["app/components/Sidebar.tsx"]
---

Scope: panel /sistema (app/sistema/page.tsx, app/components/Sidebar.tsx, LoginScreen, tema compartido de módulos). Mode: Operate.
Audience: equipo interno, en oficina y en campo desde el celular (PWA). Job: inscribir y seguir expedientes y controlar obra y costos, por igual.
Constraints: no cambiar lógica ni datos de los módulos; reorganizar navegación por flujo; misma lengua visual que la portada.

## Direction contract
THESIS: El panel es el reverso en tinta de la portada: la misma tipografía, píldoras y chips, organizado por flujo de trabajo (expedientes, obra y costos, sitio web) en vez de una lista plana de módulos.
OWN-WORLD: Lienzo tinta #111113, paneles #18181B, líneas #26262A, texto #EDEDEF y #A1A1A8; acento cálido único #B85C1B para acción primaria y selección, #E58B47 en texto sobre oscuro; semánticos esmeralda/ámbar/rosa intactos. Inter en todo; chips de grupo; radios 12-20px.
STORY: El usuario entra, ve el resumen, elige un flujo en la barra lateral agrupada, trabaja en el módulo con encabezado claro de dónde está, y vuelve a la portada o cierra sesión desde el pie.
FIRST VIEWPORT: Barra lateral fija con logo, tres grupos de flujo con chip, ítem activo en píldora con acento; encabezado con migas (grupo / módulo) y acciones; contenido del módulo a ancho completo.
FORM: Derivado de la referencia fijada por el cliente para la portada, traducido a Operate. seed: none (pinned) "quiero que trabajes en el rediseño de mi landing page y en el diseño y organización de mi sistema para que sea mucho mas facil de usar y que todo tenga correlación"
FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
