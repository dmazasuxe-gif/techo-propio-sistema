import { safeEqual } from './auth-session';

// Clave para la macro de Excel (cabecera `x-api-key`). No hay valor por defecto:
// si EXCEL_API_KEY no está configurada en Vercel, el acceso queda cerrado.
export function isValidExcelApiKey(request: Request): boolean {
  const expected = process.env.EXCEL_API_KEY;
  if (!expected || expected.length < 24) {
    console.error('EXCEL_API_KEY no está configurada (mínimo 24 caracteres).');
    return false;
  }
  const provided = request.headers.get('x-api-key') ?? '';
  return safeEqual(provided, expected);
}
