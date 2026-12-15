---
version: 1
slug: "app-page-tsx"
primary_target: "app/page.tsx"
related_targets: ["app/components/3d/ModelosViviendaSection.tsx"]
---

Scope: portada pública (app/page.tsx) + sección 3D (app/components/3d/ModelosViviendaSection.tsx, ModeloCard.tsx). Mode: Persuade.
Audience: familias postulantes a Techo Propio, desde el celular. Job: entender la oferta, consultar su expediente por DNI y escribir por WhatsApp.
Proof: obras reales (CMS projects), Entidad Técnica autorizada, modelos 3D reales. Sin testimonios ni cifras inventadas.
Constraints: todo texto e imagen sale del CMS (LandingContent) con getStyle(); visor 3D, bot y anuncio se conservan; cifras editables.

## Direction contract
THESIS: Una constructora de vivienda social presentada con la calma de un estudio de arquitectura: la casa real y la familia al centro, no el folleto saturado de sellos que el rubro siempre publica.
OWN-WORLD: Lienzo gris perla #F7F7F8, tinta #17181A, superficies blancas, paneles tinta; un solo acento cálido #B85C1B/#E58B47 solo en el punto de las etiquetas, el resaltado del título y el foco. Inter óptico 500 con tracking -0.025em; marcos redondeados 32px, tarjetas 24-28px, botones píldora; etiquetas de sección como chip "• NOMBRE" en columna lateral.
STORY: La familia ve su futura casa, entiende que el Estado subsidia y que Maza Quiroz tramita todo, consulta su DNI o abre WhatsApp, recorre el modelo 3D, ve el paso a paso y obras entregadas, y cierra en la banda de contacto.
FIRST VIEWPORT: Marco de foto a sangre con márgenes de 8-12px y radio 32px a casi toda la altura; menú píldora flotante centrado arriba con botón blanco de WhatsApp; título grande abajo a la izquierda con subtítulo y dos píldoras (Consultar estado DNI, WhatsApp); cifras del CMS abajo a la izquierda con contador rodante y tarjeta flotante abajo a la derecha hacia los modelos 3D.
FORM: Referencia del cliente aplicada entera. seed: none (pinned) "el diseño del landing page quiero que se vea así como este ejemplo https://rivos.framer.website/ ... utilizando animaciones colores tipografías pero no desbarates mi landing page"
FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
Signature motion: contadores de dígitos rodantes en las cifras; texto de la declaración de calidad que se revela palabra por palabra al hacer scroll; texto de botones que rueda al pasar el mouse.
