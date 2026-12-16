import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { obtenerShowroom } from '@/lib/showroom-db';
import { showroomPublico, slugify } from '@/lib/showroom';
import { getLandingConfig } from '@/lib/landing_db';
import { supabaseAdmin } from '@/lib/supabase-admin';
import ShowroomVista from '@/app/components/showroom/ShowroomVista';

// Los estados y precios de los lotes cambian desde el panel: siempre se lee la versión al día
export const dynamic = 'force-dynamic';

async function cargar(slugRaw: string) {
  try {
    return await obtenerShowroom(slugify(slugRaw));
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const s = await cargar(slug);
  if (!s) return { title: 'Showroom no encontrado' };
  const disp = s.lotes.filter((l) => l.estado === 'disponible').length;
  return {
    title: `${s.nombre} — Showroom 3D | Constructora Maza Quiroz`,
    description: `Recorre en 3D el proyecto ${s.nombre}${s.ubicacion ? ` en ${s.ubicacion}` : ''}: ${s.lotes.length} lotes, ${disp} disponibles. Mira medidas, área y precio de cada lote.`,
  };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await cargar(slug);
  if (!s) notFound();

  let telefono = s.whatsapp || '';
  let logo: string | null = null;
  try {
    const cfg = await getLandingConfig(supabaseAdmin);
    if (!telefono) telefono = (cfg?.content?.hero?.phone || '').replace(/\D/g, '');
    logo = cfg?.content?.nav?.logoImage || null;
  } catch {
    /* sin teléfono de respaldo */
  }
  // el número puede venir con o sin el código de Perú (+51)
  const wpp = telefono ? (telefono.length === 11 && telefono.startsWith('51') ? telefono : `51${telefono}`) : '';

  return <ShowroomVista showroom={showroomPublico(s)} whatsapp={wpp} logo={logo} />;
}
