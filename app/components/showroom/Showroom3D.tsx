"use client";

/* Visor 3D de lotizaciones con estilo de render:
   - el plano se pinta en alta resolución sobre el terreno: césped con franjas de corte en
     cada lote, número en círculo, área y medidas de cada lado (quedan fijos en el suelo),
     pistas de asfalto con vereda y bordillo, estacionamientos de adoquín con autos;
   - alrededor, pasto con detalle y un bosque; cerco vivo en el perímetro;
   - el estado de cada lote se muestra con un velo de color; el lote elegido lleva un marcador. */

import React, { useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  ESTADO_META, areaPoligono, centroide, extensionShowroom, funcionAltura, puntoEnPoligono,
  type EstadoLote, type Showroom, type XY,
} from "@/lib/showroom";

export interface Showroom3DHandle {
  vistaGeneral: () => void;
  vistaPlanta: () => void;
  irALote: (id: string) => void;
}

type Datos = Pick<Showroom, "lotes" | "geo" | "terreno">;

interface Props {
  showroom: Datos;
  seleccionado: string | null;
  onSeleccionar: (id: string | null) => void;
  filtro?: EstadoLote | "todos";
  fondo?: string;
  className?: string;
  controlRef?: React.Ref<Showroom3DHandle>;
  /** clases de posición de la brújula dentro del visor */
  brujulaClass?: string;
  /** fracción de la altura que se sube el centro de la vista (para que una hoja inferior no tape el lote) */
  subirVista?: number;
}

interface LoteObj {
  velo: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  borde: THREE.LineLoop;
  bordeMat: THREE.LineBasicMaterial;
  centro: THREE.Vector3;
  estado: EstadoLote;
}

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** Generador pseudoaleatorio con semilla: todo queda siempre en el mismo lugar */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Ángulo legible (nunca de cabeza) para un texto que sigue la dirección (dx, dy) del lienzo */
function anguloLegible(dx: number, dy: number) {
  let a = Math.atan2(dy, dx);
  if (a > Math.PI / 2) a -= Math.PI;
  if (a <= -Math.PI / 2) a += Math.PI;
  return a;
}

/** Lienzo de pasto que se repite (detalle fino alrededor del proyecto) */
function texturaPasto(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#7d9a4f";
  g.fillRect(0, 0, 512, 512);
  const r = rng(11);
  for (let i = 0; i < 90; i++) {
    const x = r() * 512, y = r() * 512, rad = 20 + r() * 70;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    const tono = r() > 0.5 ? "rgba(98,128,58,0.35)" : "rgba(150,165,95,0.28)";
    grd.addColorStop(0, tono);
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { g.save(); g.translate(ox, oy); g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); g.restore(); }
  }
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = r() > 0.5 ? "rgba(60,85,35,0.22)" : "rgba(190,200,130,0.16)";
    g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 3);
  }
  return c;
}

/** Fondo de cielo degradado */
function texturaCielo(horizonte: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 4; c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, "#9fbfdc");
  grd.addColorStop(0.55, "#cddde8");
  grd.addColorStop(1, horizonte);
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default function Showroom3D({
  showroom, seleccionado, onSeleccionar, filtro = "todos", fondo = "#e4e9e6", className, controlRef,
  brujulaClass = "bottom-3 left-3", subirVista = 0,
}: Props) {
  const subirRef = useRef(subirVista);
  const hostRef = useRef<HTMLDivElement>(null);
  const brujulaRef = useRef<HTMLDivElement>(null);
  const pintarRef = useRef<() => void>(() => {});
  const onSelRef = useRef(onSeleccionar);
  useEffect(() => { onSelRef.current = onSeleccionar; }, [onSeleccionar]);
  const api = useRef<{
    lotes: Map<string, LoteObj>;
    volar: (pos: THREE.Vector3, target: THREE.Vector3) => void;
    general: () => void;
    planta: () => void;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    hovered: string | null;
    setHover: (id: string | null) => void;
    marcar: (id: string | null) => void;
    encuadre: () => void;
    redibujar: () => void;
  } | null>(null);

  // La escena se reconstruye solo si cambia la geometría o el terreno (no el estado ni el precio)
  const claveGeo = JSON.stringify([showroom.lotes.map((l) => [l.id, l.mz, l.lt, l.poly, l.area]), showroom.geo, showroom.terreno]);
  const estados = useRef(showroom.lotes);
  useEffect(() => { estados.current = showroom.lotes; }, [showroom.lotes]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const [lotesGeo, geo, terreno] = JSON.parse(claveGeo) as [[string, string, string, XY[], number][], Showroom["geo"], Showroom["terreno"]];
    if (!lotesGeo.length) return;

    const ext = extensionShowroom({ lotes: lotesGeo.map(([, , , poly]) => ({ poly })) as Showroom["lotes"], geo });
    const anchoSitio = ext.maxX - ext.minX, altoSitio = ext.maxY - ext.minY;
    const largo = Math.max(anchoSitio, altoSitio);
    const margen = Math.max(90, 1.4 * largo);
    const cx = (ext.minX + ext.maxX) / 2, cy = (ext.minY + ext.maxY) / 2;
    const W = anchoSitio + 2 * margen, H = altoSitio + 2 * margen;
    const h = funcionAltura(terreno, ext);
    const mundo = (x: number, y: number, dz = 0) => new THREE.Vector3(x - cx, h(x, y) + dz, -(y - cy));
    const fuente = getComputedStyle(host).getPropertyValue("--font-inter").trim() || "Arial";

    /* ── Renderizador ── */
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";
    host.appendChild(renderer.domElement);
    const aniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());

    const scene = new THREE.Scene();
    scene.background = texturaCielo(fondo);
    const dVista = (largo / 2 + 8) / Math.tan(THREE.MathUtils.degToRad(19));
    scene.fog = new THREE.Fog(fondo, dVista + largo * 0.5, dVista + largo * 0.5 + margen * 1.2);

    const camera = new THREE.PerspectiveCamera(38, 1, 0.5, (W + H) * 3);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minDistance = 10;
    controls.maxDistance = dVista * 1.8;
    controls.screenSpacePanning = false;

    /* ── Luces: sol cálido con sombras suaves y cielo ── */
    scene.add(new THREE.HemisphereLight(0xdfeaf5, 0x5d6a40, 1.25));
    const sol = new THREE.DirectionalLight(0xfff0d6, 2.6);
    sol.position.set(largo * 0.45, largo * 0.95, largo * 0.3);
    sol.castShadow = true;
    const sc = sol.shadow.camera as THREE.OrthographicCamera;
    const rs = largo * 0.72 + 20;
    sc.left = -rs; sc.right = rs; sc.top = rs; sc.bottom = -rs; sc.near = 1; sc.far = largo * 4 + 100;
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.bias = -0.0003;
    sol.shadow.normalBias = 0.5;
    sol.shadow.radius = 3;
    scene.add(sol);

    /* ── Terreno de alrededor (pasto que se repite, con detalle) ── */
    const pasto = new THREE.CanvasTexture(texturaPasto());
    pasto.colorSpace = THREE.SRGBColorSpace;
    pasto.wrapS = pasto.wrapT = THREE.RepeatWrapping;
    pasto.repeat.set(W / 14, H / 14);
    pasto.anisotropy = aniso;
    const paso = Math.max(1, Math.max(W, H) / 200);
    const tGeo = new THREE.PlaneGeometry(W, H, Math.min(300, Math.ceil(W / paso)), Math.min(300, Math.ceil(H / paso)));
    tGeo.rotateX(-Math.PI / 2);
    {
      const pos = tGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) pos.setY(i, h(pos.getX(i) + cx, -pos.getZ(i) + cy) - 0.06);
      tGeo.computeVertexNormals();
    }
    const tMesh = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({ map: pasto, roughness: 1, metalness: 0 }));
    tMesh.receiveShadow = true;
    scene.add(tMesh);

    /* ── El proyecto pintado en alta resolución ── */
    const pad = 3;
    const sx0 = ext.minX - pad, sy1 = ext.maxY + pad;
    const SW = anchoSitio + 2 * pad, SH = altoSitio + 2 * pad;
    const ppm = Math.min(34, 4096 / Math.max(SW, SH)); // píxeles por metro
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(SW * ppm);
    canvas.height = Math.round(SH * ppm);
    const g = canvas.getContext("2d")!;
    const P = ([x, y]: XY): [number, number] => [(x - sx0) * ppm, (sy1 - y) * ppm];
    const camino = (poly: XY[]) => {
      g.beginPath();
      poly.forEach((p, i) => (i ? g.lineTo(...P(p)) : g.moveTo(...P(p))));
      g.closePath();
    };
    const azar = rng(7);
    // grano (asfalto, césped, adoquín): un patrón pequeño que se repite, en una sola pasada
    const patrones = new Map<string, CanvasPattern>();
    const grano = (poly: XY[], colores: string[], densidad: number, tam: number) => {
      const clave = colores.join("|") + densidad + "|" + tam;
      let pat = patrones.get(clave);
      if (!pat) {
        const t = document.createElement("canvas");
        t.width = t.height = 256;
        const tg = t.getContext("2d")!;
        const n = Math.min(30000, (256 * 256) / densidad);
        for (let i = 0; i < n; i++) {
          tg.fillStyle = colores[(azar() * colores.length) | 0];
          tg.fillRect(azar() * 256, azar() * 256, tam * (0.6 + azar()), tam * (0.6 + azar()));
        }
        pat = g.createPattern(t, "repeat")!;
        patrones.set(clave, pat);
      }
      g.save(); camino(poly); g.fillStyle = pat; g.fill(); g.restore();
    };

    // áreas comunes dentro del perímetro
    if (geo.perimetro) {
      camino(geo.perimetro); g.fillStyle = "#8aa95c"; g.fill();
      grano(geo.perimetro, ["rgba(70,95,40,0.18)", "rgba(180,195,120,0.14)"], 18, Math.max(1, ppm * 0.08));
    }
    // pistas: asfalto con grano, vereda y bordillo
    for (const v of geo.vias) {
      camino(v); g.fillStyle = "#4b4e53"; g.fill();
      grano(v, ["rgba(255,255,255,0.07)", "rgba(0,0,0,0.12)", "rgba(120,120,120,0.10)"], 3, Math.max(1, ppm * 0.05));
      g.save(); camino(v); g.clip();
      g.lineJoin = "round";
      g.strokeStyle = "#f3f1ec"; g.lineWidth = 2 * 1.25 * ppm; camino(v); g.stroke(); // línea de borde
      g.strokeStyle = "#d9d5cc"; g.lineWidth = 2 * 1.1 * ppm; camino(v); g.stroke();  // vereda
      g.strokeStyle = "#bdb8ad"; g.lineWidth = 2 * 1.1 * ppm; g.setLineDash([0.04 * ppm, 0.96 * ppm]); camino(v); g.stroke(); g.setLineDash([]); // juntas
      g.strokeStyle = "#9c978d"; g.lineWidth = 2 * 0.12 * ppm; camino(v); g.stroke(); // borde exterior
      g.restore();
    }
    // estacionamientos: adoquín claro con líneas blancas
    for (const v of geo.estacionamientos) {
      camino(v); g.fillStyle = "#b9b4a9"; g.fill();
      grano(v, ["rgba(255,255,255,0.12)", "rgba(0,0,0,0.08)"], 4, Math.max(1, ppm * 0.06));
      g.lineWidth = Math.max(1.5, ppm * 0.12); g.strokeStyle = "#fbfaf6"; camino(v); g.stroke();
    }
    // áreas verdes: césped tupido con arbustos
    for (const v of geo.verdes) {
      camino(v); g.fillStyle = "#5f8f3c"; g.fill();
      grano(v, ["rgba(40,70,25,0.30)", "rgba(140,180,90,0.25)"], 6, Math.max(1, ppm * 0.1));
      g.save(); camino(v); g.clip();
      const xs = v.map((p) => P(p)[0]), ys = v.map((p) => P(p)[1]);
      const nA = Math.min(500, Math.round(areaPoligono(v) / 2));
      for (let i = 0; i < nA; i++) {
        const x = Math.min(...xs) + azar() * (Math.max(...xs) - Math.min(...xs));
        const y = Math.min(...ys) + azar() * (Math.max(...ys) - Math.min(...ys));
        const r = (0.25 + azar() * 0.35) * ppm;
        g.fillStyle = azar() > 0.5 ? "#456f2b" : "#6e9e44";
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
    for (const v of geo.otros) {
      camino(v); g.fillStyle = "#a9805c"; g.fill();
      g.save(); camino(v); g.clip();
      g.strokeStyle = "rgba(255,255,255,0.25)"; g.lineWidth = Math.max(1, ppm * 0.03);
      for (let k = 0; k < canvas.width + canvas.height; k += 0.45 * ppm) { g.beginPath(); g.moveTo(k, 0); g.lineTo(0, k); g.stroke(); }
      g.restore();
    }

    // lotes: césped con franjas de corte, borde blanco, número, área y medidas
    for (const [, mz, lt, poly, area] of lotesGeo) {
      // eje largo del lote
      let mejor = 0, ang = 0;
      poly.forEach((p, i) => {
        const [ax, ay] = P(p), [bx, by] = P(poly[(i + 1) % poly.length]);
        const d = Math.hypot(bx - ax, by - ay);
        if (d > mejor) { mejor = d; ang = Math.atan2(by - ay, bx - ax); }
      });
      g.save(); camino(poly); g.clip();
      g.fillStyle = "#6c9a3c"; g.fill();
      const [ccx, ccy] = P(centroide(poly));
      g.translate(ccx, ccy); g.rotate(ang);
      const ancho = 1.4 * ppm;
      for (let k = -40; k < 40; k++) {
        g.fillStyle = k % 2 ? "rgba(255,255,255,0.07)" : "rgba(30,60,15,0.07)";
        g.fillRect(-60 * ppm, k * ancho, 120 * ppm, ancho);
      }
      g.restore();
      grano(poly, ["rgba(40,70,20,0.16)", "rgba(170,200,110,0.12)"], 10, Math.max(1, ppm * 0.07));
      g.lineWidth = Math.max(1.5, ppm * 0.13); g.strokeStyle = "#f7f5ef"; g.lineJoin = "miter"; camino(poly); g.stroke();

      // medidas de cada lado
      const [cxm, cym] = centroide(poly);
      const corto = Math.min(...poly.map((p, i) => Math.hypot(poly[(i + 1) % poly.length][0] - p[0], poly[(i + 1) % poly.length][1] - p[1])).filter((d) => d > 1));
      const tMed = Math.max(0.35, Math.min(0.75, corto * 0.09));
      g.fillStyle = "rgba(255,255,255,0.95)";
      g.textAlign = "center"; g.textBaseline = "middle";
      g.font = `600 ${tMed * ppm}px ${fuente}`;
      poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length];
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (len < 2.2) return;
        const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
        const ux = cxm - mx, uy = cym - my, ul = Math.hypot(ux, uy) || 1;
        const off = tMed * 0.95;
        const [tx, ty] = P([mx + (ux / ul) * off, my + (uy / ul) * off]);
        const [ax, ay] = P(p), [bx, by] = P(q);
        g.save(); g.translate(tx, ty); g.rotate(anguloLegible(bx - ax, by - ay));
        g.fillText(len.toFixed(2), 0, 0);
        g.restore();
      });

      // número en círculo, manzana y área
      const tNum = Math.max(0.7, Math.min(1.7, corto * 0.2));
      g.save(); g.translate(ccx, ccy); g.rotate(anguloLegible(Math.cos(ang), Math.sin(ang)));
      g.strokeStyle = "#ffffff"; g.lineWidth = Math.max(1.5, ppm * 0.1);
      g.beginPath(); g.arc(0, 0, tNum * 0.95 * ppm, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#ffffff";
      g.font = `600 ${tNum * ppm}px ${fuente}`;
      g.fillText(lt, 0, tNum * 0.05 * ppm);
      g.font = `600 ${tNum * 0.36 * ppm}px ${fuente}`;
      g.fillText(`MZ ${mz}`, 0, -tNum * 1.38 * ppm);
      g.font = `500 ${tNum * 0.42 * ppm}px ${fuente}`;
      g.fillText(`${area.toFixed(2)} m²`, 0, tNum * 1.45 * ppm);
      g.restore();
    }
    if (geo.perimetro) {
      g.lineWidth = Math.max(2, ppm * 0.18); g.strokeStyle = "#efece4"; camino(geo.perimetro); g.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    // malla que sigue el terreno, solo donde hay dibujo (lo demás es transparente)
    const sGeo = new THREE.PlaneGeometry(SW, SH, Math.min(400, Math.ceil(SW / 0.75)), Math.min(400, Math.ceil(SH / 0.75)));
    sGeo.rotateX(-Math.PI / 2);
    {
      const pos = sGeo.attributes.position as THREE.BufferAttribute;
      const ox = sx0 + SW / 2 - cx, oz = -((sy1 - SH / 2) - cy);
      for (let i = 0; i < pos.count; i++) {
        const X = pos.getX(i) + ox, Z = pos.getZ(i) + oz;
        pos.setX(i, X); pos.setZ(i, Z);
        pos.setY(i, h(X + cx, -Z + cy) + 0.02);
      }
      sGeo.computeVertexNormals();
    }
    const sMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0, transparent: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const sMesh = new THREE.Mesh(sGeo, sMat);
    sMesh.receiveShadow = true;
    scene.add(sMesh);

    /* ── Velos de estado de cada lote (para tocar y para el color del estado) ── */
    const lotes = new Map<string, LoteObj>();
    const tocables: THREE.Mesh[] = [];
    for (const [id, , , poly] of lotesGeo) {
      const forma = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x - cx, y - cy)));
      const vg = new THREE.ShapeGeometry(forma);
      vg.rotateX(-Math.PI / 2);
      const pos = vg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) pos.setY(i, h(pos.getX(i) + cx, -pos.getZ(i) + cy) + 0.15);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
      const velo = new THREE.Mesh(vg, mat);
      velo.userData.id = id;
      velo.renderOrder = 2;
      const bordeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
      const borde = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(poly.map(([x, y]) => mundo(x, y, 0.2))), bordeMat);
      borde.renderOrder = 3;
      scene.add(velo, borde);
      tocables.push(velo);
      const [ccx, ccy] = centroide(poly);
      const estado = (estados.current.find((l) => l.id === id)?.estado || "disponible") as EstadoLote;
      lotes.set(id, { velo, mat, borde, bordeMat, centro: mundo(ccx, ccy, 0.1), estado });
    }

    /* ── Marcador del lote elegido ── */
    const marcador = new THREE.Group();
    const matMarca = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.1 });
    const bola = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 16), matMarca);
    bola.position.y = 3.2;
    const punta = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.8, 20), matMarca);
    punta.rotation.x = Math.PI;
    punta.position.y = 2.0;
    const aro = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }));
    aro.rotation.x = -Math.PI / 2;
    aro.position.y = 0.08;
    bola.castShadow = punta.castShadow = true;
    marcador.add(bola, punta, aro);
    marcador.scale.setScalar(1.5);
    marcador.visible = false;
    scene.add(marcador);

    /* ── Árboles: ornamentales en áreas verdes y bosque alrededor ── */
    const zonasOcupadas = [...lotesGeo.map(([, , , p]) => p), ...geo.vias, ...geo.estacionamientos, ...geo.otros];
    const dentroDe = (p: XY, polys: XY[][]) => polys.some((q) => puntoEnPoligono(p, q));
    const arboles: { p: XY; esc: number; tipo: 0 | 1 }[] = [];
    const azarA = rng(42);
    for (const v of geo.verdes) {
      const xs = v.map((p) => p[0]), ys = v.map((p) => p[1]);
      const n = Math.max(1, Math.min(24, Math.round(areaPoligono(v) / 10)));
      for (let k = 0, it = 0; k < n && it < n * 40; it++) {
        const p: XY = [Math.min(...xs) + azarA() * (Math.max(...xs) - Math.min(...xs)), Math.min(...ys) + azarA() * (Math.max(...ys) - Math.min(...ys))];
        if (puntoEnPoligono(p, v)) { arboles.push({ p, esc: 0.55 + azarA() * 0.35, tipo: 1 }); k++; }
      }
    }
    const fuera = (p: XY) => (geo.perimetro ? !puntoEnPoligono(p, geo.perimetro) : !dentroDe(p, zonasOcupadas));
    const distSitio = (p: XY) => Math.max(ext.minX - p[0], p[0] - ext.maxX, ext.minY - p[1], p[1] - ext.maxY, 0);
    for (let k = 0, it = 0; k < 1100 && it < 9000; it++) {
      const p: XY = [cx - W / 2 + azarA() * W, cy - H / 2 + azarA() * H];
      if (!fuera(p) || dentroDe(p, zonasOcupadas)) continue;
      const d = distSitio(p);
      if (d < 5) continue; // un claro alrededor del proyecto
      const prob = d < 45 ? 0.9 : d < 110 ? 0.5 : 0.25;
      if (azarA() < prob) { arboles.push({ p, esc: 1.0 + azarA() * 1.1, tipo: 0 }); k++; }
    }
    // árboles cercanos con sombra y dos copas; el bosque lejano, liviano (una copa, sin sombra)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), col = new THREE.Color();
    const gTronco = new THREE.CylinderGeometry(0.13, 0.2, 2, 5);
    const gCopa = new THREE.IcosahedronGeometry(1.6, 0);
    const gCopaCerca = new THREE.IcosahedronGeometry(1.6, 1);
    const matTronco = new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 1 });
    const matCopa = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
    const grupos = [
      arboles.filter((a) => a.tipo === 1 || distSitio(a.p) < 30),
      arboles.filter((a) => !(a.tipo === 1 || distSitio(a.p) < 30)),
    ];
    grupos.forEach((lista, gi) => {
      if (!lista.length) return;
      const copas = gi === 0 ? 2 : 1;
      const tronco = new THREE.InstancedMesh(gTronco, matTronco, lista.length);
      const copa = new THREE.InstancedMesh(gi === 0 ? gCopaCerca : gCopa, matCopa, lista.length * copas);
      tronco.castShadow = copa.castShadow = gi === 0;
      lista.forEach(({ p: [x, y], esc, tipo }, i) => {
        const base = h(x, y);
        p3.set(x - cx, base + 1 * esc, -(y - cy)); q.identity(); s3.setScalar(esc);
        m4.compose(p3, q, s3); tronco.setMatrixAt(i, m4);
        for (let j = 0; j < copas; j++) {
          const dx = (azarA() - 0.5) * 1.4 * esc, dz = (azarA() - 0.5) * 1.4 * esc;
          p3.set(x - cx + dx, base + (2.6 + j * 0.9) * esc, -(y - cy) + dz);
          q.setFromEuler(new THREE.Euler(azarA() * 3, azarA() * 3, azarA() * 3));
          const e = esc * (j ? 0.75 : copas === 1 ? 1.15 : 1) * (0.85 + azarA() * 0.3);
          s3.set(e, e * 0.85, e);
          m4.compose(p3, q, s3); copa.setMatrixAt(i * copas + j, m4);
          col.setHSL(tipo ? 0.25 + azarA() * 0.05 : 0.26 + azarA() * 0.07, tipo ? 0.45 : 0.36 + azarA() * 0.12, tipo ? 0.33 + azarA() * 0.08 : 0.2 + azarA() * 0.12);
          copa.setColorAt(i * copas + j, col);
        }
      });
      scene.add(tronco, copa);
    });

    /* ── Cerco vivo en el perímetro (se abre donde entra la pista) ── */
    if (geo.perimetro) {
      const per = geo.perimetro;
      const [pcx, pcy] = centroide(per);
      const segs: { a: XY; b: XY }[] = [];
      per.forEach((a, i) => {
        const b = per[(i + 1) % per.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = Math.max(1, Math.round(len / 3));
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n;
          const sa: XY = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0];
          const sb: XY = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
          const mx = (sa[0] + sb[0]) / 2, my = (sa[1] + sb[1]) / 2;
          const ux = pcx - mx, uy = pcy - my, ul = Math.hypot(ux, uy) || 1;
          const dentro: XY = [mx + (ux / ul) * 1.6, my + (uy / ul) * 1.6];
          if (!dentroDe(dentro, geo.vias)) segs.push({ a: sa, b: sb });
        }
      });
      const cerco = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x3f6a2c, roughness: 1 }), segs.length);
      cerco.castShadow = true;
      segs.forEach(({ a, b }, i) => {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        p3.copy(mundo(mx, my, 0.55));
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(b[1] - a[1], b[0] - a[0]));
        s3.set(len + 0.1, 1.1, 0.7);
        m4.compose(p3, q, s3); cerco.setMatrixAt(i, m4);
      });
      scene.add(cerco);
    }

    /* ── Autos en los estacionamientos ── */
    const coloresAuto = [0xf4f4f2, 0xbfc3c7, 0x2b2d31, 0x9a2a2a, 0x2f4f7a, 0xe8e6df, 0x6b6f75];
    const gCarro = new THREE.BoxGeometry(1, 1, 1);
    const matVidrio = new THREE.MeshStandardMaterial({ color: 0x1d2630, roughness: 0.2, metalness: 0.6 });
    const azarC = rng(99);
    for (const v of geo.estacionamientos) {
      const a = areaPoligono(v);
      if (a < 9 || a > 30 || azarC() > 0.68) continue;
      let mejor = 0, ang = 0;
      v.forEach((p, i) => { const qq = v[(i + 1) % v.length]; const d = Math.hypot(qq[0] - p[0], qq[1] - p[1]); if (d > mejor) { mejor = d; ang = Math.atan2(qq[1] - p[1], qq[0] - p[0]); } });
      const [x, y] = centroide(v);
      const auto = new THREE.Group();
      const cuerpo = new THREE.Mesh(gCarro, new THREE.MeshStandardMaterial({ color: coloresAuto[(azarC() * coloresAuto.length) | 0], roughness: 0.35, metalness: 0.4 }));
      cuerpo.scale.set(4.2, 0.75, 1.75); cuerpo.position.y = 0.55;
      const cabina = new THREE.Mesh(gCarro, matVidrio);
      cabina.scale.set(2.2, 0.55, 1.55); cabina.position.set(-0.2, 1.18, 0);
      cuerpo.castShadow = cabina.castShadow = true;
      auto.add(cuerpo, cabina);
      auto.position.copy(mundo(x, y, 0));
      auto.rotation.y = ang;
      scene.add(auto);
    }

    /* ── Cámara ── */
    const centroMundo = mundo(cx, cy);
    const general = () => {
      const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const tanH = tanV * Math.max(0.3, camera.aspect || 1);
      const largoNS = altoSitio >= anchoSitio;
      if ((camera.aspect || 1) < 0.9) {
        // celular en vertical: a lo largo del terreno
        const dirV = largoNS ? new THREE.Vector3(0.18, 0.85, 0.5) : new THREE.Vector3(0.5, 0.85, 0.18);
        const dV = ((largo / 2 + 8) / tanV) * 0.92;
        return { pos: centroMundo.clone().add(dirV.normalize().multiplyScalar(dV)), target: centroMundo.clone() };
      }
      const d = ((largo / 2 + 8) / Math.min(tanV, tanH)) * 0.9;
      const dir = largoNS ? new THREE.Vector3(0.8, 0.66, 0.3) : new THREE.Vector3(0.3, 0.66, 0.8);
      return { pos: centroMundo.clone().add(dir.normalize().multiplyScalar(d)), target: centroMundo.clone() };
    };

    let anim: { t0: number; dur: number; p0: THREE.Vector3; p1: THREE.Vector3; t0v: THREE.Vector3; t1v: THREE.Vector3 } | null = null;
    const volar = (p1: THREE.Vector3, t1: THREE.Vector3) => {
      if (reduceMotion()) { camera.position.copy(p1); controls.target.copy(t1); controls.update(); anim = null; return; }
      anim = { t0: performance.now(), dur: 1100, p0: camera.position.clone(), p1, t0v: controls.target.clone(), t1v: t1 };
    };
    controls.addEventListener("start", () => { anim = null; });
    // se dibuja solo cuando algo cambia (ahorra batería y no traba el celular)
    let sucio = 2;
    const redibujar = () => { sucio = 2; };
    controls.addEventListener("change", redibujar);

    /* ── Interacción ── */
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const loteBajo = (ev: PointerEvent): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(tocables, false)[0];
      return hit ? (hit.object.userData.id as string) : null;
    };
    let down: { x: number; y: number } | null = null;
    const onDown = (ev: PointerEvent) => { down = { x: ev.clientX, y: ev.clientY }; };
    const onUp = (ev: PointerEvent) => {
      if (!down) return;
      const movio = Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 6;
      down = null;
      if (!movio) onSelRef.current(loteBajo(ev));
    };
    let hoverPend: PointerEvent | null = null;
    const onMove = (ev: PointerEvent) => { if (ev.pointerType === "mouse" && !down) hoverPend = ev; };
    const onLeave = () => { hoverPend = null; api.current?.setHover(null); };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerleave", onLeave);

    /* ── Tamaño ── */
    const resize = () => {
      const w = host.clientWidth || 1, hh = host.clientHeight || 1;
      renderer.setSize(w, hh);
      camera.aspect = w / hh;
      const k = subirRef.current;
      if (k > 0) camera.setViewOffset(w, hh, 0, Math.round(hh * k), w, hh);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    };
    resize();
    {
      const v = general();
      camera.position.copy(v.pos); controls.target.copy(v.target); controls.update();
    }
    const ro = new ResizeObserver(() => { resize(); redibujar(); });
    ro.observe(host);

    /* ── Bucle ── */
    let raf = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (anim) {
        const k = Math.min(1, (performance.now() - anim.t0) / anim.dur);
        const e = easeOut(k);
        camera.position.lerpVectors(anim.p0, anim.p1, e);
        controls.target.lerpVectors(anim.t0v, anim.t1v, e);
        if (k >= 1) anim = null;
      }
      controls.update();
      if (hoverPend) { const id = loteBajo(hoverPend); hoverPend = null; api.current?.setHover(id); }
      if (marcador.visible && !reduceMotion()) {
        bola.position.y = 3.2 + Math.sin(t / 380) * 0.35;
        punta.position.y = 2.0 + Math.sin(t / 380) * 0.35;
      }
      if (anim || (marcador.visible && !reduceMotion())) sucio = 2;
      if (sucio <= 0) return;
      sucio--;
      if (brujulaRef.current) brujulaRef.current.style.transform = `rotate(${controls.getAzimuthalAngle()}rad)`;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    api.current = {
      lotes, volar, camera, controls, hovered: null, encuadre: () => { resize(); redibujar(); }, redibujar,
      general: () => { const v = general(); volar(v.pos, v.target); },
      planta: () => {
        const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const d = (largo / 2 + 8) / Math.min(tv, tv * Math.max(0.3, camera.aspect));
        volar(centroMundo.clone().add(new THREE.Vector3(0, d, 0.01)), centroMundo.clone());
      },
      setHover: (id) => {
        const a = api.current!;
        if (a.hovered === id) return;
        const prev = a.hovered ? lotes.get(a.hovered) : null;
        if (prev) prev.velo.userData.hover = false;
        a.hovered = id;
        const cur = id ? lotes.get(id) : null;
        if (cur) cur.velo.userData.hover = true;
        renderer.domElement.style.cursor = id ? "pointer" : "grab";
        pintarRef.current();
      },
      marcar: (id) => {
        const o = id ? lotes.get(id) : null;
        marcador.visible = !!o;
        if (o) {
          marcador.position.copy(o.centro);
          const c = new THREE.Color(ESTADO_META[o.estado].color);
          matMarca.color.copy(c);
          matMarca.emissive.copy(c).multiplyScalar(0.25);
        }
      },
    };
    renderer.domElement.style.cursor = "grab";
    pintarRef.current();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      tex.dispose(); pasto.dispose(); (scene.background as THREE.Texture | null)?.dispose?.();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, [claveGeo, fondo]);

  /* ── Estado, filtro, selección y hover (sin reconstruir la escena) ── */
  useEffect(() => {
    pintarRef.current = () => {
      const a = api.current;
      if (!a) return;
      const porId = new Map(showroom.lotes.map((l) => [l.id, l]));
      a.lotes.forEach((o, id) => {
        const estado = (porId.get(id)?.estado || o.estado) as EstadoLote;
        o.estado = estado;
        const visible = filtro === "todos" || filtro === estado;
        const sel = id === seleccionado;
        const hov = !!o.velo.userData.hover;
        const color = new THREE.Color(ESTADO_META[estado].color);
        if (!visible) {
          o.mat.color.set(0x2a2c2f); o.mat.opacity = 0.5;
        } else if (sel) {
          o.mat.color.set(0xffffff); o.mat.opacity = 0.32;
        } else if (estado === "disponible") {
          o.mat.color.set(0xffffff); o.mat.opacity = hov ? 0.22 : 0;
        } else {
          o.mat.color.copy(color); o.mat.opacity = hov ? 0.72 : 0.58;
        }
        o.bordeMat.color.copy(sel ? new THREE.Color(0xffffff) : color);
        o.bordeMat.opacity = sel || hov ? 1 : estado === "disponible" || !visible ? 0 : 0.9;
      });
      a.marcar(seleccionado);
      a.redibujar();
    };
    pintarRef.current();
  }, [showroom.lotes, filtro, seleccionado]);

  useEffect(() => {
    subirRef.current = subirVista;
    api.current?.encuadre();
  }, [subirVista]);

  /* ── Volar hacia el lote elegido ── */
  const irALote = (id: string) => {
    const a = api.current;
    const o = a?.lotes.get(id);
    if (!a || !o) return;
    const target = o.centro.clone();
    const dir = a.camera.position.clone().sub(a.controls.target);
    dir.y = 0;
    if (dir.lengthSq() < 1e-3) dir.set(1, 0, 1);
    dir.normalize();
    a.volar(target.clone().add(dir.multiplyScalar(26)).add(new THREE.Vector3(0, 30, 0)), target);
  };
  useEffect(() => {
    if (seleccionado) irALote(seleccionado);
  }, [seleccionado]);

  useImperativeHandle(controlRef, () => ({
    vistaGeneral: () => api.current?.general(),
    vistaPlanta: () => api.current?.planta(),
    irALote,
  }));

  return (
    <div className={`relative h-full w-full overflow-hidden ${className || ""}`}>
      <div ref={hostRef} className="absolute inset-0" />
      <div className={`pointer-events-none absolute ${brujulaClass} flex size-11 items-center justify-center rounded-full bg-white/90 shadow-[0_4px_14px_-6px_rgba(0,0,0,0.35)] backdrop-blur`} aria-hidden="true">
        <div ref={brujulaRef} className="relative flex h-8 w-8 items-start justify-center">
          <span className="absolute top-0 h-0 w-0 border-x-[5px] border-b-[10px] border-x-transparent border-b-[#c4473f]" />
          <span className="absolute bottom-[3px] text-[10px] font-bold leading-none text-[#17181a]">N</span>
        </div>
      </div>
    </div>
  );
}
