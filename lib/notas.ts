/* El campo `notas` del beneficiario guarda dos cosas:
   - el texto de "Notas y observaciones" que escribe el usuario, y
   - los datos técnicos del expediente (dimensiones, cronograma de obra…) como JSON.
   Estas funciones leen y escriben cada parte sin pisar la otra. */

type Datos = Record<string, unknown>;

function parse(notas: string | undefined | null): { texto: string; datos: Datos; esJson: boolean } {
  const raw = (notas || '').trim();
  if (raw.startsWith('{')) {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        return { texto: typeof obj.observaciones === 'string' ? obj.observaciones : '', datos: obj, esJson: true };
      }
    } catch { /* no es JSON: es texto */ }
  }
  return { texto: notas || '', datos: {}, esJson: false };
}

/** Texto de observaciones escrito por el usuario (nunca el JSON técnico) */
export function textoNotas(notas: string | undefined | null): string {
  return parse(notas).texto;
}

/** Dato técnico guardado en las notas (dimensiones, cronogramaObra…) */
export function datoNotas<T = unknown>(notas: string | undefined | null, key: string): T | undefined {
  return parse(notas).datos[key] as T | undefined;
}

/** Cambia el texto de observaciones conservando los datos técnicos */
export function conTextoNotas(notas: string | undefined | null, texto: string): string {
  const p = parse(notas);
  if (!p.esJson) return texto;
  return JSON.stringify({ ...p.datos, observaciones: texto });
}

/** Guarda un dato técnico conservando el texto de observaciones */
export function conDatoNotas(notas: string | undefined | null, key: string, value: unknown): string {
  const p = parse(notas);
  const datos: Datos = p.esJson ? { ...p.datos } : p.texto.trim() ? { observaciones: p.texto } : {};
  datos[key] = value;
  return JSON.stringify(datos);
}
