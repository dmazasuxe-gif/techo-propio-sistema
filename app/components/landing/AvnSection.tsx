"use client";

import React from "react";
import { ArrowUpRight, Box, FileText, ImageIcon, Link2, MapPin, PhoneCall, PlayCircle } from "lucide-react";
import type { AvnResource, AvnSection as AvnSectionData } from "@/lib/landing_db";
import { Container, PillLink, Rise, SectionHead } from "./ui";

const RESOURCE_META: Record<AvnResource["type"], { icon: React.ComponentType<{ className?: string }>; word: string }> = {
  pdf: { icon: FileText, word: "PDF" },
  image: { icon: ImageIcon, word: "Imágenes" },
  video: { icon: PlayCircle, word: "Video" },
  link: { icon: Link2, word: "Enlace" },
};

function ResourceLink({ resource }: { resource: AvnResource }) {
  const meta = RESOURCE_META[resource.type] || RESOURCE_META.link;
  const Icon = meta.icon;
  return (
    <a
      href={resource.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex min-h-[52px] items-center justify-between gap-3 rounded-full bg-canvas py-1.5 pl-1.5 pr-4 text-[14px] font-medium text-ink transition-colors hover:bg-ink hover:text-white"
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-ink">
          <Icon className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block truncate">{resource.label || meta.word}</span>
          <span className="block text-[12px] font-normal text-ink-soft transition-colors group-hover:text-white/60">{meta.word}</span>
        </span>
      </span>
      <ArrowUpRight className="size-4 shrink-0 transition-transform duration-500 ease-out-expo group-hover:rotate-45" />
    </a>
  );
}

export default function AvnSection({
  avn,
  getStyle,
  wppLink,
  onWhatsApp,
}: {
  avn: AvnSectionData;
  getStyle: (key: string) => React.CSSProperties;
  wppLink: string;
  onWhatsApp?: () => void;
}) {
  const projects = avn.projects || [];

  return (
    <section className="scroll-mt-24 py-20 sm:py-28" id="proyectos-avn">
      <Container>
        <SectionHead
          label={avn.badgeText}
          labelStyle={getStyle("avn.badgeText")}
          title={avn.title}
          titleStyle={getStyle("avn.title")}
          subtitle={avn.subtitle}
          subtitleStyle={getStyle("avn.subtitle")}
        />

        {projects.length === 0 ? (
          <Rise className="mt-14">
            <div className="flex flex-col items-start justify-between gap-6 rounded-[32px] bg-ink p-8 text-white sm:flex-row sm:items-center sm:p-10">
              <p className="max-w-[52ch] text-[18px] leading-[1.5] tracking-[-0.01em] text-white/85 sm:text-[20px]" style={getStyle("avn.emptyText")}>
                {avn.emptyText}
              </p>
              <PillLink href={wppLink} external variant="light" icon={<PhoneCall className="size-4" />} onClick={onWhatsApp}>
                Quiero información
              </PillLink>
            </div>
          </Rise>
        ) : (
          <div className="mt-14 space-y-5">
            {projects.map((project, i) => (
              <Rise key={i} delay={Math.min(i, 3) * 0.06}>
                <article className="grid grid-cols-1 gap-6 rounded-[32px] bg-white p-3 sm:p-4 lg:grid-cols-12 lg:gap-10">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-[24px] bg-ink/[0.05] lg:col-span-5 lg:aspect-auto lg:min-h-[340px]">
                    {project.image ? (
                      <img src={project.image} alt={project.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-ink-faint">
                        <ImageIcon className="size-10" />
                      </div>
                    )}
                    {project.status && (
                      <span className="absolute left-4 top-4 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-ink" style={getStyle(`avn.projects.${i}.status`)}>
                        {project.status}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col px-3 pb-4 sm:px-4 lg:col-span-7 lg:px-0 lg:py-6 lg:pr-6">
                    <h3 className="text-[26px] font-medium leading-[1.15] tracking-[-0.025em] sm:text-[32px]" style={getStyle(`avn.projects.${i}.title`)}>
                      {project.title}
                    </h3>
                    {project.location && (
                      <p className="mt-2 flex items-center gap-1.5 text-[15px] text-ink-soft">
                        <MapPin className="size-4 text-accent" aria-hidden="true" />
                        {project.location}
                      </p>
                    )}
                    {project.desc && (
                      <p className="mt-4 max-w-[62ch] whitespace-pre-wrap text-[16px] leading-[1.65] text-ink-soft" style={getStyle(`avn.projects.${i}.desc`)}>
                        {project.desc}
                      </p>
                    )}

                    {project.showroomSlug && (
                      <a
                        href={`/showroom/${project.showroomSlug}`}
                        className="group mt-6 flex min-h-[64px] items-center justify-between gap-3 rounded-[22px] bg-ink py-2 pl-2 pr-5 text-white transition-colors hover:bg-black"
                      >
                        <span className="flex items-center gap-3">
                          <span className="flex size-12 shrink-0 items-center justify-center rounded-[16px] bg-white/10">
                            <Box className="size-5" />
                          </span>
                          <span>
                            <span className="block text-[16px] font-medium tracking-[-0.01em]">Ver showroom 3D</span>
                            <span className="block text-[13px] text-white/65">Recorre la lotización y elige tu lote</span>
                          </span>
                        </span>
                        <ArrowUpRight className="size-5 shrink-0 transition-transform duration-500 ease-out-expo group-hover:rotate-45" />
                      </a>
                    )}

                    {project.resources.length > 0 && (
                      <div className="mt-6 grid grid-cols-1 gap-2 border-t border-ink/[0.08] pt-6 sm:grid-cols-2">
                        {project.resources
                          .filter((r) => r.url)
                          .map((r, ri) => (
                            <ResourceLink key={ri} resource={r} />
                          ))}
                      </div>
                    )}

                    <div className="mt-auto pt-6">
                      <a
                        href={wppLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={onWhatsApp}
                        className="inline-flex items-center gap-1.5 text-[15px] font-medium text-ink underline decoration-ink/25 underline-offset-4 transition-colors hover:decoration-ink"
                      >
                        Consultar por este proyecto
                        <ArrowUpRight className="size-4" />
                      </a>
                    </div>
                  </div>
                </article>
              </Rise>
            ))}
          </div>
        )}
      </Container>
    </section>
  );
}
