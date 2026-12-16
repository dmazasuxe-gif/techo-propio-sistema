"use client";

import React, { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import type { CatastroGeo } from "@/lib/catastro";

export type BaseLayer = "satelite" | "mapa" | "plano";

export interface MapPin {
  key: string;            // "mz-lt"
  mz: string;
  lt: string;
  lat: number;
  lng: number;
  personas: { id: string; nombre: string; estado?: string; dni?: string }[];
}

interface Props {
  geo: CatastroGeo;
  pins: MapPin[];
  base: BaseLayer;
  focusKey?: string | null;           // "mz-lt" a resaltar y centrar
  focusNonce?: number;                // para repetir el mismo enfoque
  onOpenBeneficiary?: (id: string) => void;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

function shortName(full: string) {
  const parts = full.trim().split(/\s+/);
  return parts.length > 3 ? `${parts.slice(0, 3).join(" ")}…` : full.trim();
}

export default function CatastroMap({ geo, pins, base, focusKey, focusNonce, onOpenBeneficiary }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const LRef = useRef<typeof Leaflet | null>(null);
  const baseRef = useRef<Leaflet.TileLayer | null>(null);
  const lotLayers = useRef<Map<string, Leaflet.Polygon>>(new Map());
  const pinLayer = useRef<Leaflet.LayerGroup | null>(null);
  const pinMarkers = useRef<Map<string, Leaflet.Marker>>(new Map());
  const openCb = useRef(onOpenBeneficiary);
  const pinsRef = useRef(pins);
  const baseKindRef = useRef(base);
  useEffect(() => {
    openCb.current = onOpenBeneficiary;
    pinsRef.current = pins;
    baseKindRef.current = base;
  });

  // Crear el mapa (una vez por plano)
  useEffect(() => {
    let cancelled = false;
    let map: Leaflet.Map | null = null;

    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !elRef.current) return;
      LRef.current = L;

      map = L.map(elRef.current, {
        zoomControl: false,
        attributionControl: true,
        maxZoom: 21,
        minZoom: 12,
        zoomSnap: 0.25,
        preferCanvas: false,
      });
      mapRef.current = map;
      L.control.zoom({ position: "bottomright" }).addTo(map);

      const bounds = L.latLngBounds(geo.bounds[0], geo.bounds[1]);
      map.fitBounds(bounds, { padding: [24, 24] });
      map.setMaxBounds(bounds.pad(2));

      // Manzanas
      const mzLabels = L.layerGroup();
      for (const m of geo.manzanas) {
        L.polygon(m.poly, { color: "#f3b27a", weight: 1.6, fill: false, interactive: false }).addTo(map);
        L.marker(m.c, {
          interactive: false,
          icon: L.divIcon({ className: "catastro-mz", html: `<span>Mz ${esc(m.mz)}</span>`, iconSize: [0, 0] }),
        }).addTo(mzLabels);
      }

      // Lotes
      const ltLabels = L.layerGroup();
      lotLayers.current.clear();
      for (const l of geo.lotes) {
        const key = `${l.mz}-${l.lt}`;
        const poly = L.polygon(l.poly, {
          color: "#ffffff",
          weight: 0.8,
          opacity: 0.85,
          fillColor: "#ffffff",
          fillOpacity: 0.04,
        }).addTo(map);
        poly.bindPopup(
          `<div class="catastro-pop"><p class="t">Manzana ${esc(l.mz)} · Lote ${esc(l.lt)}</p>${
            l.area ? `<p class="s">${l.area.toLocaleString("es-PE")} m² aprox.</p>` : ""
          }<p class="s">Sin beneficiario inscrito</p></div>`
        );
        lotLayers.current.set(key, poly);
        L.marker(l.c, {
          interactive: false,
          icon: L.divIcon({ className: "catastro-lt", html: `<span>${esc(l.lt)}</span>`, iconSize: [0, 0] }),
        }).addTo(ltLabels);
      }

      // Calles
      const streetLabels = L.layerGroup();
      for (const c of geo.calles) {
        L.marker(c.p, {
          interactive: false,
          icon: L.divIcon({
            className: "catastro-calle",
            html: `<span style="transform:translate(-50%,-50%) rotate(${-(c.rot || 0)}deg)">${esc(c.text)}</span>`,
            iconSize: [0, 0],
          }),
        }).addTo(streetLabels);
      }

      pinLayer.current = L.layerGroup().addTo(map);

      // Etiquetas según el acercamiento, para que no se amontonen
      const refreshLabels = () => {
        if (!map) return;
        const z = map.getZoom();
        const toggle = (g: Leaflet.LayerGroup, show: boolean) => {
          if (show && !map!.hasLayer(g)) g.addTo(map!);
          if (!show && map!.hasLayer(g)) map!.removeLayer(g);
        };
        toggle(mzLabels, z >= 17);
        toggle(streetLabels, z >= 18);
        toggle(ltLabels, z >= 19);
        elRef.current?.classList.toggle("catastro-show-names", z >= 18);
      };
      map.on("zoomend", refreshLabels);
      refreshLabels();

      // Botón "Abrir expediente" dentro de los popups
      map.on("popupopen", (e: Leaflet.PopupEvent) => {
        const node = e.popup.getElement();
        node?.querySelectorAll<HTMLButtonElement>("button[data-open]").forEach((b) => {
          b.onclick = () => openCb.current?.(b.dataset.open || "");
        });
      });

      setBase(baseKindRef.current);
      drawPins(pinsRef.current);
    })();

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      baseRef.current = null;
      pinLayer.current = null;
    };
    // El mapa se rehace solo cuando cambia el plano
  }, [geo]);

  function setBase(kind: BaseLayer) {
    const L = LRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    if (baseRef.current) map.removeLayer(baseRef.current);
    baseRef.current = null;
    if (kind === "satelite") {
      baseRef.current = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        maxNativeZoom: 17,
        maxZoom: 21,
        attribution: "Imágenes © Esri",
      }).addTo(map);
    } else if (kind === "mapa") {
      baseRef.current = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxNativeZoom: 18,
        maxZoom: 21,
        attribution: "© OpenStreetMap",
      }).addTo(map);
    }
    baseRef.current?.bringToBack();
    elRef.current?.setAttribute("data-base", kind);
  }

  function drawPins(list: MapPin[]) {
    const L = LRef.current;
    const group = pinLayer.current;
    if (!L || !group) return;
    group.clearLayers();
    pinMarkers.current.clear();

    // Restaurar todos los lotes y pintar los ocupados
    lotLayers.current.forEach((p) => p.setStyle({ fillColor: "#ffffff", fillOpacity: 0.04 }));

    for (const pin of list) {
      const lot = lotLayers.current.get(pin.key);
      lot?.setStyle({ fillColor: "#e58b47", fillOpacity: 0.45 });

      const first = pin.personas[0];
      const extra = pin.personas.length > 1 ? ` +${pin.personas.length - 1}` : "";
      const marker = L.marker([pin.lat, pin.lng], {
        riseOnHover: true,
        icon: L.divIcon({
          className: "catastro-pin",
          html: `<span class="dot"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"/></svg></span><span class="name">${esc(shortName(first.nombre))}${extra}</span>`,
          iconSize: [0, 0],
          popupAnchor: [0, -34],
        }),
      });
      const rows = pin.personas
        .map(
          (p) => `<div class="row"><p class="t">${esc(p.nombre)}</p>${p.estado ? `<p class="s">${esc(p.estado)}</p>` : ""}${
            p.dni ? `<p class="s">DNI ${esc(p.dni)}</p>` : ""
          }<button type="button" data-open="${esc(p.id)}">Abrir expediente</button></div>`
        )
        .join("");
      marker.bindPopup(`<div class="catastro-pop"><p class="k">Manzana ${esc(pin.mz)} · Lote ${esc(pin.lt)}</p>${rows}</div>`, {
        autoPanPaddingTopLeft: [12, 64], // deja libre el selector Satélite / Mapa / Plano
        maxWidth: 260,
      });
      marker.addTo(group);
      pinMarkers.current.set(pin.key, marker);
    }
  }

  useEffect(() => { setBase(base); }, [base]);
  useEffect(() => { drawPins(pins); }, [pins]);

  // Centrar en un lote buscado
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusKey) return;
    const lot = lotLayers.current.get(focusKey);
    if (!lot) return;
    map.flyToBounds(lot.getBounds(), { maxZoom: 20, duration: 0.8 });
    const marker = pinMarkers.current.get(focusKey);
    const flash = () => {
      lot.setStyle({ color: "#f3b27a", weight: 3 });
      setTimeout(() => lot.setStyle({ color: "#ffffff", weight: 0.8 }), 2200);
      if (marker) marker.openPopup();
      else lot.openPopup();
    };
    const t = setTimeout(flash, 900);
    return () => clearTimeout(t);
  }, [focusKey, focusNonce]);

  return <div ref={elRef} className="catastro-map h-full w-full" />;
}
