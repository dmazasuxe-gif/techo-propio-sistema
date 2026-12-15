import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
import { getLandingConfig, updateLandingConfig } from '@/lib/landing_db';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function GET() {
  try {
    const config = await getLandingConfig(supabaseAdmin);
    return NextResponse.json(config);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch config' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const content = body?.content || body; // Fallback in case client sends direct content
    if (!content || typeof content !== 'object' || Array.isArray(content)) {
      return NextResponse.json({ error: 'Contenido inválido' }, { status: 400 });
    }
    const updated = await updateLandingConfig(content, supabaseAdmin);
    if (!updated) {
      return NextResponse.json({ error: 'Failed to update config' }, { status: 500 });
    }
    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to process request' }, { status: 500 });
  }
}
