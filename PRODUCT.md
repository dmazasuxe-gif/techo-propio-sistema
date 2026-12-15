# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Familias postulantes** al programa Techo Propio (Construcción en Sitio Propio) en Perú, sobre todo de la región San Martín (Moyobamba, Jepelacio, Shucshuyacu). Llegan desde el celular, a menudo por WhatsApp o redes, con poca experiencia en trámites. Quieren saber si califican, qué documentos necesitan, cuánto les cuesta y en qué va su expediente.
- **Equipo interno de Constructora Maza Quiroz** (varias personas): usa el panel `/sistema` por igual para (a) inscribir beneficiarios, subir sus documentos y actualizar el estado del trámite, y (b) controlar obra y costos: cronogramas de obra y de maestros, presupuestos/APUs, planos, financieras y contabilidad. Lo usan en computadora y también en el celular (PWA instalada en iPhone).

## Product Purpose
Constructora Maza Quiroz es una Entidad Técnica autorizada por el Fondo MIVIVIENDA. El portal público capta familias para el Bono Familiar Habitacional y les permite consultar su expediente por DNI; el panel interno gestiona todo el ciclo: inscripción → evaluación del lote → aprobación del bono → construcción y entrega. Éxito: más familias inscritas por WhatsApp/formulario y un equipo que encuentra y actualiza la información sin perderse.

## Positioning
Constructora local con obras entregadas en San Martín que se encarga de todo el trámite técnico y administrativo ante el Fondo MIVIVIENDA, con visor 3D de los modelos de vivienda y consulta pública del expediente por DNI.

## Operating Context
- Contacto principal por WhatsApp; afiche promocional; visitas técnicas al lote.
- Macro de Excel que sincroniza beneficiarios con la API.
- Documentos: DNI, título de propiedad (SUNARP), fichas, presupuestos, cronogramas y planos en PDF.

## Capabilities and Constraints
- Next.js 16 + React 19 + Tailwind 4, Vercel, Supabase. Sesión con cookie firmada; API protegida (ver `proxy.ts`).
- **Todo el contenido de la portada es editable desde el CMS** (`/sistema` → Landing; `lib/landing_db.ts`). El rediseño cambia la presentación, nunca los campos ni su edición. Las cifras (incluida la cuota/aporte) deben seguir editables desde el sistema.
- Visor 3D (`app/components/3d`) con barra de progreso: no se reemplaza.
- Bot con personaje en video chroma key (`ChromaVideoAvatar.tsx`, `LandingChatbot.tsx`): se conserva con su anclaje y fórmulas de recorte.
- Generación de PDFs (`lib/print-document.ts`) y PWA para iPhone.

## Brand Commitments
- Nombre: Constructora Maza Quiroz (Constructora & ET).
- Se mantienen sí o sí: el **logo actual**, el **bot con personaje** y el **visor 3D**.
- El naranja de la marca no es obligatorio.
- Referencia visual elegida por el dueño: https://rivos.framer.website

## Evidence on Hand
- Fotos reales de obras (Proyecto Shucshuyacu, Jepelacio, Moyobamba) y textos en el CMS.
- Modelos 3D de vivienda de 42 m² y 36 m².
- Afiche promocional y teléfono de WhatsApp en el CMS.
- No hay testimonios ni cifras auditadas: no inventar.

## Product Principles
1. La familia debe entender en segundos qué es, si califica y cómo empezar (WhatsApp / inscripción).
2. Confianza con evidencia real (obras entregadas, Entidad Técnica autorizada), sin promesas infladas.
3. El dueño controla el contenido: el diseño se adapta a lo que escriba en el CMS.
4. El panel agrupa el trabajo por flujo (expedientes ↔ obra y costos), con la misma lógica visual que la portada.

## Accessibility & Inclusion
Usuarios mayormente en celulares de gama media con datos móviles; textos claros en español, botones grandes, buen contraste.
