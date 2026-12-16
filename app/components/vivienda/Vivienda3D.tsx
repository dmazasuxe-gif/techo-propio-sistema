"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import type { Dimensiones } from "@/app/types";
import { generarDistribucion, type Furniture, type Room, type Wall } from "@/lib/vivienda-layout";

export type Vista = "3d" | "planta";

interface Props {
  dimensiones: Dimensiones;
  vista: Vista;
  murosCortados: boolean;
  mostrarTecho: boolean;
  resetNonce?: number;
}

/* ───────────────────────── Materiales ───────────────────────── */

function makeMaterials() {
  const m = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra });
  return {
    muroExt: m("#efe7da"),
    muroInt: m("#f6f2ea"),
    cortado: m("#c9b9a3"),
    sala: m("#d8d2c7"),
    dormitorio: m("#c9a27a", { roughness: 0.7 }),
    cocina: m("#e9e6e1", { roughness: 0.5 }),
    bano: m("#dfe8ee", { roughness: 0.4 }),
    pasadizo: m("#d8d2c7"),
    vereda: m("#b9b6b0"),
    terreno: m("#7f9a63", { roughness: 1 }),
    vidrio: new THREE.MeshStandardMaterial({ color: "#a7c7d8", roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.45 }),
    marco: m("#4a4f57", { roughness: 0.5 }),
    puerta: m("#8a5a35", { roughness: 0.6 }),
    madera: m("#9b6b43", { roughness: 0.6 }),
    maderaClara: m("#c79a6b", { roughness: 0.6 }),
    colchon: m("#f4f1ec"),
    sabana: m("#7d9cb8"),
    sabana2: m("#b88a7d"),
    almohada: m("#ffffff"),
    tela: m("#5f6b78"),
    cojin: m("#e58b47"),
    blanco: m("#fbfbfb", { roughness: 0.3 }),
    acero: m("#b8bcc2", { roughness: 0.3, metalness: 0.6 }),
    negro: m("#2b2d31", { roughness: 0.5 }),
    fibra: m("#e9eef2", { roughness: 0.35 }),
    fibraAzul: m("#8fb3c9", { roughness: 0.35 }),
    techo: new THREE.MeshStandardMaterial({ color: "#9aa3ad", roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }),
    cocinaTop: m("#d9d4cc", { roughness: 0.4 }),
  };
}
type Mats = ReturnType<typeof makeMaterials>;

/* ───────────────────────── Geometría ───────────────────────── */

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Construye un muro con sus vanos (puertas y ventanas) como piezas sólidas */
function buildWall(w: Wall, H: number, T: number, mats: Mats, cutH: number | null): THREE.Group {
  const g = new THREE.Group();
  const len = Math.hypot(w.bx - w.ax, w.bz - w.az);
  const wallH = cutH ?? H;
  const mat = cutH ? mats.cortado : w.exterior ? mats.muroExt : mats.muroInt;
  // en las esquinas los muros exteriores se prolongan medio espesor para cerrar
  const ext = w.exterior ? T / 2 : -T / 2;
  const start = -ext, end = len + ext;

  const ops = [...w.openings].sort((a, b) => a.at - b.at)
    .map((o) => ({ ...o, s: Math.max(0.05, o.at - o.width / 2), e: Math.min(len - 0.05, o.at + o.width / 2) }));

  const piece = (s: number, e: number, y0: number, y1: number, m: THREE.Material = mat) => {
    if (e - s < 0.005 || y1 - y0 < 0.005) return;
    g.add(box(e - s, y1 - y0, T, m, (s + e) / 2, (y0 + y1) / 2, 0));
  };

  let cursor = start;
  for (const o of ops) {
    piece(cursor, o.s, 0, wallH);
    const head = o.head ?? 2.1;
    if (o.kind === "window") {
      const sill = o.sill ?? 1.0;
      piece(o.s, o.e, 0, Math.min(sill, wallH));
      if (wallH > head) piece(o.s, o.e, head, wallH);
      if (wallH > sill) {
        const top = Math.min(head, wallH);
        g.add(box(o.e - o.s, top - sill, 0.02, mats.vidrio, (o.s + o.e) / 2, (sill + top) / 2, 0));
        g.add(box(o.e - o.s, 0.04, T + 0.02, mats.marco, (o.s + o.e) / 2, sill, 0));
      }
    } else {
      if (wallH > head) piece(o.s, o.e, head, wallH);
    }
    cursor = o.e;
  }
  piece(cursor, end, 0, wallH);

  // puerta principal y posterior: hoja entreabierta
  if (w.exterior) {
    for (const o of ops.filter((x) => x.kind === "door")) {
      const leaf = box(o.e - o.s, Math.min(2.05, wallH), 0.04, mats.puerta, 0, Math.min(2.05, wallH) / 2, 0);
      const pivot = new THREE.Group();
      leaf.position.x = (o.e - o.s) / 2;
      pivot.add(leaf);
      pivot.position.set(o.s, 0, 0);
      pivot.rotation.y = -Math.PI / 2.6;
      g.add(pivot);
    }
  }

  const angle = Math.atan2(w.bz - w.az, w.bx - w.ax);
  g.position.set(w.ax, 0, w.az);
  g.rotation.y = -angle;
  return g;
}

function buildFurniture(f: Furniture, mats: Mats): THREE.Group {
  const g = new THREE.Group();
  const add = (o: THREE.Object3D) => g.add(o);
  switch (f.type) {
    case "cama2":
    case "cama1": {
      const w = f.type === "cama2" ? 1.4 : 0.95;
      add(box(w, 0.28, 1.95, mats.madera, 0, 0.14, 0));
      add(box(w - 0.04, 0.2, 1.88, mats.colchon, 0, 0.38, 0.02));
      add(box(w - 0.02, 0.05, 1.3, f.type === "cama2" ? mats.sabana : mats.sabana2, 0, 0.5, 0.3));
      add(box(w + 0.06, 0.95, 0.06, mats.madera, 0, 0.48, -0.98));
      const pillows = f.type === "cama2" ? [-0.33, 0.33] : [0];
      pillows.forEach((px) => add(box(0.55, 0.1, 0.32, mats.almohada, px, 0.53, -0.72)));
      break;
    }
    case "velador":
      add(box(0.42, 0.5, 0.38, mats.maderaClara, 0, 0.25, 0));
      add(box(0.18, 0.22, 0.18, mats.cojin, 0, 0.61, 0));
      break;
    case "ropero":
      add(box(1.1, 1.9, 0.55, mats.maderaClara, 0, 0.95, 0));
      add(box(0.02, 1.7, 0.01, mats.madera, 0, 0.95, 0.28));
      break;
    case "sofa":
      add(box(1.8, 0.42, 0.85, mats.tela, 0, 0.21, 0));
      add(box(1.8, 0.45, 0.2, mats.tela, 0, 0.62, -0.33));
      add(box(0.18, 0.25, 0.85, mats.tela, -0.81, 0.55, 0));
      add(box(0.18, 0.25, 0.85, mats.tela, 0.81, 0.55, 0));
      add(box(0.4, 0.3, 0.12, mats.cojin, -0.45, 0.6, -0.18));
      break;
    case "mesaCentro":
      add(box(0.9, 0.06, 0.5, mats.maderaClara, 0, 0.4, 0));
      [[-0.4, -0.2], [0.4, -0.2], [-0.4, 0.2], [0.4, 0.2]].forEach(([x, z]) => add(box(0.04, 0.38, 0.04, mats.madera, x, 0.19, z)));
      break;
    case "comedor": {
      add(box(1.2, 0.05, 0.8, mats.maderaClara, 0, 0.75, 0));
      [[-0.55, -0.35], [0.55, -0.35], [-0.55, 0.35], [0.55, 0.35]].forEach(([x, z]) => add(box(0.05, 0.73, 0.05, mats.madera, x, 0.365, z)));
      const chairs: [number, number, number][] = [[-0.3, -0.62, 0], [0.3, -0.62, 0], [-0.3, 0.62, Math.PI], [0.3, 0.62, Math.PI]];
      chairs.forEach(([x, z, r]) => {
        const c = new THREE.Group();
        c.add(box(0.42, 0.04, 0.42, mats.madera, 0, 0.45, 0));
        c.add(box(0.42, 0.45, 0.04, mats.madera, 0, 0.7, -0.2));
        [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(([lx, lz]) => c.add(box(0.03, 0.45, 0.03, mats.madera, lx, 0.225, lz)));
        c.position.set(x, 0, z);
        c.rotation.y = r;
        add(c);
      });
      break;
    }
    case "cocinaMueble":
      add(box(2.0, 0.88, 0.6, mats.blanco, 0, 0.44, 0));
      add(box(2.04, 0.04, 0.64, mats.cocinaTop, 0, 0.9, 0));
      add(box(0.5, 0.05, 0.4, mats.acero, -0.5, 0.92, 0));       // lavadero de cocina
      add(box(0.55, 0.05, 0.5, mats.negro, 0.55, 0.93, 0));       // cocina a gas
      [[0.42, -0.12], [0.68, -0.12], [0.42, 0.12], [0.68, 0.12]].forEach(([x, z]) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 16), mats.acero);
        b.position.set(x, 0.965, z);
        add(b);
      });
      add(box(2.0, 0.6, 0.35, mats.blanco, 0, 1.75, -0.12));      // alacena
      break;
    case "refri":
      add(box(0.6, 1.6, 0.62, mats.blanco, 0, 0.8, 0));
      add(box(0.02, 0.4, 0.03, mats.acero, 0.22, 1.1, 0.32));
      break;
    case "inodoro": {
      add(box(0.38, 0.38, 0.2, mats.blanco, 0, 0.55, -0.24));
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.4, 20), mats.blanco);
      bowl.position.set(0, 0.2, 0.05);
      bowl.castShadow = true;
      add(bowl);
      add(box(0.38, 0.03, 0.42, mats.blanco, 0, 0.41, 0.04));
      break;
    }
    case "lavamanos": {
      add(box(0.16, 0.78, 0.16, mats.blanco, 0, 0.39, -0.06));
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.14, 24), mats.blanco);
      basin.position.set(0, 0.84, 0);
      add(basin);
      add(box(0.03, 0.14, 0.03, mats.acero, 0, 0.96, -0.15));
      break;
    }
    case "ducha":
      add(box(0.85, 0.05, 0.85, mats.blanco, 0, 0.025, 0));
      add(box(0.06, 0.06, 0.25, mats.acero, 0, 2.0, 0.32));
      add(box(0.02, 1.8, 0.85, mats.vidrio, -0.43, 0.95, 0));
      break;
    case "lavadero": {
      // Lavadero de fibra de vidrio sobre pedestal, con poza y batea
      add(box(0.75, 0.78, 0.5, mats.fibra, 0, 0.39, 0));
      add(box(0.8, 0.18, 0.56, mats.fibraAzul, 0, 0.87, 0));
      add(box(0.3, 0.12, 0.44, mats.fibra, -0.2, 0.92, 0));      // poza
      for (let i = 0; i < 6; i++) add(box(0.3, 0.015, 0.04, mats.fibra, 0.2, 0.965, -0.18 + i * 0.07)); // batea
      add(box(0.03, 0.25, 0.03, mats.acero, -0.2, 1.08, -0.24));
      break;
    }
    default:
      break;
  }
  g.position.set(f.x, 0, f.z);
  g.rotation.y = f.rot;
  return g;
}

function roomFloor(r: Room, mats: Mats): THREE.Mesh {
  const mat = mats[r.kind];
  const m = new THREE.Mesh(new THREE.BoxGeometry(r.x1 - r.x0, 0.05, r.z1 - r.z0), mat);
  m.position.set((r.x0 + r.x1) / 2, 0.025, (r.z0 + r.z1) / 2);
  m.receiveShadow = true;
  return m;
}

function label(text: string, sub: string) {
  const el = document.createElement("div");
  el.className = "viv3d-label";
  el.innerHTML = `<span class="n"></span><span class="s"></span>`;
  (el.querySelector(".n") as HTMLElement).textContent = text;
  (el.querySelector(".s") as HTMLElement).textContent = sub;
  return new CSS2DObject(el);
}

/* ───────────────────────── Componente ───────────────────────── */

export default function Vivienda3D({ dimensiones, vista, murosCortados, mostrarTecho, resetNonce }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const ctx = useRef<{
    renderer: THREE.WebGLRenderer;
    labels: CSS2DRenderer;
    scene: THREE.Scene;
    persp: THREE.PerspectiveCamera;
    ortho: THREE.OrthographicCamera;
    controls: OrbitControls;
    house: THREE.Group;
    mats: Mats;
    camera: THREE.Camera;
    frame: number;
    needsRender: boolean;
  } | null>(null);

  // Escena (una vez)
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const labels = new CSS2DRenderer();
    labels.domElement.className = "viv3d-labels";
    host.appendChild(labels.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#dfe6ec");
    scene.fog = new THREE.Fog("#dfe6ec", 40, 90);

    const hemi = new THREE.HemisphereLight("#ffffff", "#8a8f78", 1.6);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight("#fff4e5", 2.4);
    sun.position.set(-8, 14, -6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -14; sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14;
    sun.shadow.bias = -0.0004;
    scene.add(sun);
    scene.add(sun.target);

    const persp = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    const ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
    const controls = new OrbitControls(persp, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.minDistance = 3;
    controls.maxDistance = 45;

    const house = new THREE.Group();
    scene.add(house);

    const c = { renderer, labels, scene, persp, ortho, controls, house, mats: makeMaterials(), camera: persp as THREE.Camera, frame: 0, needsRender: true };
    ctx.current = c;

    const resize = () => {
      const w = host.clientWidth, h = Math.max(1, host.clientHeight);
      renderer.setSize(w, h);
      labels.setSize(w, h);
      persp.aspect = w / h;
      persp.updateProjectionMatrix();
      const span = (ortho.userData.span as number) || 10;
      const a = w / h;
      ortho.left = (-span * a) / 2; ortho.right = (span * a) / 2; ortho.top = span / 2; ortho.bottom = -span / 2;
      ortho.updateProjectionMatrix();
      c.needsRender = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    controls.addEventListener("change", () => { c.needsRender = true; });
    const loop = () => {
      c.frame = requestAnimationFrame(loop);
      controls.update();
      if (c.needsRender) {
        renderer.render(scene, c.camera);
        labels.render(scene, c.camera);
        c.needsRender = false;
      }
    };
    loop();

    return () => {
      cancelAnimationFrame(c.frame);
      ro.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose();
      });
      Object.values(c.mats).forEach((m) => m.dispose());
      renderer.dispose();
      host.innerHTML = "";
      ctx.current = null;
    };
  }, []);

  // Reconstruir la vivienda cuando cambian las medidas o las opciones
  const { largo, ancho, altura, espesorMuro, habitaciones } = dimensiones;
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const d = { largo, ancho, altura, espesorMuro, habitaciones };
    const layout = generarDistribucion(d);
    const H = altura, T = espesorMuro;

    // limpiar
    c.house.traverse((o) => {
      if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose();
      if (o instanceof CSS2DObject) o.element.remove();
    });
    c.house.clear();

    const g = c.house;
    // terreno, veredas y piso
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), c.mats.terreno);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(largo / 2, -0.01, ancho / 2);
    ground.receiveShadow = true;
    g.add(ground);
    g.add(box(largo + T + 0.6, 0.08, 1.0, c.mats.vereda, largo / 2, 0.04, -T / 2 - 0.5));                       // vereda frontal
    g.add(box(largo + T + 0.6, 0.08, layout.veredaPosterior, c.mats.vereda, largo / 2, 0.04, ancho + T / 2 + layout.veredaPosterior / 2)); // vereda posterior
    g.add(box(largo + T, 0.04, ancho + T, c.mats.vereda, largo / 2, 0.01, ancho / 2));                              // contrapiso
    layout.rooms.forEach((r) => g.add(roomFloor(r, c.mats)));

    const cutH = murosCortados ? 1.2 : null;
    layout.walls.forEach((w) => g.add(buildWall(w, H, T, c.mats, cutH)));
    layout.furniture.forEach((f) => g.add(buildFurniture(f, c.mats)));

    if (mostrarTecho && !murosCortados) {
      // calamina a una caída hacia atrás
      const over = 0.4;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(largo + T + over * 2, 0.04, ancho + T + over * 2), c.mats.techo);
      roof.position.set(largo / 2, H + 0.18, ancho / 2);
      roof.rotation.x = -0.06;
      roof.castShadow = true;
      g.add(roof);
    }

    // etiquetas de ambientes
    layout.rooms.filter((r) => r.kind !== "pasadizo").forEach((r) => {
      const l = label(r.name, `${((r.x1 - r.x0) * (r.z1 - r.z0)).toFixed(1)} m²`);
      l.position.set((r.x0 + r.x1) / 2, (murosCortados ? 1.3 : 0.15) + (vista === "planta" ? 0 : 0.9), (r.z0 + r.z1) / 2);
      g.add(l);
    });
    const lav = layout.furniture.find((f) => f.type === "lavadero");
    if (lav) {
      const l = label("Lavadero", "fibra de vidrio");
      l.position.set(lav.x + 0.4, 0.2, lav.z + 0.9);
      g.add(l);
    }
    // centrar sombra
    c.scene.children.forEach((o) => {
      if (o instanceof THREE.DirectionalLight) { o.target.position.set(largo / 2, 0, ancho / 2); o.position.set(largo / 2 - 8, 14, ancho / 2 - 6); }
    });
    c.needsRender = true;
  }, [largo, ancho, altura, espesorMuro, habitaciones, murosCortados, mostrarTecho, vista]);

  // Cámara: 3D o planta, y reencuadre
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const cx = largo / 2, cz = ancho / 2;
    const size = Math.max(largo, ancho + 2.4);
    if (vista === "planta") {
      c.ortho.userData.span = size * 1.25;
      c.ortho.position.set(cx, 30, cz + 0.6);
      c.ortho.up.set(0, 0, -1);
      c.ortho.lookAt(cx, 0, cz + 0.6);
      c.controls.object = c.ortho;
      c.controls.enableRotate = false;
      c.camera = c.ortho;
    } else {
      // en pantallas angostas la cámara se aleja para que entre toda la casa
      const narrow = hostRef.current ? hostRef.current.clientWidth / Math.max(1, hostRef.current.clientHeight) < 1 : false;
      const k = narrow ? 1.75 : 1.05;
      c.persp.position.set(cx - size * 0.75 * k, size * 1.0 * k, cz - size * 1.05 * k);
      c.controls.object = c.persp;
      c.controls.enableRotate = true;
      c.camera = c.persp;
    }
    c.controls.target.set(cx, 0.6, cz + 0.4);
    c.controls.update();
    // reajustar proyección ortográfica
    const host = hostRef.current;
    if (host) {
      const a = host.clientWidth / Math.max(1, host.clientHeight);
      const span = (c.ortho.userData.span as number) || 10;
      c.ortho.left = (-span * a) / 2; c.ortho.right = (span * a) / 2; c.ortho.top = span / 2; c.ortho.bottom = -span / 2;
      c.ortho.zoom = 1;
      c.ortho.updateProjectionMatrix();
    }
    c.needsRender = true;
    // reencuadrar solo al cambiar de vista, el tamaño del lote o al pulsar "Centrar"
  }, [vista, largo, ancho, resetNonce]);

  return <div ref={hostRef} className="viv3d relative h-full w-full overflow-hidden" />;
}
