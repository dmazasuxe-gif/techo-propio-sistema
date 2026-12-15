"use client";

import React, { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Ruler, Building2, Hammer, ArrowRight, ShieldCheck, Clock, Award, 
  LucideIcon, HardHat, Pickaxe, Shovel, Truck, Warehouse, Wrench, Paintbrush,
  X, ChevronLeft, ChevronRight, CheckCircle2, FileSearch, Home, PhoneCall, 
  Sparkles, MapPin, BadgeCheck, FileText, Check, ArrowUpRight, Menu, Box
} from 'lucide-react';
import type { LandingContent, LandingConfig } from '@/lib/landing_db';
import { DEFAULT_LANDING_CONTENT } from '@/lib/landing_db';
import { getExpedienteStatusBadge } from '@/lib/status-helper';
import LandingChatbot from '@/app/components/LandingChatbot';
import ModelosViviendaSection from '@/app/components/3d/ModelosViviendaSection';
import { Chip, Container, EASE_OUT_EXPO, PillLink, RevealText, Rise, RollText, RollingNumber, SectionHead } from '@/app/components/landing/ui';

const iconMap: Record<string, LucideIcon> = {
  Ruler, Building2, Hammer, ArrowRight, ShieldCheck, Clock, Award,
  HardHat, Pickaxe, Shovel, Truck, Warehouse, Wrench, Paintbrush,
  CheckCircle2, FileSearch, Home, PhoneCall, Sparkles, MapPin, BadgeCheck, FileText, Check
};

function ProjectCarousel({ images }: { images: string[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!images || images.length <= 1) return;
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % images.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [images]);

  if (!images || images.length === 0) return null;

  return (
    <div className="relative w-full h-full overflow-hidden bg-ink/[0.05]">
      <AnimatePresence initial={false}>
        <motion.img
          key={index}
          src={images[index]}
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 1.2, ease: "easeInOut" }}
          className="absolute inset-0 w-full h-full object-cover"
          loading="lazy"
          alt="Proyecto Constructora Maza Quiroz"
        />
      </AnimatePresence>
      {images.length > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10 px-2.5 py-1.5 rounded-full bg-[#17181a]/50">
          {images.map((_, i) => (
            <span
              key={i}
              className={`block rounded-full transition-all duration-300 ${i === index ? 'w-5 h-1.5 bg-white' : 'w-1.5 h-1.5 bg-white/50'}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function AboutCarousel({ images }: { images: string[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!images || images.length <= 1) return;
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % images.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [images]);

  if (!images || images.length === 0) return null;

  return (
    <div className="relative w-full h-full overflow-hidden bg-ink/[0.05]">
      <AnimatePresence initial={false}>
        <motion.img
          key={index}
          src={images[index]}
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 1.2, ease: "easeInOut" }}
          className="absolute inset-0 w-full h-full object-cover"
          alt="Constructora Maza Quiroz Equipo"
        />
      </AnimatePresence>
    </div>
  );
}

export default function LandingPage() {
  const router = useRouter();
  
  const [clickTimestamps, setClickTimestamps] = useState<number[]>([]);
  const [config, setConfig] = useState<LandingContent>(DEFAULT_LANDING_CONTENT);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);

  // Status Search State
  const [searchDni, setSearchDni] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResult, setSearchResult] = useState<any[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Modal & Menu States
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showAnnouncement, setShowAnnouncement] = useState(true);
  const [viewingGalleryIndex, setViewingGalleryIndex] = useState<number | null>(null);
  const [galleryImageIndex, setGalleryImageIndex] = useState(0);
  const tracked = React.useRef(false);
  const [scrolled, setScrolled] = useState(false);
  // null = aún cargando; número = modelos 3D activos encontrados
  const [models3DCount, setModels3DCount] = useState<number | null>(null);

  // El menú flotante sube y gana fondo al hacer scroll
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [mobileMenuOpen]);

  const trackInteraction = useCallback((btnName: string) => {
    fetch('/api/track-visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: `boton_${btnName}`, eventType: 'click' })
    }).catch(console.error);
  }, []);

  useEffect(() => {
    if (!tracked.current) {
      tracked.current = true;
      fetch('/api/track-visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: window.location.pathname, eventType: 'pageview' })
      }).catch(console.error);
    }
    setMounted(true);
    fetch(`/api/landing-config?t=${Date.now()}`)
      .then(r => r.json())
      .then((data: LandingConfig) => {
        if (data && data.content) {
          setConfig({
            ...DEFAULT_LANDING_CONTENT,
            ...data.content,
            topBar: { ...DEFAULT_LANDING_CONTENT.topBar!, ...(data.content.topBar || {}) },
            nav: { ...DEFAULT_LANDING_CONTENT.nav, ...(data.content.nav || {}) },
            hero: { 
              ...DEFAULT_LANDING_CONTENT.hero, 
              ...(data.content.hero || {}),
              showStats: data.content.hero?.showStats ?? (Array.isArray(data.content.hero?.stats) ? data.content.hero.stats.length > 0 : true),
              stats: Array.isArray(data.content.hero?.stats)
                ? data.content.hero.stats 
                : DEFAULT_LANDING_CONTENT.hero.stats
            },
            services: { 
              ...DEFAULT_LANDING_CONTENT.services, 
              ...(data.content.services || {}),
              items: data.content.services?.items?.map((item, i) => ({
                ...DEFAULT_LANDING_CONTENT.services.items[i],
                ...item,
                images: item.images || []
              })) || DEFAULT_LANDING_CONTENT.services.items
            },
            standard: {
              ...DEFAULT_LANDING_CONTENT.standard,
              ...(data.content.standard || {}),
              items: Array.isArray(data.content.standard?.items) && data.content.standard.items.length > 0
                ? data.content.standard.items
                : DEFAULT_LANDING_CONTENT.standard.items
            },
            models3D: {
              ...DEFAULT_LANDING_CONTENT.models3D!,
              ...(data.content.models3D || {})
            },
            process: {
              ...DEFAULT_LANDING_CONTENT.process!,
              ...(data.content.process || {}),
              steps: Array.isArray(data.content.process?.steps) && data.content.process.steps.length > 0
                ? data.content.process.steps
                : DEFAULT_LANDING_CONTENT.process!.steps
            },
            footer: { 
              ...DEFAULT_LANDING_CONTENT.footer, 
              ...(data.content.footer || {}), 
              links: data.content.footer?.links || DEFAULT_LANDING_CONTENT.footer.links, 
              socialLinks: data.content.footer?.socialLinks || DEFAULT_LANDING_CONTENT.footer.socialLinks 
            },
            statusSearch: { 
              ...DEFAULT_LANDING_CONTENT.statusSearch, 
              ...(data.content.statusSearch || {}),
              bullets: Array.isArray(data.content.statusSearch?.bullets) && data.content.statusSearch.bullets.length > 0
                ? data.content.statusSearch.bullets
                : DEFAULT_LANDING_CONTENT.statusSearch.bullets
            },
            projects: { ...DEFAULT_LANDING_CONTENT.projects, ...(data.content.projects || {}) },
            about: { 
              ...DEFAULT_LANDING_CONTENT.about, 
              ...(data.content.about || {}),
              images: data.content.about?.images || DEFAULT_LANDING_CONTENT.about.images
            },
            announcement: { 
              ...DEFAULT_LANDING_CONTENT.announcement, 
              ...(data.content.announcement || {}),
              images: data.content.announcement?.images || [],
              backdropOpacity: data.content.announcement?.backdropOpacity ?? 80
            },
            fonts: data.content.fonts || {},
            colors: data.content.colors || {}
          });
        }
      })
      .catch(console.error)
      .finally(() => setIsLoadingConfig(false));
  }, []);

  useEffect(() => {
    if (!config.hero.images || config.hero.images.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentImageIndex((prev) => (prev + 1) % config.hero.images.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [config.hero.images]);

  // Triple-click shortcut to admin panel
  const handleLogoClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const now = Date.now();
    const newTimestamps = [...clickTimestamps, now].slice(-3);
    setClickTimestamps(newTimestamps);

    if (newTimestamps.length === 3) {
      const timeDifference = newTimestamps[2] - newTimestamps[0];
      if (timeDifference < 1000) {
        localStorage.removeItem('techo-propio-logged-in');
        router.push('/sistema');
      }
    }
  }, [clickTimestamps, router]);

  const wppText = config?.hero?.whatsappMessage || "Hola, deseo información para postular al Bono Techo Propio con Constructora Maza Quiroz.";
  const formattedPhone = (config?.hero?.phone || '').replace(/\D/g,'');
  // El CMS puede guardar el número con o sin el código de Perú (+51): no duplicarlo
  const wppNumber = formattedPhone.length === 11 && formattedPhone.startsWith('51') ? formattedPhone : `51${formattedPhone}`;
  const wppLink = `https://wa.me/${wppNumber}?text=${encodeURIComponent(wppText)}`;

  // Announcement Carousel
  const [announcementImageIndex, setAnnouncementImageIndex] = useState(0);

  useEffect(() => {
    if (!config.announcement?.images || config.announcement.images.length <= 1 || !showAnnouncement) return;
    const interval = setInterval(() => {
      setAnnouncementImageIndex((prev) => (prev + 1) % config.announcement.images.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [config.announcement?.images, showAnnouncement]);

  const handleStatusSearch = async () => {
    trackInteraction('consulta_dni');
    setSearchError(null);
    setSearchResult(null);
    
    if (!searchDni) {
      setSearchError("Por favor ingrese su número de DNI.");
      return;
    }
    if (!/^\d{8}$/.test(searchDni)) {
      setSearchError("El DNI debe contener exactamente 8 dígitos numéricos.");
      return;
    }

    setSearchLoading(true);
    try {
      const res = await fetch(`/api/consulta-estado?dni=${searchDni}`);
      const data = await res.json();
      
      if (!res.ok) {
        setSearchError(data.error || "Error al realizar la consulta.");
      } else if (!data.results || data.results.length === 0) {
        setSearchError("No se encontró ningún expediente registrado con este DNI. Contáctanos por WhatsApp para verificar tu postulación.");
      } else {
        setSearchResult(data.results);
      }
    } catch {
      setSearchError("El servicio de consulta no está disponible temporalmente.");
    } finally {
      setSearchLoading(false);
    }
  };

  const getStyle = (key: string): React.CSSProperties => {
    const s: React.CSSProperties = {};
    if (config.fonts?.[key]) {
      s.fontFamily = config.fonts[key];
    }
    if (config.colors?.[key]) {
      s.color = config.colors[key];
    }
    return s;
  };

  // Solo la fuente elegida en el CMS: el color se fija para que el texto se lea sobre la foto
  const getFont = (key: string): React.CSSProperties =>
    config.fonts?.[key] ? { fontFamily: config.fonts[key] } : {};


  const heroImages = config?.hero?.images?.length ? config.hero.images : ["https://images.unsplash.com/photo-1541888081622-15cb343d3b40?q=80&w=2070&auto=format&fit=crop"];
  const bandImage = config.standard?.image || heroImages[0];
  // Una sección que no se muestra (apagada en el CMS o sin datos) no debe tener enlace en el menú
  const models3DOn = (config.models3D?.enabled ?? true) && models3DCount !== 0;
  const hiddenSections: Record<string, boolean> = {
    '#servicios': !(config.services?.enabled ?? true),
    '#estandar': !(config.standard?.enabled ?? true),
    '#modelos-3d': !models3DOn,
    '#proceso': !(config.process?.enabled ?? true),
    '#proyectos': !(config.projects?.enabled ?? true),
    '#nosotros': !config.about?.enabled,
  };
  const navLinks = (config.nav.links || []).filter(
    (link) =>
      !link.label?.toLowerCase().includes('consulta') &&
      !link.href?.toLowerCase().includes('consulta') &&
      !hiddenSections[(link.href || '').trim().toLowerCase()]
  );
  const topBarOn = config.topBar?.enabled ?? true;

  if (isLoadingConfig) {
    return (
      <div className="landing-root min-h-screen flex flex-col items-center justify-center p-6">
        <div className="size-10 rounded-full border-2 border-ink/10 border-t-ink animate-spin" aria-hidden="true" />
        <p className="mt-6 text-[15px] font-medium tracking-[-0.01em] text-ink">Constructora Maza Quiroz</p>
        <p className="mt-1 text-[14px] text-ink-soft">Cargando…</p>
      </div>
    );
  }

  if (!mounted) return <div className="landing-root min-h-screen" />;

  return (
    <div className="landing-root min-h-screen overflow-x-clip relative flex flex-col">

      {/* ================= COMUNICADO (modal editable desde el CMS) ================= */}
      <AnimatePresence>
        {config.announcement?.enabled && showAnnouncement && config.announcement.images && config.announcement.images.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-[250] flex items-center justify-center p-4"
            style={{ backgroundColor: `rgba(17, 17, 19, ${(config.announcement.backdropOpacity ?? 80) / 100})` }}
            onClick={() => setShowAnnouncement(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Comunicado"
          >
            <button
              onClick={() => setShowAnnouncement(false)}
              className="absolute top-5 right-5 z-[260] flex size-12 items-center justify-center rounded-full bg-white text-ink shadow-lg transition-transform hover:scale-105 active:scale-95"
              aria-label="Cerrar comunicado"
            >
              <X className="size-5" />
            </button>
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.97, opacity: 0 }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
              className="relative w-full max-w-4xl max-h-[85vh] overflow-hidden rounded-[28px] bg-white p-2 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={announcementImageIndex}
                  src={config.announcement.images[announcementImageIndex]}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35 }}
                  alt="Comunicado de Constructora Maza Quiroz"
                  className="w-full h-full max-h-[80vh] object-contain rounded-[22px]"
                />
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= GALERÍA DE FOTOS DE SERVICIOS ================= */}
      <AnimatePresence>
        {viewingGalleryIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#111113]/95 p-4 md:p-8"
            role="dialog"
            aria-modal="true"
            aria-label="Galería de fotos"
          >
            <button
              onClick={() => setViewingGalleryIndex(null)}
              className="absolute top-5 right-5 z-50 flex size-12 items-center justify-center rounded-full bg-white text-ink transition-transform hover:scale-105 active:scale-95"
              aria-label="Cerrar galería"
            >
              <X className="size-5" />
            </button>
            {config.services.items[viewingGalleryIndex]?.images?.length > 0 ? (
              <div className="relative flex h-[80vh] w-full max-w-6xl items-center justify-center">
                <AnimatePresence mode="wait">
                  <motion.img
                    key={galleryImageIndex}
                    src={config.services.items[viewingGalleryIndex].images[galleryImageIndex]}
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
                    className="max-h-full max-w-full rounded-[24px] object-contain"
                    alt={`Foto ${galleryImageIndex + 1} de ${config.services.items[viewingGalleryIndex].title}`}
                  />
                </AnimatePresence>
                {config.services.items[viewingGalleryIndex].images.length > 1 && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setGalleryImageIndex((prev) => (prev - 1 + config.services.items[viewingGalleryIndex].images.length) % config.services.items[viewingGalleryIndex].images.length);
                      }}
                      className="absolute left-2 top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/20 transition-colors hover:bg-white/25 sm:left-4"
                      aria-label="Foto anterior"
                    >
                      <ChevronLeft className="size-6" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setGalleryImageIndex((prev) => (prev + 1) % config.services.items[viewingGalleryIndex].images.length);
                      }}
                      className="absolute right-2 top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/20 transition-colors hover:bg-white/25 sm:right-4"
                      aria-label="Foto siguiente"
                    >
                      <ChevronRight className="size-6" />
                    </button>
                    <span className="tabular absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/15 px-3 py-1 text-[13px] text-white">
                      {galleryImageIndex + 1} / {config.services.items[viewingGalleryIndex].images.length}
                    </span>
                  </>
                )}
              </div>
            ) : (
              <p className="text-lg text-white">Este servicio todavía no tiene fotos.</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= RESULTADO DE CONSULTA POR DNI ================= */}
      <AnimatePresence>
        {searchResult && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-[300] flex items-end justify-center bg-[#111113]/60 p-0 sm:items-center sm:p-4"
            onClick={() => setSearchResult(null)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dni-result-title"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
              className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-t-[28px] bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[28px] sm:p-8"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setSearchResult(null)}
                className="absolute right-4 top-4 flex size-11 items-center justify-center rounded-full bg-ink/[0.05] text-ink transition-colors hover:bg-ink/10 sm:right-6 sm:top-6"
                aria-label="Cerrar resultado"
              >
                <X className="size-5" />
              </button>

              <Chip>Resultado de tu consulta</Chip>
              <h2 id="dni-result-title" className="mt-4 pr-12 text-[28px] font-medium leading-[1.1] tracking-[-0.03em] text-ink sm:text-[34px]">
                Estado de tu expediente
              </h2>

              <ul className="mt-6 space-y-3">
                {searchResult.map((res, i) => {
                  const badge = getExpedienteStatusBadge(res.estado);
                  return (
                    <li key={i} className="rounded-[20px] bg-canvas p-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-[13px] text-ink-soft">Postulante</p>
                          <p className="truncate text-[18px] font-medium tracking-[-0.01em] text-ink">{res.postulante}</p>
                        </div>
                        <span className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-ink ring-1 ring-ink/10">
                          <span className="size-2 rounded-full" style={{ backgroundColor: badge.hexColor }} aria-hidden="true" />
                          {badge.label}
                        </span>
                      </div>
                      <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-ink/[0.08] pt-4 text-[14px] sm:grid-cols-3">
                        <div>
                          <dt className="text-[13px] text-ink-soft">DNI</dt>
                          <dd className="tabular mt-0.5 font-medium text-ink">{res.dni_postulante}</dd>
                        </div>
                        <div>
                          <dt className="text-[13px] text-ink-soft">Registrado</dt>
                          <dd className="tabular mt-0.5 font-medium text-ink">{res.created_at ? new Date(res.created_at).toLocaleDateString('es-PE') : '—'}</dd>
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                          <dt className="text-[13px] text-ink-soft">Ubicación del terreno</dt>
                          <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-ink">
                            <MapPin className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
                            {[res.departamento, res.provincia, res.distrito].filter(Boolean).join(' · ') || 'No registrada'}
                          </dd>
                        </div>
                      </dl>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-[20px] bg-ink p-5 text-white sm:flex-row sm:items-center">
                <p className="text-[15px] text-white/80">¿Tienes observaciones o quieres acelerar tu trámite?</p>
                <PillLink href={wppLink} external variant="light" icon={<PhoneCall className="size-4" />}>
                  Hablar con un asesor
                </PillLink>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= FRANJA SUPERIOR (CMS: topBar) ================= */}
      {topBarOn && (
        <div className="relative z-40 h-10 px-5 sm:px-8">
          <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-3 text-[13px] text-ink-soft">
            <div className="flex min-w-0 items-center gap-2">
              <span className="size-1.5 shrink-0 rounded-full bg-emerald-600" aria-hidden="true" />
              <span className="truncate font-medium text-ink" style={getStyle('topBar.badgeText')}>
                {config.topBar?.badgeText || "Entidad Técnica Autorizada"}
              </span>
              <span className="hidden truncate lg:inline" style={getStyle('topBar.description')}>
                · {config.topBar?.description || "Programa Techo Propio · Fondo MIVIVIENDA (Construcción en Sitio Propio)"}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-4">
              <a href={`tel:+${wppNumber}`} className="tabular hidden hover:text-ink md:inline" style={getStyle('hero.phone')}>
                {config.hero.phone}
              </a>
              <span className="rounded-full bg-ink/[0.05] px-2.5 py-0.5 font-medium text-ink" style={getStyle('topBar.subsidioText')}>
                {config.topBar?.subsidioText || "Bono 100% Gratuito"}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ================= MENÚ FLOTANTE ================= */}
      <header
        className={`fixed inset-x-0 z-50 transition-[top] duration-500 ease-out-expo ${scrolled ? 'top-3' : topBarOn ? 'top-[60px] sm:top-[64px]' : 'top-5'}`}
      >
        <nav aria-label="Principal" className="mx-auto flex max-w-[1320px] items-center justify-between gap-3 px-4 sm:px-8 lg:px-10">
          {/* Logo (triple clic → panel) */}
          <div
            className={`flex min-w-0 cursor-pointer select-none items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-4 transition-colors duration-500 ${scrolled ? 'bg-[#17181a]/80 backdrop-blur-xl' : 'bg-transparent'}`}
            onClick={handleLogoClick}
            title="Constructora Maza Quiroz"
          >
            <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white">
              {config.nav.logoImage ? (
                <img src={config.nav.logoImage} alt="Logo Maza Quiroz" className="h-full w-full object-contain p-1" />
              ) : (
                <Building2 className="size-5 text-ink" />
              )}
            </div>
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-[15px] font-semibold tracking-[-0.01em] text-white" style={getFont('nav.logoText')}>
                {config.nav.logoText || "MAZA QUIROZ"}
              </span>
              <span className="truncate text-[11px] font-medium uppercase tracking-[0.06em] text-white/70" style={getFont('nav.logoSubtitle')}>
                {config.nav.logoSubtitle || "CONSTRUCTORA & ET"}
              </span>
            </div>
          </div>

          {/* Enlaces de escritorio en píldora */}
          <div className="hidden items-center gap-1 rounded-full bg-[#17181a]/70 p-1.5 ring-1 ring-white/10 backdrop-blur-xl lg:flex">
            {navLinks.map((link) => (
              <a
                key={link.href + link.label}
                href={link.href}
                className="group rounded-full px-4 py-2 text-[14px] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                style={getStyle(`nav.links.${(config.nav.links || []).indexOf(link)}.label`)}
              >
                <RollText>{link.label}</RollText>
              </a>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={wppLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackInteraction('whatsapp_nav')}
              className="group hidden min-h-[48px] items-center gap-2 rounded-full bg-white py-1.5 pl-5 pr-1.5 text-[14px] font-medium text-ink transition-colors hover:bg-white/90 sm:inline-flex"
            >
              <span style={getFont('nav.ctaText')}>
                <RollText>{config.nav.ctaText || "Contáctanos"}</RollText>
              </span>
              <span className="flex size-9 items-center justify-center rounded-full bg-ink text-white transition-transform duration-500 ease-out-expo group-hover:rotate-[-45deg]">
                <ArrowRight className="size-4" />
              </span>
            </a>
            <button
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="flex size-12 items-center justify-center rounded-full bg-[#17181a]/80 text-white ring-1 ring-white/10 backdrop-blur-xl transition-transform active:scale-95 lg:hidden"
              aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </nav>
      </header>

      {/* ================= MENÚ MÓVIL ================= */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
            className="fixed inset-x-3 top-3 z-[180] flex max-h-[calc(100svh-24px)] flex-col overflow-y-auto rounded-[28px] bg-ink p-5 pt-[max(1.25rem,env(safe-area-inset-top))] text-white shadow-2xl lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Menú"
          >
            <div className="flex items-center justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white">
                  {config.nav.logoImage ? (
                    <img src={config.nav.logoImage} alt="" className="h-full w-full object-contain p-1" />
                  ) : (
                    <Building2 className="size-5 text-ink" />
                  )}
                </div>
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-[15px] font-semibold">{config.nav.logoText || "MAZA QUIROZ"}</p>
                  <p className="truncate text-[11px] uppercase tracking-[0.06em] text-white/60">{config.nav.logoSubtitle || "CONSTRUCTORA & ET"}</p>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="flex size-12 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/15"
                aria-label="Cerrar menú"
              >
                <X className="size-5" />
              </button>
            </div>

            <a
              href="#consulta-estado"
              onClick={() => setMobileMenuOpen(false)}
              className="mt-6 flex items-center justify-between rounded-[20px] bg-white p-4 text-ink transition-transform active:scale-[0.98]"
            >
              <span className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-ink text-white">
                  <FileSearch className="size-5" />
                </span>
                <span>
                  <span className="block text-[13px] text-ink-soft">¿Ya postulaste?</span>
                  <span className="block text-[16px] font-medium">Consulta tu DNI</span>
                </span>
              </span>
              <ArrowRight className="size-5" />
            </a>

            <nav aria-label="Secciones" className="mt-4 flex flex-col">
              {navLinks.map((link, i) => (
                <a
                  key={i}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between border-b border-white/10 py-4 text-[20px] font-medium tracking-[-0.02em] text-white/90 transition-colors hover:text-white"
                >
                  <span>{link.label}</span>
                  <ArrowUpRight className="size-5 text-white/40" />
                </a>
              ))}
            </nav>

            <div className="mt-6 space-y-3">
              <a
                href={wppLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => { trackInteraction('whatsapp_drawer'); setMobileMenuOpen(false); }}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-accent px-5 text-[15px] font-medium text-white transition-colors hover:bg-accent-strong"
              >
                <PhoneCall className="size-4" />
                Postular por WhatsApp
              </a>
              <p className="text-center text-[14px] text-white/60">
                Central: <a href={`tel:+${wppNumber}`} className="tabular font-medium text-white hover:underline">{config.hero.phone}</a>
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="flex w-full flex-1 flex-col">

        {/* ================= PORTADA ================= */}
        {(config.hero?.enabled ?? true) ? (
          <section className="px-2 pb-2 sm:px-3 sm:pb-3" aria-label="Portada">
            <div className="relative isolate flex min-h-[calc(100svh-16px)] flex-col overflow-hidden rounded-[28px] bg-ink text-white sm:rounded-[36px] lg:min-h-[max(680px,calc(100svh-64px))]">
              <div className="absolute inset-0 -z-10">
                <AnimatePresence initial={false}>
                  <motion.div
                    key={currentImageIndex}
                    initial={{ opacity: 0, scale: 1.06 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 1.8, ease: EASE_OUT_EXPO }}
                    className="absolute inset-0"
                  >
                    <Image
                      src={heroImages[currentImageIndex % heroImages.length]}
                      alt="Vivienda construida por Constructora Maza Quiroz"
                      fill
                      priority
                      unoptimized
                      sizes="100vw"
                      className="object-cover"
                    />
                  </motion.div>
                </AnimatePresence>
                {/* Oscurecido editable (CMS: hero.bgOpacity) + degradado para que el texto se lea */}
                <div className="absolute inset-0 bg-ink" style={{ opacity: Math.min(1, Math.max(0, (config.hero.bgOpacity ?? 30) / 100)) }} />
                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(17,17,19,0.55)_0%,rgba(17,17,19,0)_28%,rgba(17,17,19,0.1)_50%,rgba(17,17,19,0.82)_100%)]" />
              </div>

              <div className="mt-auto w-full px-5 pb-6 pt-36 sm:px-8 sm:pb-8 lg:px-12 lg:pb-10">
                <div className="grid grid-cols-1 items-end gap-10 lg:grid-cols-12">
                  <div className="lg:col-span-8">
                    <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease: EASE_OUT_EXPO }}>
                      <Chip tone="dark" style={getStyle('hero.badgeText')}>
                        {config.hero.badgeText || "Entidad Técnica Autorizada Fondo MIVIVIENDA"}
                      </Chip>
                      <h1
                        className="mt-5 max-w-[16ch] text-balance text-[40px] font-medium leading-[1.02] tracking-[-0.035em] sm:text-[56px] lg:text-[72px]"
                        style={getStyle('hero.title')}
                      >
                        {config.hero.title ? (
                          config.hero.titleHighlight && config.hero.title.includes(config.hero.titleHighlight) ? (
                            <>
                              {config.hero.title.split(config.hero.titleHighlight)[0]}
                              <span className="text-accent-tint" style={getStyle('hero.titleHighlight')}>{config.hero.titleHighlight}</span>
                              {config.hero.title.split(config.hero.titleHighlight)[1]}
                            </>
                          ) : (
                            config.hero.title
                          )
                        ) : (
                          <>Construimos tu hogar de material noble con el <span className="text-accent-tint">subsidio del Estado</span>.</>
                        )}
                      </h1>
                      <p className="mt-5 max-w-[56ch] text-pretty text-[16px] leading-[1.6] text-white/80 sm:text-[18px]" style={getStyle('hero.subtitle')}>
                        {config.hero.subtitle || "Accede al Bono Familiar Habitacional (BFH) modalidad Construcción en Sitio Propio. Transformamos tu lote en una vivienda moderna y antisísmica sin cuota inicial ni préstamos bancarios."}
                      </p>
                    </motion.div>
                    <motion.div
                      className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap"
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 1, delay: 0.12, ease: EASE_OUT_EXPO }}
                    >
                      <PillLink href="#consulta-estado" variant="light" icon={<FileSearch className="size-4" />} style={getStyle('hero.ctaPrimaryText')}>
                        {config.hero.ctaPrimaryText || "Consultar estado DNI"}
                      </PillLink>
                      <PillLink
                        href={wppLink}
                        external
                        variant="glass"
                        icon={<PhoneCall className="size-4" />}
                        onClick={() => trackInteraction('whatsapp_hero')}
                        style={getStyle('hero.ctaSecondaryText')}
                      >
                        {config.hero.ctaSecondaryText || "Postular por WhatsApp"}
                      </PillLink>
                    </motion.div>
                  </div>

                  {/* Tarjeta flotante hacia los modelos 3D */}
                  {models3DOn && (
                    <motion.a
                      href="#modelos-3d"
                      initial={{ opacity: 0, y: 24 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 1, delay: 0.25, ease: EASE_OUT_EXPO }}
                      className="group hidden items-center gap-4 rounded-[24px] bg-white p-2.5 pr-5 text-ink shadow-xl lg:col-span-4 lg:flex lg:self-start lg:justify-self-end"
                    >
                      <span className="relative size-[88px] shrink-0 overflow-hidden rounded-[18px] bg-canvas">
                        <img src={heroImages[1] || bandImage} alt="" className="h-full w-full object-cover transition-transform duration-700 ease-out-expo group-hover:scale-105" />
                        <span className="absolute inset-0 flex items-center justify-center">
                          <span className="flex size-9 items-center justify-center rounded-full bg-white/90 text-ink">
                            <Box className="size-4" />
                          </span>
                        </span>
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[16px] font-medium tracking-[-0.01em]">Recorre tu casa en 3D</span>
                        <span className="mt-0.5 block text-[14px] text-ink-soft">Gira y explora cada modelo</span>
                        <span className="mt-2 inline-flex items-center gap-1 text-[14px] font-medium">
                          <RollText>Ver modelos</RollText>
                          <ArrowUpRight className="size-4 transition-transform duration-500 ease-out-expo group-hover:rotate-45" />
                        </span>
                      </span>
                    </motion.a>
                  )}
                </div>

                {/* Cifras editables (CMS: hero.stats) con dígitos rodantes */}
                {(config.hero.showStats ?? true) && Array.isArray(config.hero.stats) && config.hero.stats.length > 0 && (
                  <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-white/20 pt-6 md:grid-cols-4">
                    {config.hero.stats.map((st, sIdx) => (
                      <div key={sIdx} className="min-w-0">
                        <dt className="sr-only">{st.label}</dt>
                        <dd>
                          <RollingNumber
                            value={st.num}
                            className="text-[34px] font-medium leading-none tracking-[-0.03em] sm:text-[44px]"
                            style={getStyle(`hero.stats.${sIdx}.num`)}
                          />
                          <p className="mt-2 text-[14px] font-medium text-white" style={getStyle(`hero.stats.${sIdx}.label`)} aria-hidden="true">
                            {st.label}
                          </p>
                          <p className="mt-0.5 text-[13px] leading-snug text-white/65" style={getStyle(`hero.stats.${sIdx}.sublabel`)}>
                            {st.sublabel}
                          </p>
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </div>
          </section>
        ) : (
          <div className="h-24" aria-hidden="true" />
        )}

        {/* ================= CONSULTA DE ESTADO POR DNI ================= */}
        {(config.statusSearch?.enabled ?? true) && (
          <section className="scroll-mt-24 py-20 sm:py-28" id="consulta-estado">
            <Container>
              <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
                <div className="lg:col-span-5">
                  <Chip style={getStyle('statusSearch.sectionBadge')}>
                    {config.statusSearch.sectionBadge || "Portal de verificación"}
                  </Chip>
                  <h2 className="mt-5 text-balance text-[34px] font-medium leading-[1.06] tracking-[-0.03em] sm:text-[44px]" style={getStyle('statusSearch.sectionTitle')}>
                    {config.statusSearch.sectionTitle || "Consulta el estado de tu postulación"}
                  </h2>
                  <p className="mt-5 max-w-[48ch] text-[16px] leading-[1.65] text-ink-soft sm:text-[17px]" style={getStyle('statusSearch.sectionDesc')}>
                    {config.statusSearch.sectionDesc || "Si ya te registraste con nosotros, consulta en tiempo real la fase de tu expediente ante el Fondo MIVIVIENDA."}
                  </p>
                  <ul className="mt-8 space-y-3">
                    {(config.statusSearch.bullets || []).map((bullet, bIdx) => (
                      <li key={bIdx} className="flex items-start gap-3 text-[15px] text-ink">
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-ink text-white">
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                        <span style={getStyle(`statusSearch.bullets.${bIdx}`)}>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="lg:col-span-7">
                  <Rise>
                    <div className="rounded-[32px] bg-white p-6 sm:p-10">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-[20px] font-medium tracking-[-0.02em] sm:text-[24px]" style={getStyle('statusSearch.title')}>
                          {config.statusSearch.title || "Ingresa tu DNI"}
                        </h3>
                        <span className="rounded-full bg-ink/[0.05] px-3 py-1 text-[13px] font-medium text-ink-soft">8 dígitos</span>
                      </div>
                      <p className="mt-2 text-[15px] leading-[1.6] text-ink-soft" style={getStyle('statusSearch.subtitle')}>
                        {config.statusSearch.subtitle || "Ingresa tu número de DNI para consultar el avance y el estado de aprobación de tu vivienda."}
                      </p>

                      <form
                        className="mt-8 flex flex-col gap-3 sm:flex-row"
                        onSubmit={(e) => { e.preventDefault(); handleStatusSearch(); }}
                      >
                        <label htmlFor="dni-input" className="sr-only">Número de DNI</label>
                        <div className="relative flex-1">
                          <input
                            id="dni-input"
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            pattern="[0-9]*"
                            maxLength={8}
                            value={searchDni}
                            onChange={(e) => setSearchDni(e.target.value.replace(/\D/g, '').slice(0, 8))}
                            placeholder={config.statusSearch.placeholder || "Ej: 71234567"}
                            aria-invalid={!!searchError}
                            aria-describedby={searchError ? "dni-error" : undefined}
                            className="tabular min-h-[56px] w-full rounded-full bg-canvas px-6 text-[18px] font-medium tracking-[0.08em] text-ink outline-none ring-1 ring-ink/10 transition-shadow placeholder:tracking-normal placeholder:text-ink-faint focus:ring-2 focus:ring-ink disabled:opacity-60"
                            disabled={searchLoading}
                          />
                          {searchDni.length === 8 && (
                            <CheckCircle2 className="absolute right-5 top-1/2 size-5 -translate-y-1/2 text-emerald-600" aria-hidden="true" />
                          )}
                        </div>
                        <button
                          type="submit"
                          disabled={searchLoading || searchDni.length !== 8}
                          className="group inline-flex min-h-[56px] items-center justify-center gap-3 rounded-full bg-ink py-1.5 pl-6 pr-1.5 text-[15px] font-medium text-white transition-colors hover:bg-[#2a2b2e] disabled:cursor-not-allowed disabled:opacity-40"
                          style={getStyle('statusSearch.buttonText')}
                        >
                          {searchLoading ? (
                            <>
                              <span>Verificando…</span>
                              <span className="flex size-11 items-center justify-center rounded-full bg-white/15">
                                <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                              </span>
                            </>
                          ) : (
                            <>
                              <RollText>{config.statusSearch.buttonText || "Consultar estado"}</RollText>
                              <span className="flex size-11 items-center justify-center rounded-full bg-white text-ink transition-transform duration-500 ease-out-expo group-hover:rotate-[-45deg] group-disabled:rotate-0">
                                <ArrowRight className="size-4" />
                              </span>
                            </>
                          )}
                        </button>
                      </form>

                      {searchError && (
                        <motion.p
                          id="dni-error"
                          role="alert"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="mt-4 flex items-start gap-2.5 rounded-[18px] bg-red-50 p-4 text-[14px] font-medium text-red-800"
                        >
                          <X className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                          <span>{searchError}</span>
                        </motion.p>
                      )}

                      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-ink/[0.08] pt-5 text-[14px] text-ink-soft">
                        <span>Consulta en línea las 24 horas</span>
                        <a href={wppLink} target="_blank" rel="noopener noreferrer" className="group inline-flex items-center gap-1 font-medium text-ink">
                          <RollText>¿Aún no postulas? Inscríbete</RollText>
                          <ArrowUpRight className="size-4 text-accent transition-transform duration-500 ease-out-expo group-hover:rotate-45" />
                        </a>
                      </div>
                    </div>
                  </Rise>
                </div>
              </div>
            </Container>
          </section>
        )}

        {/* ================= NUESTRA EXPERIENCIA (servicios) ================= */}
        {(config.services?.enabled ?? true) && (
          <section className="scroll-mt-24 py-20 sm:py-28" id="servicios">
            <Container>
              <SectionHead
                label={config.services.badgeText || "Experiencia"}
                labelStyle={getStyle('services.badgeText')}
                title={config.services.title || "Nuestra experiencia constructiva"}
                titleStyle={getStyle('services.title')}
                subtitle={config.services.subtitle || "Ingeniería de precisión aplicada con rigor normativo para garantizar solidez, habitabilidad y durabilidad."}
                subtitleStyle={getStyle('services.subtitle')}
              />

              <div className={`mt-14 grid grid-cols-1 gap-4 sm:gap-5 ${(config?.services?.items || []).length === 2 ? "md:grid-cols-2" : (config?.services?.items || []).length === 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
                {(config?.services?.items || []).map((service, i) => {
                  const Icon = iconMap[service.iconType] || Hammer;
                  const hasImages = service.images && service.images.length > 0;
                  const openGallery = () => {
                    if (!hasImages) return;
                    setGalleryImageIndex(0);
                    setViewingGalleryIndex(i);
                  };
                  return (
                    <Rise key={i} delay={i * 0.08} className="h-full">
                      <div
                        onClick={openGallery}
                        onKeyDown={(e) => { if (hasImages && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openGallery(); } }}
                        {...(hasImages ? { role: 'button', tabIndex: 0, 'aria-label': `Ver fotos de ${service.title}` } : {})}
                        className={`group flex h-full flex-col rounded-[28px] bg-white p-7 transition-[transform,box-shadow] duration-500 ease-out-expo sm:p-8 ${hasImages ? 'cursor-pointer hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(23,24,26,0.25)]' : ''}`}
                      >
                        <div className="flex items-start justify-between">
                          <span className="flex size-12 items-center justify-center rounded-full bg-ink/[0.05] text-ink transition-colors duration-500 group-hover:bg-ink group-hover:text-white">
                            <Icon className="size-5" strokeWidth={1.75} />
                          </span>
                          {hasImages && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-ink/[0.05] px-3 py-1 text-[13px] font-medium text-ink">
                              {service.images.length} fotos
                            </span>
                          )}
                        </div>
                        <h3 className="mt-10 text-[22px] font-medium leading-[1.2] tracking-[-0.02em]" style={getStyle(`services.items.${i}.title`)}>
                          {service.title}
                        </h3>
                        <p className="mt-3 flex-1 text-[15px] leading-[1.65] text-ink-soft" style={getStyle(`services.items.${i}.desc`)}>
                          {service.desc}
                        </p>
                        <div className="mt-8 flex items-end justify-between gap-4 border-t border-ink/[0.08] pt-6">
                          <div>
                            <RollingNumber value={service.statNum || "0"} className="text-[40px] font-medium leading-none tracking-[-0.03em]" style={getStyle(`services.items.${i}.statNum`)} />
                            <p className="mt-2 text-[14px] text-ink-soft" style={getStyle(`services.items.${i}.statText`)}>
                              {service.statText || "Dato"}
                            </p>
                          </div>
                          {hasImages && (
                            <span className="flex size-11 items-center justify-center rounded-full bg-ink text-white transition-transform duration-500 ease-out-expo group-hover:rotate-[-45deg]">
                              <ArrowRight className="size-4" />
                            </span>
                          )}
                        </div>
                      </div>
                    </Rise>
                  );
                })}
              </div>
            </Container>
          </section>
        )}

        {/* ================= EL ESTÁNDAR (calidad) ================= */}
        {(config.standard?.enabled ?? true) && (
          <section className="scroll-mt-24 py-20 sm:py-28" id="estandar">
            <Container>
              <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
                <div className="lg:col-span-6">
                  <div className="relative overflow-hidden rounded-[32px] bg-ink lg:sticky lg:top-24">
                    <div className="relative aspect-[4/5] w-full sm:aspect-[5/4] lg:aspect-[4/5]">
                      <img
                        src={bandImage}
                        alt="Control de calidad en obra de Constructora Maza Quiroz"
                        className="h-full w-full object-cover"
                        loading="lazy"
                        onError={(e) => { if (e.currentTarget.src !== heroImages[0]) e.currentTarget.src = heroImages[0]; }}
                      />
                      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(17,17,19,0)_50%,rgba(17,17,19,0.6)_100%)]" />
                    </div>
                    <div className="absolute inset-x-3 bottom-3 rounded-[24px] bg-white p-5 sm:inset-x-4 sm:bottom-4 sm:p-6">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-accent" style={getStyle('standard.qualityBadgeTitle')}>
                          {config.standard?.qualityBadgeTitle || "Control de calidad"}
                        </p>
                        <span className="text-[12px] font-medium text-ink-soft">RNE</span>
                      </div>
                      <p className="mt-1.5 text-[16px] font-medium leading-[1.4] tracking-[-0.01em]" style={getStyle('standard.qualityBadgeSubtitle')}>
                        {config.standard?.qualityBadgeSubtitle || "Ensayos de probeta de concreto y resistencia de compresión en cada vaciado."}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6 lg:pt-2">
                  <Chip style={getStyle('standard.badgeText')}>{config.standard.badgeText || "Garantía"}</Chip>
                  <h2 className="mt-5 text-balance text-[34px] font-medium leading-[1.06] tracking-[-0.03em] sm:text-[44px] lg:text-[52px]" style={getStyle('standard.titleHtml')}>
                    {config.standard.titleHtml || "El estándar Maza Quiroz"}
                  </h2>
                  <RevealText
                    text={config.standard.subtitle || "No solo construimos paredes; diseñamos estabilidad para tu familia."}
                    className="mt-6 text-pretty text-[20px] font-medium leading-[1.45] tracking-[-0.015em] text-ink sm:text-[24px]"
                    style={getStyle('standard.subtitle')}
                  />

                  <ul className="mt-10 border-t border-ink/[0.1]">
                    {(config.standard?.items || []).map((pillar, pIdx) => {
                      const Icon = iconMap[pillar.iconType] || Award;
                      return (
                        <li key={pIdx} className="flex gap-5 border-b border-ink/[0.1] py-6">
                          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-ink">
                            <Icon className="size-5" strokeWidth={1.75} />
                          </span>
                          <div>
                            <h3 className="text-[18px] font-medium leading-[1.3] tracking-[-0.015em]" style={getStyle(`standard.items.${pIdx}.title`)}>
                              {pillar.title}
                            </h3>
                            <p className="mt-1.5 text-[15px] leading-[1.65] text-ink-soft" style={getStyle(`standard.items.${pIdx}.desc`)}>
                              {pillar.desc}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </Container>
          </section>
        )}

        {/* ================= MODELOS 3D (visor intacto) ================= */}
        {(config.models3D?.enabled ?? true) && <ModelosViviendaSection onLoaded={setModels3DCount} />}

        {/* ================= PROCESO PASO A PASO ================= */}
        {(config.process?.enabled ?? true) && (
          <section className="scroll-mt-24 py-20 sm:py-28" id="proceso">
            <Container>
              <SectionHead
                label={config.process?.badgeText || "Paso a paso"}
                labelStyle={getStyle('process.badgeText')}
                title={config.process?.title || "¿Cómo obtener tu vivienda Techo Propio?"}
                titleStyle={getStyle('process.title')}
                subtitle={config.process?.subtitle || "Nos encargamos de todo el trámite técnico y administrativo ante el Fondo MIVIVIENDA."}
                subtitleStyle={getStyle('process.subtitle')}
              />

              <ol className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
                {(config.process?.steps || []).map((step, sIdx) => {
                  const stepIcons = [FileText, Ruler, BadgeCheck, Home];
                  const StepIcon = stepIcons[sIdx % stepIcons.length];
                  return (
                    <li key={sIdx}>
                      <Rise delay={sIdx * 0.08} className="h-full">
                        <div className="flex h-full flex-col rounded-[28px] bg-white p-7">
                          <div className="flex items-center justify-between">
                            <span className="tabular text-[15px] font-medium text-ink-faint" style={getStyle(`process.steps.${sIdx}.number`)}>
                              {step.number}
                            </span>
                            <span className="flex size-11 items-center justify-center rounded-full bg-ink/[0.05] text-ink">
                              <StepIcon className="size-5" strokeWidth={1.75} />
                            </span>
                          </div>
                          <h3 className="mt-10 text-[20px] font-medium leading-[1.25] tracking-[-0.02em]" style={getStyle(`process.steps.${sIdx}.title`)}>
                            {step.title}
                          </h3>
                          <p className="mt-2.5 flex-1 text-[15px] leading-[1.65] text-ink-soft" style={getStyle(`process.steps.${sIdx}.desc`)}>
                            {step.desc}
                          </p>
                          {step.badge && (
                            <span className="mt-6 w-fit rounded-full bg-ink/[0.05] px-3 py-1.5 text-[13px] font-medium text-ink" style={getStyle(`process.steps.${sIdx}.badge`)}>
                              {step.badge}
                            </span>
                          )}
                        </div>
                      </Rise>
                    </li>
                  );
                })}
              </ol>
            </Container>

            {/* Banda de cierre con foto (CMS: process.banner*) */}
            <div className="mt-20 px-2 sm:mt-28 sm:px-3">
              <div className="relative isolate overflow-hidden rounded-[28px] bg-ink text-white sm:rounded-[36px]">
                <img src={heroImages[heroImages.length > 2 ? 2 : 0]} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" loading="lazy" />
                <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(17,17,19,0.85)_0%,rgba(17,17,19,0.55)_55%,rgba(17,17,19,0.25)_100%)]" />
                <Container className="py-20 sm:py-28 lg:py-36">
                  <h2 className="max-w-[18ch] text-balance text-[36px] font-medium leading-[1.04] tracking-[-0.035em] sm:text-[52px] lg:text-[64px]" style={getStyle('process.bannerTitle')}>
                    {config.process?.bannerTitle || "¿Tienes un terreno propio y deseas construir tu casa?"}
                  </h2>
                  <p className="mt-5 max-w-[52ch] text-[16px] leading-[1.6] text-white/80 sm:text-[18px]" style={getStyle('process.bannerSubtitle')}>
                    {config.process?.bannerSubtitle || "Comunícate hoy con nuestros ingenieros y asesores para validar tu postulación."}
                  </p>
                  <div className="mt-8">
                    <PillLink
                      href={wppLink}
                      external
                      variant="light"
                      icon={<PhoneCall className="size-4" />}
                      onClick={() => trackInteraction('whatsapp_banner_proceso')}
                      style={getStyle('process.bannerCta')}
                    >
                      {config.process?.bannerCta || "Postular ahora"}
                    </PillLink>
                  </div>
                </Container>
              </div>
            </div>
          </section>
        )}

        {/* ================= OBRAS ENTREGADAS ================= */}
        {(config.projects?.enabled ?? true) && (
          <section className="scroll-mt-24 py-20 sm:py-28" id="proyectos">
            <Container>
              <SectionHead
                label={config.projects.badgeText || "Obras reales"}
                labelStyle={getStyle('projects.badgeText')}
                title={config.projects.title || "Obras entregadas y en ejecución"}
                titleStyle={getStyle('projects.title')}
                subtitle={config.projects.subtitle || "Familias que ya disfrutan de su vivienda digna y segura."}
                subtitleStyle={getStyle('projects.subtitle')}
              />

              <div className="mt-14 grid grid-cols-1 gap-x-5 gap-y-10 md:grid-cols-3">
                {(config?.projects?.items || []).map((item, idx) => (
                  <Rise key={idx} delay={idx * 0.08}>
                    <article className="group">
                      <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] bg-ink/[0.05]">
                        <ProjectCarousel images={item.images} />
                        <span className="absolute left-4 top-4 z-20 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-ink">
                          Techo Propio
                        </span>
                      </div>
                      <div className="mt-5 flex items-start justify-between gap-4">
                        <h3 className="text-[20px] font-medium leading-[1.25] tracking-[-0.02em]" style={getStyle(`projects.items.${idx}.title`)}>
                          {item.title}
                        </h3>
                        <span className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-600/10 px-2.5 py-1 text-[13px] font-medium text-emerald-800">
                          <CheckCircle2 className="size-3.5" aria-hidden="true" /> Entregado
                        </span>
                      </div>
                      <p className="mt-2 flex items-center gap-1.5 border-t border-ink/[0.08] pt-3 text-[14px] text-ink-soft">
                        <MapPin className="size-3.5 text-accent" aria-hidden="true" /> Construcción en sitio propio
                      </p>
                    </article>
                  </Rise>
                ))}
              </div>
            </Container>
          </section>
        )}

        {/* ================= NOSOTROS ================= */}
        {config.about?.enabled && (
          <section className="scroll-mt-24 py-20 sm:py-28" id="nosotros">
            <Container>
              <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
                <div className="lg:col-span-5">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-[32px] bg-ink/[0.05]">
                    <AboutCarousel images={config.about.images || (config.about.image ? [config.about.image] : [])} />
                  </div>
                </div>
                <div className="lg:col-span-7 lg:pt-2">
                  <Chip style={getStyle('about.badgeText')}>{config.about.badgeText || "Nosotros"}</Chip>
                  <h2 className="mt-5 text-balance text-[34px] font-medium leading-[1.06] tracking-[-0.03em] sm:text-[44px] lg:text-[52px]" style={getStyle('about.title')}>
                    {config.about.title || "Sobre Constructora Maza Quiroz"}
                  </h2>
                  <p className="mt-5 text-[19px] font-medium leading-[1.45] tracking-[-0.01em] text-ink sm:text-[22px]" style={getStyle('about.subtitle')}>
                    {config.about.subtitle || "Entidad Técnica autorizada para hacer realidad tu casa propia"}
                  </p>
                  <p className="mt-6 max-w-[62ch] whitespace-pre-wrap text-[16px] leading-[1.7] text-ink-soft" style={getStyle('about.content')}>
                    {config.about.content}
                  </p>
                  <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-3 rounded-[20px] bg-white p-4 text-[15px] font-medium">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink/[0.05]"><ShieldCheck className="size-5" strokeWidth={1.75} /></span>
                      Registro oficial de Entidad Técnica
                    </div>
                    <div className="flex items-center gap-3 rounded-[20px] bg-white p-4 text-[15px] font-medium">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink/[0.05]"><Award className="size-5" strokeWidth={1.75} /></span>
                      Supervisión de calidad continua
                    </div>
                  </div>
                </div>
              </div>
            </Container>
          </section>
        )}
      </main>

      {/* ================= PIE DE PÁGINA ================= */}
      <footer className="px-2 pb-2 pt-8 sm:px-3 sm:pb-3" id="contacto">
        <div className="rounded-[28px] bg-ink pb-8 pt-14 text-white sm:rounded-[36px] sm:pt-20">
          <Container>
            <div className="grid grid-cols-1 gap-12 border-b border-white/10 pb-14 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <div className="flex cursor-pointer items-center gap-3" onClick={handleLogoClick}>
                  <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white">
                    {config.footer.logoImage ? (
                      <img src={config.footer.logoImage} alt="Logo Maza Quiroz" className="h-full w-full object-contain p-1" />
                    ) : (
                      <Building2 className="size-6 text-ink" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[17px] font-semibold tracking-[-0.01em]" style={getStyle('footer.companyName')}>
                      {config.footer.companyName || "CONSTRUCTORA MAZA QUIROZ"}
                    </p>
                    <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-white/60" style={getStyle('footer.subtitle')}>
                      {config.footer.subtitle || "Entidad Técnica Techo Propio"}
                    </p>
                  </div>
                </div>
                <p className="mt-6 max-w-[44ch] text-[15px] leading-[1.65] text-white/70" style={getStyle('footer.description')}>
                  {config.footer.description || "Ingeniería de precisión y arquitectura sismorresistente para las familias del Perú."}
                </p>
                <div className="mt-6 max-w-[44ch] rounded-[20px] bg-white/[0.06] p-4 text-[14px] leading-[1.6] text-white/70" style={getStyle('footer.accreditationNote')}>
                  <span className="mb-1 block font-medium text-white">Acreditación MIVIVIENDA</span>
                  {config.footer.accreditationNote || "Construcción en Sitio Propio (CSP) avalada por el Ministerio de Vivienda, Construcción y Saneamiento."}
                </div>
              </div>

              <div className="lg:col-span-3">
                <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-white/50">Navegación</h3>
                <ul className="mt-5 space-y-3 text-[15px]">
                  {(config.footer.links || []).map((link, lIdx) => hiddenSections[(link.href || '').trim().toLowerCase()] ? null : (
                    <li key={lIdx}>
                      <a href={link.href} className="group inline-flex text-white/80 transition-colors hover:text-white" style={getStyle(`footer.links.${lIdx}.label`)}>
                        <RollText>{link.label}</RollText>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-4">
                <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-white/50">Contacto</h3>
                <div className="mt-5 space-y-3 text-[15px] text-white/80">
                  <p className="flex items-center gap-2.5">
                    <PhoneCall className="size-4 shrink-0 text-accent-soft" aria-hidden="true" />
                    <a href={`tel:+${wppNumber}`} className="tabular font-medium text-white hover:underline" style={getStyle('hero.phone')}>{config.hero.phone}</a>
                  </p>
                  {config.footer.email && (
                    <p className="flex items-center gap-2.5">
                      <span className="w-4 text-center font-medium text-accent-soft" aria-hidden="true">@</span>
                      <a href={`mailto:${config.footer.email}`} className="break-all hover:underline" style={getStyle('footer.email')}>{config.footer.email}</a>
                    </p>
                  )}
                </div>

                {(config?.footer?.socialLinks || []).length > 0 && (
                  <div className="mt-6 flex flex-wrap gap-2">
                    {(config.footer.socialLinks || []).map((social, i) => {
                      const short: Record<string, string> = { facebook: 'FB', instagram: 'IG', linkedin: 'IN', tiktok: 'TK', youtube: 'YT' };
                      return (
                        <a
                          key={i}
                          href={social.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => trackInteraction(social.platform)}
                          className="flex size-11 items-center justify-center rounded-full bg-white/[0.08] text-[12px] font-semibold text-white transition-colors hover:bg-white hover:text-ink"
                          aria-label={social.platform}
                        >
                          {short[social.platform] || social.platform.substring(0, 2).toUpperCase()}
                        </a>
                      );
                    })}
                  </div>
                )}

                <div className="mt-8">
                  <PillLink href={wppLink} external variant="light" icon={<PhoneCall className="size-4" />}>
                    Chatear con un asesor
                  </PillLink>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-start justify-between gap-4 pt-8 text-[13px] text-white/50 sm:flex-row sm:items-center">
              <p style={getStyle('footer.copyright')}>
                © {new Date().getFullYear()} {config.footer.copyright || "Constructora Maza Quiroz. Todos los derechos reservados."}
              </p>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                {(config?.footer?.links || [])
                  .filter((link) => !['soporte', 'faqs', 'contáctanos', 'contactanos'].includes(link.label.toLowerCase()))
                  .map((link, i) => {
                    const isTrabaja = link.label.toLowerCase().includes('trabaja');
                    return (
                      <a key={i} href={isTrabaja ? wppLink : link.href} className="transition-colors hover:text-white">{link.label}</a>
                    );
                  })}
              </div>
            </div>
          </Container>
        </div>
      </footer>

      {/* Asistente virtual (personaje con chroma key, sin cambios) */}
      {(config.chatbot?.enabled ?? true) && <LandingChatbot config={config.chatbot} />}
    </div>
  );
}
