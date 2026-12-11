"use client";

import { useState } from "react";
import { hexToHsv, hsvToHex, type Hsv } from "@/lib/colors";
import { cn } from "@/lib/utils";

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const SPECTRUM =
  "linear-gradient(to bottom, rgba(255,255,255,0), #fff), linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)";

function relative(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) };
}

/** Glisser sur la zone : `apply` reçoit la position relative (0–1) du pointeur. */
function dragProps(apply: (x: number, y: number) => void) {
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.focus();
      const { x, y } = relative(e);
      apply(x, y);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const { x, y } = relative(e);
      apply(x, y);
    },
  };
}

const ringShadow = "0 0 0 1px rgba(0,0,0,.4), inset 0 0 0 1px rgba(0,0,0,.25), 0 1px 4px rgba(0,0,0,.35)";

/**
 * Sélecteur de couleur : spectre (teinte en abscisse, saturation en ordonnée),
 * aperçu de la couleur choisie et curseur vertical de luminosité. `value` et `onChange` : #RRGGBB.
 */
export function ColorPicker({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (hex: string) => void;
  className?: string;
}) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
  const [seen, setSeen] = useState(value);
  // Valeur modifiée de l'extérieur (champ hexadécimal) : on repart d'elle, sans perdre la teinte sur nos propres émissions.
  if (value !== seen) {
    setSeen(value);
    if (value.toLowerCase() !== hsvToHex(hsv)) setHsv(hexToHsv(value));
  }

  const emit = (next: Hsv) => {
    const hex = hsvToHex(next);
    setHsv(next);
    setSeen(hex);
    onChange(hex);
  };

  const spectrumKeys = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    const moves: Record<string, Partial<Hsv> | undefined> = {
      ArrowLeft: { h: clamp(hsv.h - step, 0, 360) },
      ArrowRight: { h: clamp(hsv.h + step, 0, 360) },
      ArrowUp: { s: clamp(hsv.s + step / 100, 0, 1) },
      ArrowDown: { s: clamp(hsv.s - step / 100, 0, 1) },
    };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    emit({ ...hsv, ...m });
  };

  const brightnessKeys = (e: React.KeyboardEvent) => {
    const step = (e.shiftKey ? 10 : 1) / 100;
    const v =
      e.key === "ArrowUp" || e.key === "ArrowRight"
        ? hsv.v + step
        : e.key === "ArrowDown" || e.key === "ArrowLeft"
          ? hsv.v - step
          : e.key === "Home"
            ? 1
            : e.key === "End"
              ? 0
              : null;
    if (v === null) return;
    e.preventDefault();
    emit({ ...hsv, v: clamp(v, 0, 1) });
  };

  const hex = hsvToHex(hsv);
  const top = hsvToHex({ ...hsv, v: 1 });
  const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

  return (
    <div className={cn("flex h-44 gap-3", className)}>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Teinte et saturation"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        aria-valuetext={`Teinte ${Math.round(hsv.h)}°, saturation ${Math.round(hsv.s * 100)} %`}
        className={cn("relative min-w-0 flex-1 cursor-crosshair touch-none rounded-lg select-none", focusRing)}
        style={{ background: SPECTRUM }}
        onKeyDown={spectrumKeys}
        {...dragProps((x, y) => emit({ ...hsv, h: x * 360, s: 1 - y }))}
      >
        <span
          className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white"
          style={{ left: `${(hsv.h / 360) * 100}%`, top: `${(1 - hsv.s) * 100}%`, boxShadow: ringShadow }}
        />
      </div>

      <div
        aria-hidden
        className="w-14 shrink-0 rounded-lg border border-black/10 sm:w-20"
        style={{ background: hex }}
      />

      <div
        role="slider"
        tabIndex={0}
        aria-label="Luminosité"
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv.v * 100)}
        className={cn("relative w-7 shrink-0 cursor-pointer touch-none rounded-full select-none", focusRing)}
        style={{ background: `linear-gradient(to bottom, ${top}, #000)` }}
        onKeyDown={brightnessKeys}
        {...dragProps((_, y) => emit({ ...hsv, v: 1 - y }))}
      >
        <span
          className="pointer-events-none absolute left-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#222]"
          style={{ top: `${(1 - hsv.v) * 100}%`, boxShadow: ringShadow }}
        />
      </div>
    </div>
  );
}
