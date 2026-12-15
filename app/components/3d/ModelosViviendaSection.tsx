"use client";

import React, { useEffect, useState } from 'react';
import { ModeloVivienda } from '@/app/types';
import ModeloCard from './ModeloCard';
import Visor3DModal from './Visor3DModal';
import { Container, Rise, SectionHead } from '@/app/components/landing/ui';

export default function ModelosViviendaSection({ onLoaded }: { onLoaded?: (count: number) => void } = {}) {
  const [modelos, setModelos] = useState<ModeloVivienda[]>([]);
  const [loading, setLoading] = useState(true);
  const [modeloActivo, setModeloActivo] = useState<ModeloVivienda | null>(null);

  useEffect(() => {
    async function loadModelos() {
      try {
        // Solo obtener los modelos activos para la landing page
        const res = await fetch('/api/modelos-vivienda?activosOnly=true');
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setModelos(list);
        onLoaded?.(list.length);
      } catch (error) {
        console.error('Error al cargar modelos de vivienda:', error);
        onLoaded?.(0);
      } finally {
        setLoading(false);
      }
    }
    loadModelos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return (
      <section className="py-20 sm:py-28" aria-busy="true" aria-label="Modelos de vivienda 3D">
        <Container>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 sm:gap-5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="aspect-[4/5] animate-pulse rounded-[28px] bg-ink/[0.05]" />
            ))}
          </div>
        </Container>
      </section>
    );
  }

  if (modelos.length === 0) {
    return null; // Si no hay modelos activos, no mostramos la sección para no romper el flujo visual.
  }

  return (
    <section className="scroll-mt-24 py-20 sm:py-28" id="modelos-3d">
      <Container>
        <SectionHead
          label="Modelos 3D"
          title="Conoce nuestras viviendas en 3D"
          subtitle="Explora nuestros modelos de vivienda y conoce cada propuesta desde diferentes ángulos mediante nuestro visor interactivo."
        />

        <div className="mt-14 grid grid-cols-1 gap-x-5 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
          {modelos.map((modelo, idx) => (
            <Rise key={modelo.id} delay={idx * 0.08} className="h-full">
              <ModeloCard modelo={modelo} onOpenVisor={setModeloActivo} />
            </Rise>
          ))}
        </div>
      </Container>

      {/* Visor 3D Modal */}
      <Visor3DModal 
        isOpen={!!modeloActivo} 
        onClose={() => setModeloActivo(null)}
        modeloUrl={modeloActivo?.modelo3dUrl || ""}
        nombre={modeloActivo?.nombre || ""}
        imagenUrl={modeloActivo?.imagenUrl}
      />
    </section>
  );
}
