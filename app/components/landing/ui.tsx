"use client";

import React, { useRef } from "react";
import { motion, useInView, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { ArrowUpRight } from "lucide-react";

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

/* ─────────────────────────────────────────────────────────────────────────
   Contenedor común de las secciones
   ───────────────────────────────────────────────────────────────────────── */
export function Container({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`mx-auto w-full max-w-[1320px] px-5 sm:px-8 lg:px-10 ${className}`}>{children}</div>;
}

/* Etiqueta de sección tipo chip: "• NOMBRE" */
export function Chip({
  children,
  tone = "light",
  style,
}: {
  children: React.ReactNode;
  tone?: "light" | "dark";
  style?: React.CSSProperties;
}) {
  const cls =
    tone === "dark"
      ? "bg-white/12 text-white ring-1 ring-white/15 backdrop-blur-md"
      : "bg-ink/[0.05] text-ink";
  return (
    <span
      className={`inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] ${cls}`}
      style={style}
    >
      <span className={`size-1.5 shrink-0 rounded-full ${tone === "dark" ? "bg-accent-tint" : "bg-accent"}`} />
      <span className="truncate">{children}</span>
    </span>
  );
}

/* Cabecera de sección: chip en una columna lateral, título y texto en la otra */
export function SectionHead({
  label,
  title,
  subtitle,
  labelStyle,
  titleStyle,
  subtitleStyle,
  action,
}: {
  label?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  labelStyle?: React.CSSProperties;
  titleStyle?: React.CSSProperties;
  subtitleStyle?: React.CSSProperties;
  action?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-10">
      <div className="lg:col-span-4 lg:pt-2.5">{label ? <Chip style={labelStyle}>{label}</Chip> : null}</div>
      <div className="lg:col-span-8">
        <h2
          className="text-balance text-[34px] font-medium leading-[1.06] tracking-[-0.03em] text-ink sm:text-[44px] lg:text-[52px]"
          style={titleStyle}
        >
          {title}
        </h2>
        {(subtitle || action) && (
          <div className="mt-5 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            {subtitle ? (
              <p className="max-w-[60ch] text-pretty text-[16px] leading-[1.65] text-ink-soft sm:text-[17px]" style={subtitleStyle}>
                {subtitle}
              </p>
            ) : (
              <span />
            )}
            {action}
          </div>
        )}
      </div>
    </div>
  );
}

/* Texto que rueda dentro del botón al pasar el mouse */
export function RollText({ children }: { children: React.ReactNode }) {
  return (
    <span className="roll">
      <span>{children}</span>
      <span aria-hidden="true">{children}</span>
    </span>
  );
}

type PillProps = {
  href: string;
  children: React.ReactNode;
  variant?: "light" | "dark" | "glass" | "accent";
  icon?: React.ReactNode;
  external?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
  className?: string;
};

/* Botón píldora con círculo de icono, como los de la referencia */
export function PillLink({ href, children, variant = "dark", icon, external, onClick, style, className = "" }: PillProps) {
  const palette = {
    light: "bg-white text-ink hover:bg-white/90",
    dark: "bg-ink text-white hover:bg-[#2a2b2e]",
    glass: "bg-white/12 text-white ring-1 ring-white/20 backdrop-blur-md hover:bg-white/20",
    accent: "bg-accent text-white hover:bg-accent-strong",
  }[variant];
  const dot = {
    light: "bg-ink text-white",
    dark: "bg-white text-ink",
    glass: "bg-white text-ink",
    accent: "bg-white text-accent",
  }[variant];
  return (
    <a
      href={href}
      onClick={onClick}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`group inline-flex min-h-[52px] items-center gap-3 rounded-full py-1.5 pl-1.5 pr-5 text-[15px] font-medium transition-colors duration-300 active:scale-[0.98] ${palette} ${className}`}
      style={style}
    >
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-full transition-transform duration-500 ease-out-expo group-hover:rotate-[-45deg] ${dot}`}>
        {icon ?? <ArrowUpRight className="size-4" />}
      </span>
      <RollText>{children}</RollText>
    </a>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Cifras con dígitos rodantes ("15+", "500+", "S/ 2500", "100%")
   Los caracteres que no son dígitos se quedan fijos.
   ───────────────────────────────────────────────────────────────────────── */
export function RollingNumber({ value, className = "", style }: { value: string; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduce = useReducedMotion();
  const chars = Array.from(value || "");
  let digitIndex = 0;

  return (
    <span ref={ref} className={`tabular inline-flex h-[1em] leading-none ${className}`} style={style} aria-label={value} role="text">
      {chars.map((ch, i) => {
        if (!/\d/.test(ch)) {
          return (
            <span key={i} aria-hidden="true" className="block h-[1em] whitespace-pre leading-none">
              {ch}
            </span>
          );
        }
        const target = Number(ch);
        const delay = 0.08 * digitIndex++;
        if (reduce) {
          return (
            <span key={i} aria-hidden="true" className="block h-[1em] leading-none">
              {ch}
            </span>
          );
        }
        return (
          <span key={i} aria-hidden="true" className="relative block h-[1em] overflow-hidden leading-none" style={{ width: "0.62em" }}>
            <motion.span
              className="absolute left-0 top-0 flex flex-col"
              initial={{ y: "0%" }}
              animate={inView ? { y: `-${(target + 10) * 10 / 2}%` } : { y: "0%" }}
              transition={{ duration: 1.6 + delay, delay, ease: EASE_OUT_EXPO }}
            >
              {Array.from({ length: 20 }, (_, n) => (
                <span key={n} className="block h-[1em] leading-none">
                  {n % 10}
                </span>
              ))}
            </motion.span>
          </span>
        );
      })}
    </span>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Declaración que se revela palabra por palabra al hacer scroll
   ───────────────────────────────────────────────────────────────────────── */
function RevealWord({ word, progress, range }: { word: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.16, 1]);
  return (
    <motion.span style={{ opacity }} className="inline">
      {word}{" "}
    </motion.span>
  );
}

export function RevealText({ text, className = "", style }: { text: string; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });
  const words = (text || "").split(/\s+/).filter(Boolean);

  if (reduce) {
    return (
      <p ref={ref} className={className} style={style}>
        {text}
      </p>
    );
  }
  return (
    <p ref={ref} className={className} style={style}>
      {words.map((w, i) => {
        const start = i / words.length;
        const end = Math.min(1, start + 1.5 / words.length);
        return <RevealWord key={i} word={w} progress={scrollYProgress} range={[start, end]} />;
      })}
    </p>
  );
}

/* Aparición suave al entrar en pantalla (se usa con moderación) */
export function Rise({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-8% 0px" }}
      transition={{ duration: 0.9, delay, ease: EASE_OUT_EXPO }}
    >
      {children}
    </motion.div>
  );
}
