/* Distribución paramétrica de una vivienda Techo Propio.
   A partir del frente (largo), fondo (ancho), espesor de muro y número de dormitorios
   calcula ambientes, muros (con vanos de puertas y ventanas) y el mobiliario.
   Lo usan el visor 3D, los metrados y el presupuesto, para que todo coincida.

   Coordenadas: x = frente (0 → largo), z = fondo (0 = fachada → ancho), en metros, a ejes. */

import type { Dimensiones } from '@/app/types';

export type RoomKind = 'sala' | 'cocina' | 'bano' | 'dormitorio' | 'pasadizo';

export interface Room {
  kind: RoomKind;
  name: string;
  x0: number; z0: number; x1: number; z1: number;
}

export interface Opening {
  at: number;      // posición a lo largo del muro (desde su inicio), centro del vano
  width: number;
  kind: 'door' | 'window';
  sill?: number;   // alféizar (ventanas)
  head?: number;   // altura del dintel
}

export interface Wall {
  ax: number; az: number; bx: number; bz: number; // eje
  exterior: boolean;
  openings: Opening[];
}

export interface Furniture {
  type:
    | 'cama2' | 'cama1' | 'velador' | 'ropero'
    | 'sofa' | 'mesaCentro' | 'comedor'
    | 'cocinaMueble' | 'refri'
    | 'inodoro' | 'lavamanos' | 'ducha'
    | 'lavadero' | 'puertaPrincipal';
  x: number; z: number; rot: number; // rot en radianes alrededor de Y
}

export interface Layout {
  rooms: Room[];
  walls: Wall[];
  furniture: Furniture[];
  avisos: string[];
  murosInternosMl: number; // metros lineales de muros interiores
  veredaPosterior: number; // profundidad de la vereda trasera
}

const BANO_W = 1.5;
const HALL = 0.9;
const DORM_MIN = 2.3;
const COCINA_MIN = 1.8;
const SALA_MIN = 2.6;

export function generarDistribucion(d: Dimensiones): Layout {
  const L = Math.max(3, d.largo);
  const A = Math.max(3, d.ancho);
  const N = Math.max(1, Math.round(d.habitaciones || 1));
  const avisos: string[] = [];

  // Primero se ubican dormitorios atrás (junto a cocina y baño); los que no entran van adelante, al lado de la sala.
  let back = N;
  while (back > 0 && L - BANO_W - back * DORM_MIN < COCINA_MIN) back--;
  const front = N - back;
  let salaW = L - front * DORM_MIN;
  if (front > 0 && salaW < SALA_MIN) {
    salaW = Math.max(2.0, L - front * 2.0);
    avisos.push(`El frente de ${L.toFixed(2)} m es justo para ${N} dormitorios: algunos ambientes quedan por debajo del mínimo recomendado.`);
  }

  // Pasadizo solo cuando hay dormitorios adelante (para que nadie pase por otro dormitorio)
  const hall = front > 0 ? HALL : 0;
  const avail = A - hall;
  const frontDepth = Math.max(Math.min(Math.max(avail * 0.5, 2.3), avail - 2.2), avail * 0.4);
  const hz0 = frontDepth;
  const hz1 = frontDepth + hall;
  if (A - hz1 < 2.25 || (front > 0 && hz0 < 2.25)) {
    avisos.push(`Con ${A.toFixed(2)} m de fondo y ${N} ${N === 1 ? 'dormitorio' : 'dormitorios'} los ambientes quedan angostos; considera más fondo.`);
  }
  const rooms: Room[] = [];
  const furniture: Furniture[] = [];
  const walls: Wall[] = [];

  // Frente: sala-comedor + dormitorios delanteros
  rooms.push({ kind: 'sala', name: 'Sala - Comedor', x0: 0, z0: 0, x1: front > 0 ? salaW : L, z1: hz1 });
  const fW = front > 0 ? (L - salaW) / front : 0;
  for (let i = 0; i < front; i++) {
    rooms.push({ kind: 'dormitorio', name: '', x0: salaW + i * fW, z0: 0, x1: salaW + (i + 1) * fW, z1: hz0 });
  }
  if (hall > 0) rooms.push({ kind: 'pasadizo', name: 'Pasadizo', x0: salaW, z0: hz0, x1: L, z1: hz1 });

  // Fondo: cocina + baño + dormitorios traseros
  const cocinaW = Math.max(1.6, L - BANO_W - back * DORM_MIN);
  const bW = back > 0 ? (L - cocinaW - BANO_W) / back : 0;
  rooms.push({ kind: 'cocina', name: 'Cocina', x0: 0, z0: hz1, x1: cocinaW, z1: A });
  rooms.push({ kind: 'bano', name: 'SS.HH.', x0: cocinaW, z0: hz1, x1: cocinaW + BANO_W, z1: A });
  for (let i = 0; i < back; i++) {
    const x0 = cocinaW + BANO_W + i * bW;
    rooms.push({ kind: 'dormitorio', name: '', x0, z0: hz1, x1: x0 + bW, z1: A });
  }
  // Numerar dormitorios
  let n = 1;
  for (const r of rooms) {
    if (r.kind !== 'dormitorio') continue;
    r.name = n === 1 ? 'Dormitorio principal' : `Dormitorio ${n}`;
    n++;
  }

  /* ── Muros exteriores ── */
  const win = (at: number, width: number): Opening => ({ at, width, kind: 'window', sill: 1.0, head: 2.1 });
  const door = (at: number, width: number): Opening => ({ at, width, kind: 'door', head: 2.1 });

  // Fachada (z = 0): puerta principal + ventana de sala + ventana de cada dormitorio delantero
  const fachada: Opening[] = [door(Math.min(1.0, salaW / 2), 0.9)];
  const salaX1 = front > 0 ? salaW : L;
  if (salaX1 > 2.4) fachada.push(win(salaX1 * 0.62, Math.min(1.6, salaX1 * 0.4)));
  for (let i = 0; i < front; i++) fachada.push(win(salaW + (i + 0.5) * fW, Math.min(1.2, fW * 0.5)));
  walls.push({ ax: 0, az: 0, bx: L, bz: 0, exterior: true, openings: fachada });

  // Posterior (z = A): puerta a patio desde cocina, ventanas de cocina, baño y dormitorios
  const post: Opening[] = [door(Math.min(0.75, cocinaW / 2), 0.8)];
  if (cocinaW > 1.9) post.push(win(cocinaW * 0.68, Math.min(1.0, cocinaW * 0.35)));
  post.push({ at: cocinaW + BANO_W / 2, width: 0.6, kind: 'window', sill: 1.6, head: 2.1 });
  for (let i = 0; i < back; i++) post.push(win(cocinaW + BANO_W + (i + 0.5) * bW, Math.min(1.2, bW * 0.5)));
  walls.push({ ax: 0, az: A, bx: L, bz: A, exterior: true, openings: post });

  walls.push({ ax: 0, az: 0, bx: 0, bz: A, exterior: true, openings: [] });
  walls.push({ ax: L, az: 0, bx: L, bz: A, exterior: true, openings: [] });

  /* ── Muros interiores ── */
  let interior = 0;
  const addInt = (w: Omit<Wall, 'exterior'>) => {
    walls.push({ ...w, exterior: false });
    interior += Math.hypot(w.bx - w.ax, w.bz - w.az);
  };
  if (front > 0) {
    // sala | dormitorios delanteros
    addInt({ ax: salaW, az: 0, bx: salaW, bz: hz0, openings: [] });
    // dormitorios delanteros | pasadizo (una puerta por dormitorio)
    addInt({
      ax: salaW, az: hz0, bx: L, bz: hz0,
      openings: Array.from({ length: front }, (_, i) => door(i * fW + Math.min(0.6, fW / 2), 0.8)),
    });
    for (let i = 1; i < front; i++) addInt({ ax: salaW + i * fW, az: 0, bx: salaW + i * fW, bz: hz0, openings: [] });
  }
  // zona social/pasadizo | fondo (cocina abierta, puertas del baño y dormitorios)
  const fondoOps: Opening[] = [door(cocinaW / 2, Math.min(1.2, cocinaW - 0.4)), door(cocinaW + BANO_W / 2, 0.7)];
  for (let i = 0; i < back; i++) fondoOps.push(door(cocinaW + BANO_W + i * bW + Math.min(0.6, bW / 2), 0.8));
  addInt({ ax: 0, az: hz1, bx: L, bz: hz1, openings: fondoOps });
  addInt({ ax: cocinaW, az: hz1, bx: cocinaW, bz: A, openings: [] });
  addInt({ ax: cocinaW + BANO_W, az: hz1, bx: cocinaW + BANO_W, bz: A, openings: [] });
  for (let i = 1; i < back; i++) {
    const x = cocinaW + BANO_W + i * bW;
    addInt({ ax: x, az: hz1, bx: x, bz: A, openings: [] });
  }

  /* ── Mobiliario ── */
  const t = d.espesorMuro / 2;
  const bedrooms = rooms.filter((r) => r.kind === 'dormitorio');
  bedrooms.forEach((r, i) => {
    const w = r.x1 - r.x0, depth = r.z1 - r.z0;
    const doble = i === 0 && w >= 2.6;
    const isFront = r.z0 === 0;
    const bedLen = 1.95;
    // cabecera contra el muro exterior (fachada o posterior)
    const zHead = isFront ? t : r.z1 - t;
    const zBed = isFront ? zHead + bedLen / 2 : zHead - bedLen / 2;
    if (depth < 2.25 && w >= 2.05) {
      // ambiente angosto: la cama va a lo largo, con la cabecera contra el muro lateral
      furniture.push({ type: doble ? 'cama2' : 'cama1', x: r.x1 - t - bedLen / 2, z: (r.z0 + r.z1) / 2, rot: -Math.PI / 2 });
      return;
    }
    const xBed = r.x0 + w / 2 + (w > 2.8 ? 0.25 : 0);
    furniture.push({ type: doble ? 'cama2' : 'cama1', x: xBed, z: zBed, rot: isFront ? 0 : Math.PI }); // cabecera contra el muro exterior
    if (w > 2.3) furniture.push({ type: 'velador', x: xBed - (doble ? 1.0 : 0.75), z: isFront ? zHead + 0.25 : zHead - 0.25, rot: 0 });
    if (depth > 2.6) furniture.push({ type: 'ropero', x: r.x1 - t - 0.3, z: isFront ? r.z1 - 0.7 : r.z0 + 0.7, rot: -Math.PI / 2 });
  });

  const sala = rooms[0];
  furniture.push({ type: 'sofa', x: sala.x0 + t + 0.45, z: Math.min(1.9, (sala.z1) * 0.45), rot: Math.PI / 2 });
  furniture.push({ type: 'mesaCentro', x: sala.x0 + t + 1.35, z: Math.min(1.9, sala.z1 * 0.45), rot: 0 });
  furniture.push({ type: 'comedor', x: Math.max(sala.x0 + 1.4, sala.x1 - 1.0), z: sala.z1 - 1.0, rot: 0 });

  const coc = rooms.find((r) => r.kind === 'cocina')!;
  furniture.push({ type: 'cocinaMueble', x: coc.x0 + t + 0.3, z: (coc.z0 + coc.z1) / 2 + 0.1, rot: Math.PI / 2 });
  furniture.push({ type: 'refri', x: coc.x1 - t - 0.35, z: coc.z0 + 0.45, rot: -Math.PI / 2 });

  const ba = rooms.find((r) => r.kind === 'bano')!;
  const bcx = (ba.x0 + ba.x1) / 2;
  furniture.push({ type: 'ducha', x: bcx, z: ba.z1 - t - 0.45, rot: 0 });
  furniture.push({ type: 'inodoro', x: ba.x0 + t + 0.3, z: (ba.z0 + ba.z1) / 2, rot: Math.PI / 2 });
  furniture.push({ type: 'lavamanos', x: ba.x1 - t - 0.2, z: (ba.z0 + ba.z1) / 2 - 0.1, rot: -Math.PI / 2 });

  // Exterior: lavadero de fibra de vidrio sobre la vereda posterior, junto a la puerta de la cocina
  const vereda = 1.2;
  furniture.push({ type: 'lavadero', x: Math.min(L - 0.5, 0.75 + 1.1), z: A + t + 0.35, rot: Math.PI });

  return { rooms, walls, furniture, avisos, murosInternosMl: interior, veredaPosterior: vereda };
}

/** Metros lineales de muros (exteriores + interiores), para metrados y presupuesto */
export function longitudMuros(d: Dimensiones): number {
  return 2 * (d.largo + d.ancho) + generarDistribucion(d).murosInternosMl;
}
