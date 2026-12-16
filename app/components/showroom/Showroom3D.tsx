"use client";

/* Visor 3D de lotizaciones: terreno (plano, con pendiente o con alturas de Google Earth),
   calles, áreas verdes y estacionamientos pintados sobre el terreno, y cada lote como
   una plataforma de color según su estado. Al tocar un lote la cámara vuela hacia él. */

import React, { useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import {
  ESTADO_META, centroide, extensionShowroom, funcionAltura, puntoEnPoligono,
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
}

interface LoteObj {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  edges: THREE.LineSegments;
  label: CSS2DObject;
  centro: THREE.Vector3; // centro de la cara superior
  estado: EstadoLote;
}

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** Generador pseudoaleatorio con semilla: los árboles quedan siempre en el mismo lugar */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export default function Showroom3D({ showroom, seleccionado, onSeleccionar, filtro = "todos", fondo = "#eef0ec", className, controlRef }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const api = useRef<{
    lotes: Map<string, LoteObj>;
    volar: (pos: THREE.Vector3, target: THREE.Vector3) => void;
    general: () => void;
    planta: () => void;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    hovered: string | null;
    setHover: (id: string | null) => void;
  } | null>(null);
  const pintarRef = useRef<() => void>(() => {});
  const onSelRef = useRef(onSeleccionar);
  useEffect(() => { onSelRef.current = onSeleccionar; }, [onSeleccionar]);

  // La escena se reconstruye solo cuando cambia la geometría o el terreno (no el estado ni el precio)
  const claveGeo = JSON.stringify([showroom.lotes.map((l) => [l.id, l.poly]), showroom.geo, showroom.terreno]);
  const estados = useRef(showroom.lotes);
  useEffect(() => { estados.current = showroom.lotes; }, [showroom.lotes]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const datos = JSON.parse(claveGeo) as [[string, XY[]][], Showroom["geo"], Showroom["terreno"]];
    const lotesGeo = datos[0];
    const geo = datos[1];
    const terreno = datos[2];
    if (!lotesGeo.length) return;

    const ext = extensionShowroom({ lotes: lotesGeo.map(([, poly]) => ({ poly })) as Showroom["lotes"], geo });
    const anchoSitio = ext.maxX - ext.minX, altoSitio = ext.maxY - ext.minY;
    // terreno amplio alrededor: su borde se pierde en la niebla del horizonte
    const margen = Math.max(70, 1.2 * Math.max(anchoSitio, altoSitio));
    const cx = (ext.minX + ext.maxX) / 2, cy = (ext.minY + ext.maxY) / 2;
    const W = anchoSitio + 2 * margen, H = altoSitio + 2 * margen;
    const h = funcionAltura(terreno, ext);
    const w = (x: number, y: number) => new THREE.Vector3(x - cx, h(x, y), -(y - cy)); // plano → mundo

    /* ── Renderizadores ── */
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";
    host.appendChild(renderer.domElement);

    const etiquetas = new CSS2DRenderer();
    etiquetas.domElement.style.position = "absolute";
    etiquetas.domElement.style.inset = "0";
    etiquetas.domElement.style.pointerEvents = "none";
    host.appendChild(etiquetas.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(fondo);
    const tam = Math.max(W, H);
    const largoSitio = Math.max(anchoSitio, altoSitio);
    const dVista = (largoSitio / 2 + 8) / Math.tan(THREE.MathUtils.degToRad(19));
    scene.fog = new THREE.Fog(fondo, dVista + largoSitio * 0.6, dVista + largoSitio * 0.6 + margen * 1.1);

    const camera = new THREE.PerspectiveCamera(38, 1, 0.5, tam * 6);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 8;
    controls.maxDistance = dVista * 1.8;
    controls.screenSpacePanning = false;

    /* ── Luces ── */
    scene.add(new THREE.HemisphereLight(0xe8eef4, 0x6f6a58, 1.15));
    const sol = new THREE.DirectionalLight(0xfff4e2, 2.1);
    sol.position.set(tam * 0.35, tam * 0.9, tam * 0.25);
    sol.castShadow = true;
    const sc = sol.shadow.camera as THREE.OrthographicCamera;
    const r = Math.max(anchoSitio, altoSitio) * 0.75;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = tam * 3;
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 0.4;
    scene.add(sol);

    /* ── Terreno con el plano pintado encima ── */
    const ppm = Math.min(10, 2560 / Math.max(W, H)); // píxeles por metro (textura liviana para celulares)
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(W * ppm);
    canvas.height = Math.round(H * ppm);
    const ctx = canvas.getContext("2d")!;
    const x0 = cx - W / 2, y1 = cy + H / 2;
    const px = ([x, y]: XY): [number, number] => [(x - x0) * ppm, (y1 - y) * ppm];
    const trazo = (poly: XY[]) => {
      ctx.beginPath();
      poly.forEach((p, i) => (i ? ctx.lineTo(...px(p)) : ctx.moveTo(...px(p))));
      ctx.closePath();
    };
    // pasto con textura suave
    ctx.fillStyle = "#93a86f";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const azar = rng(7);
    for (let i = 0; i < (canvas.width * canvas.height) / 90; i++) {
      ctx.fillStyle = azar() > 0.5 ? "rgba(70,95,45,0.10)" : "rgba(190,200,140,0.10)";
      const s = 2 + azar() * 6;
      ctx.fillRect(azar() * canvas.width, azar() * canvas.height, s, s);
    }
    if (geo.perimetro) { trazo(geo.perimetro); ctx.fillStyle = "#d8ccb2"; ctx.fill(); }
    for (const m of geo.manzanas) { trazo(m.poly); ctx.fillStyle = "#e3ddd0"; ctx.fill(); }
    for (const v of geo.vias) { trazo(v); ctx.fillStyle = "#5d6066"; ctx.fill(); ctx.lineWidth = Math.max(1, ppm * 0.25); ctx.strokeStyle = "#cfcac0"; ctx.stroke(); }
    for (const v of geo.estacionamientos) { trazo(v); ctx.fillStyle = "#7c8087"; ctx.fill(); ctx.lineWidth = Math.max(1, ppm * 0.12); ctx.strokeStyle = "#f4f1ea"; ctx.stroke(); }
    for (const v of geo.verdes) { trazo(v); ctx.fillStyle = "#6f9a4c"; ctx.fill(); }
    for (const v of geo.otros) { trazo(v); ctx.fillStyle = "#b8916a"; ctx.fill(); }
    if (geo.perimetro) { trazo(geo.perimetro); ctx.lineWidth = Math.max(1.5, ppm * 0.3); ctx.strokeStyle = "#f6f2ea"; ctx.stroke(); }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const paso = Math.max(0.6, Math.max(W, H) / 240);
    const segW = Math.min(400, Math.ceil(W / paso)), segH = Math.min(400, Math.ceil(H / paso));
    const tGeo = new THREE.PlaneGeometry(W, H, segW, segH);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const X = pos.getX(i), Z = pos.getZ(i);
      pos.setY(i, h(X + cx, -Z + cy) - 0.02);
    }
    tGeo.computeVertexNormals();
    const tMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 });
    const tMesh = new THREE.Mesh(tGeo, tMat);
    tMesh.receiveShadow = true;
    scene.add(tMesh);

    /* ── Lotes ── */
    const lotes = new Map<string, LoteObj>();
    const pickables: THREE.Mesh[] = [];
    const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    for (const [id, poly] of lotesGeo) {
      const alturas = poly.map(([x, y]) => h(x, y));
      const base = Math.min(...alturas) - 0.15;
      const tope = Math.max(...alturas) + 0.28;
      const forma = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x - cx, y - cy)));
      const g = new THREE.ExtrudeGeometry(forma, { depth: tope - base, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      g.translate(0, base, 0);
      const estado = (estados.current.find((l) => l.id === id)?.estado || "disponible") as EstadoLote;
      const mat = new THREE.MeshStandardMaterial({ color: ESTADO_META[estado].color, roughness: 0.75, metalness: 0, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.id = id;
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), edgeMat);
      scene.add(mesh, edges);
      pickables.push(mesh);

      const [ccx, ccy] = centroide(poly);
      const centro = new THREE.Vector3(ccx - cx, tope, -(ccy - cy));
      const el = document.createElement("div");
      el.className = "sr-lote";
      el.textContent = id.split("-").pop() || id;
      const label = new CSS2DObject(el);
      label.position.copy(centro).add(new THREE.Vector3(0, 0.15, 0));
      scene.add(label);
      lotes.set(id, { mesh, mat, edges, label, centro, estado });
    }

    // nombres de manzana
    for (const m of geo.manzanas) {
      const [mx, my] = centroide(m.poly);
      if (!puntoEnPoligono([mx, my], m.poly)) continue;
      const el = document.createElement("div");
      el.className = "sr-mz";
      el.textContent = `Mz ${m.mz}`;
      const o = new CSS2DObject(el);
      o.position.copy(w(mx, my)).add(new THREE.Vector3(0, 4, 0));
      scene.add(o);
    }

    // norte
    {
      const el = document.createElement("div");
      el.className = "sr-norte";
      el.textContent = "N";
      const o = new CSS2DObject(el);
      o.position.copy(w(cx, ext.maxY + 6)).add(new THREE.Vector3(0, 2, 0));
      scene.add(o);
    }

    /* ── Árboles en áreas verdes y alrededor ── */
    const puntosArbol: XY[] = [];
    const azarA = rng(42);
    const dentroDe = (p: XY, polys: XY[][]) => polys.some((q) => puntoEnPoligono(p, q));
    for (const v of geo.verdes) {
      const lim = v.reduce((a, [x, y]) => ({ x0: Math.min(a.x0, x), x1: Math.max(a.x1, x), y0: Math.min(a.y0, y), y1: Math.max(a.y1, y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
      const area = Math.abs(v.reduce((s, [x1, y1], i) => { const [x2, y2] = v[(i + 1) % v.length]; return s + x1 * y2 - x2 * y1; }, 0)) / 2;
      const n = Math.max(1, Math.min(30, Math.round(area / 9)));
      for (let k = 0, intentos = 0; k < n && intentos < n * 30; intentos++) {
        const p: XY = [lim.x0 + azarA() * (lim.x1 - lim.x0), lim.y0 + azarA() * (lim.y1 - lim.y0)];
        if (puntoEnPoligono(p, v)) { puntosArbol.push(p); k++; }
      }
    }
    const ocupados = [...lotesGeo.map(([, p]) => p), ...geo.vias, ...geo.estacionamientos, ...(geo.perimetro ? [geo.perimetro] : [])];
    for (let k = 0, intentos = 0; k < 320 && intentos < 9000; intentos++) {
      const p: XY = [cx - W / 2 + 4 + azarA() * (W - 8), cy - H / 2 + 4 + azarA() * (H - 8)];
      const fuera = p[0] < ext.minX - 4 || p[0] > ext.maxX + 4 || p[1] < ext.minY - 4 || p[1] > ext.maxY + 4;
      if (!dentroDe(p, ocupados) && (fuera ? azarA() < 0.55 : azarA() < 0.2)) { puntosArbol.push(p); k++; }
    }
    const nA = puntosArbol.length;
    const tronco = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.18, 1.6, 6), new THREE.MeshStandardMaterial({ color: 0x6b4f36, roughness: 1 }), nA);
    const copa = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.25, 0), new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.9, flatShading: true }), nA);
    tronco.castShadow = copa.castShadow = true;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();
    const verde = new THREE.Color();
    puntosArbol.forEach(([x, y], i) => {
      const esc = 0.75 + azarA() * 0.7;
      const base = h(x, y);
      p3.set(x - cx, base + 0.8 * esc, -(y - cy)); s3.set(esc, esc, esc); q.identity();
      m4.compose(p3, q, s3); tronco.setMatrixAt(i, m4);
      p3.set(x - cx, base + 2.1 * esc, -(y - cy));
      q.setFromEuler(new THREE.Euler(azarA(), azarA() * 3, azarA()));
      m4.compose(p3, q, s3.set(esc, esc * (0.9 + azarA() * 0.4), esc)); copa.setMatrixAt(i, m4);
      copa.setColorAt(i, verde.setHSL(0.27 + azarA() * 0.06, 0.38, 0.3 + azarA() * 0.1));
    });
    scene.add(tronco, copa);

    /* ── Cámara ── */
    const centroMundo = new THREE.Vector3(0, h(cx, cy), 0);
    const largo = Math.max(anchoSitio, altoSitio);
    const general = () => {
      // distancia para que todo el terreno entre en pantalla (también en celulares en vertical)
      const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const tanH = tanV * Math.max(0.3, camera.aspect || 1);
      const d = (largo / 2 + 8) / Math.min(tanV, tanH) * 0.95;
      const largoNS = altoSitio >= anchoSitio;
      if ((camera.aspect || 1) < 0.9) {
        // celular en vertical: mirar a lo largo del terreno, así llena la pantalla de arriba a abajo
        const dirV = largoNS ? new THREE.Vector3(0.18, 0.85, 0.5) : new THREE.Vector3(0.5, 0.85, 0.18);
        const dV = ((largo / 2 + 8) / tanV) * 0.95;
        return { pos: centroMundo.clone().add(dirV.normalize().multiplyScalar(dV)), target: centroMundo.clone() };
      }
      // pantalla horizontal: mirar de lado al lado largo del terreno
      const dir = largoNS ? new THREE.Vector3(0.82, 0.62, 0.32) : new THREE.Vector3(0.3, 0.62, 0.82);
      return { pos: centroMundo.clone().add(dir.normalize().multiplyScalar(d)), target: centroMundo.clone() };
    };
    const encuadrar = () => {
      const g0 = general();
      camera.position.copy(g0.pos);
      controls.target.copy(g0.target);
      controls.update();
    };

    let anim: { t0: number; dur: number; p0: THREE.Vector3; p1: THREE.Vector3; t0v: THREE.Vector3; t1v: THREE.Vector3 } | null = null;
    const volar = (p1: THREE.Vector3, t1: THREE.Vector3) => {
      if (reduceMotion()) {
        camera.position.copy(p1); controls.target.copy(t1); controls.update(); anim = null; return;
      }
      anim = { t0: performance.now(), dur: 1000, p0: camera.position.clone(), p1, t0v: controls.target.clone(), t1v: t1 };
    };
    controls.addEventListener("start", () => { anim = null; });

    /* ── Interacción ── */
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const loteBajo = (ev: PointerEvent): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(pickables, false)[0];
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
      const wpx = host.clientWidth || 1, hpx = host.clientHeight || 1;
      renderer.setSize(wpx, hpx);
      etiquetas.setSize(wpx, hpx);
      camera.aspect = wpx / hpx;
      camera.updateProjectionMatrix();
    };
    resize();
    encuadrar();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    /* ── Bucle ── */
    let raf = 0;
    let lejosPrevio: boolean | null = null;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (anim) {
        const t = Math.min(1, (performance.now() - anim.t0) / anim.dur);
        const e = easeOut(t);
        camera.position.lerpVectors(anim.p0, anim.p1, e);
        controls.target.lerpVectors(anim.t0v, anim.t1v, e);
        if (t >= 1) anim = null;
      }
      controls.update();
      if (hoverPend) {
        const id = loteBajo(hoverPend);
        hoverPend = null;
        api.current?.setHover(id);
      }
      // números de lote solo cuando la cámara está cerca
      const lejos = camera.position.distanceTo(controls.target) > largo * 0.95 + 25;
      if (lejos !== lejosPrevio) { etiquetas.domElement.classList.toggle("sr-lejos", lejos); lejosPrevio = lejos; }
      renderer.render(scene, camera);
      etiquetas.render(scene, camera);
    };
    loop();

    api.current = {
      lotes, volar, camera, controls, hovered: null,
      general: () => { const v = general(); volar(v.pos, v.target); },
      planta: () => { const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); const d = (largo / 2 + 8) / Math.min(tv, tv * Math.max(0.3, camera.aspect)); volar(centroMundo.clone().add(new THREE.Vector3(0, d, 0.01)), centroMundo.clone()); },
      setHover: (id) => {
        const a = api.current!;
        if (a.hovered === id) return;
        const prev = a.hovered ? lotes.get(a.hovered) : null;
        if (prev) prev.mesh.userData.hover = false;
        a.hovered = id;
        const cur = id ? lotes.get(id) : null;
        if (cur) cur.mesh.userData.hover = true;
        renderer.domElement.style.cursor = id ? "pointer" : "grab";
        pintarRef.current();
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
      tex.dispose();
      renderer.dispose();
      host.innerHTML = "";
      api.current = null;
    };
  }, [claveGeo, fondo]);

  /* ── Colores según estado, filtro, selección y hover (sin reconstruir la escena) ── */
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
        const hov = !!o.mesh.userData.hover;
        const base = new THREE.Color(ESTADO_META[estado].color);
        if (!visible) base.lerp(new THREE.Color(0xd9d9d6), 0.75);
        o.mat.color.copy(base);
        o.mat.opacity = visible ? 1 : 0.45;
        // el lote elegido conserva su color (se entiende su estado) pero brilla y se eleva
        o.mat.emissive.copy(sel ? base : hov ? new THREE.Color(0xffffff) : new THREE.Color(0x000000));
        o.mat.emissiveIntensity = sel ? 0.55 : hov ? 0.12 : 0;
        o.mesh.scale.y = 1;
        o.mesh.position.y = sel ? 0.35 : 0;
        o.edges.position.y = o.mesh.position.y;
        (o.label.element as HTMLElement).classList.toggle("sr-sel", sel);
        (o.label.element as HTMLElement).classList.toggle("sr-off", !visible);
        o.label.position.y = o.centro.y + 0.15 + (sel ? 0.35 : 0);
      });
    };
    pintarRef.current();
  }, [showroom.lotes, filtro, seleccionado]);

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
    // a unos 40 m: se ve el lote con sus vecinos y la calle
    const pos = target.clone().add(dir.multiplyScalar(32)).add(new THREE.Vector3(0, 36, 0));
    a.volar(pos, target);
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
    <div className={`sr-host relative h-full w-full overflow-hidden ${className || ""}`}>
      <div ref={hostRef} className="absolute inset-0" />
    </div>
  );
}
