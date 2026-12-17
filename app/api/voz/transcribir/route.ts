import { NextResponse } from "next/server";

// Convierte la grabación de voz del asistente de la ficha en texto (OpenAI).
// Protegida por proxy.ts (requiere sesión).

export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024;
const PISTA =
  "Dictado de una ficha de registro Techo Propio en Perú: nombres, apellidos, DNI de 8 dígitos, " +
  "fechas de nacimiento, celular, estado civil, departamento, provincia, distrito, manzana, lote, linderos en metros.";

async function transcribir(audio: File, modelo: string) {
  const fd = new FormData();
  fd.append("file", audio, audio.name || "voz.webm");
  fd.append("model", modelo);
  fd.append("language", "es");
  fd.append("prompt", PISTA);
  return fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: fd,
  });
}

export async function POST(req: Request) {
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "sin_transcriptor" }, { status: 503 });
  }
  let audio: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("audio");
    audio = f instanceof File ? f : null;
  } catch {
    /* cuerpo inválido */
  }
  if (!audio || audio.size < 800) return NextResponse.json({ error: "No escuché nada. Mantén el micrófono un poco más." }, { status: 400 });
  if (audio.size > MAX_BYTES) return NextResponse.json({ error: "La grabación es muy larga. Dicta por partes." }, { status: 413 });

  try {
    let res = await transcribir(audio, "gpt-4o-mini-transcribe");
    if (!res.ok && res.status !== 401 && res.status !== 429) res = await transcribir(audio, "whisper-1");
    if (!res.ok) {
      console.error("Transcripción falló:", res.status);
      return NextResponse.json({ error: "No pude convertir tu voz en texto. Intenta de nuevo." }, { status: 502 });
    }
    const data = await res.json();
    return NextResponse.json({ texto: typeof data?.text === "string" ? data.text.trim() : "" });
  } catch (e) {
    console.error("Transcripción:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No pude convertir tu voz en texto. Intenta de nuevo." }, { status: 502 });
  }
}
