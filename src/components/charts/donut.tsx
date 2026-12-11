"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { formatMoney, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCssVars } from "./use-css-vars";

/**
 * `color` : hex (#RRGGBB) ou nom de variable CSS (ex. "income").
 * `count` / `unit` : nombre d'opérations et libellé [singulier, pluriel], affichés dans l'infobulle.
 */
export type Slice = {
  key: string;
  name: string;
  color: string;
  total: number;
  count?: number;
  unit?: [string, string];
  /** Rempli pour le regroupement « Autres ». */
  members?: string[];
};

const MAX_SLICES = 7;
const INNER = 58;
const OUTER = 86;

function fold(data: Slice[]): Slice[] {
  if (data.length <= MAX_SLICES) return data;
  const head = data.slice(0, MAX_SLICES - 1);
  const tail = data.slice(MAX_SLICES - 1);
  const hasCount = tail.every((d) => d.count != null);
  return [
    ...head,
    {
      key: "others",
      name: "Autres",
      color: "ink-3",
      total: tail.reduce((s, d) => s + d.total, 0),
      count: hasCount ? tail.reduce((s, d) => s + (d.count ?? 0), 0) : undefined,
      unit: tail[0].unit,
      members: tail.map((d) => d.name),
    },
  ];
}

const cssColor = (color: string) => (color.startsWith("#") ? color : `var(--${color})`);

type Hover = { key: string; from: "chart" | "legend" };
type Point = { x: number; y: number };

export function Donut({ data, emptyLabel, highlight }: { data: Slice[]; emptyLabel: string; highlight?: string }) {
  const vars = useCssVars(["surface", "ink-3", "income", "expense"] as const);
  const [hover, setHover] = useState<Hover | null>(null);
  const [pointer, setPointer] = useState<Point | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const all = fold(data.filter((d) => d.total > 0));
  // Parts masquées par l'utilisateur (au moins une reste affichée, même si les données ont changé).
  const off = new Set(all.filter((s) => hidden.has(s.key)).map((s) => s.key));
  const hiddenNow = off.size < all.length ? off : new Set<string>();
  const slices = all.filter((s) => !hiddenNow.has(s.key));
  const total = slices.reduce((s, d) => s + d.total, 0);
  const resolve = (color: string) => (color.startsWith("#") ? color : (vars?.[color as keyof typeof vars] ?? "#999"));
  const hoverIndex = hover ? slices.findIndex((s) => s.key === hover.key) : -1;
  const focus = hoverIndex >= 0 ? hoverIndex : highlight ? slices.findIndex((s) => s.key === highlight) : -1;
  const centered = hoverIndex >= 0 ? slices[hoverIndex] : null;
  const tipSlice = hover?.from === "chart" && pointer && hoverIndex >= 0 ? slices[hoverIndex] : null;

  // Part sous le pointeur, calculée d'après la position (angle depuis midi, sens horaire) : plus fiable que les événements des sections.
  const sliceAt = (e: React.MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist < INNER - 2 || dist > OUTER + 2 || !total) return null;
    const turn = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1;
    let acc = 0;
    for (const s of slices) {
      acc += s.total / total;
      if (turn < acc) return s.key;
    }
    return slices[slices.length - 1]?.key ?? null;
  };

  const toggle = (key: string) => {
    setHover(null);
    setHidden((prev) => {
      const next = new Set(hiddenNow.size ? prev : []);
      if (next.has(key)) next.delete(key);
      else if (slices.length > 1) next.add(key);
      return next;
    });
  };

  // L'infobulle est en position fixe : on la masque au défilement (sur mobile, le doigt a quitté la part).
  useEffect(() => {
    if (!tipSlice) return;
    const hide = () => {
      setHover(null);
      setPointer(null);
    };
    window.addEventListener("scroll", hide, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", hide, { capture: true });
  }, [tipSlice]);

  if (!all.length) return <div className="grid h-[200px] place-items-center text-sm text-ink-3">{emptyLabel}</div>;

  return (
    <div className="@container min-w-0">
      <div className="flex min-w-0 flex-col items-center gap-5 @xl:flex-row">
        <div
          className="relative h-[180px] w-[180px] shrink-0"
          onMouseMove={(e) => {
            setPointer({ x: e.clientX, y: e.clientY });
            const key = sliceAt(e);
            setHover((h) =>
              key
                ? h?.key === key && h.from === "chart"
                  ? h
                  : { key, from: "chart" }
                : h?.from === "chart"
                  ? null
                  : h,
            );
          }}
          onMouseLeave={() => {
            setPointer(null);
            setHover((h) => (h?.from === "chart" ? null : h));
          }}
        >
          {vars && (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="total"
                  nameKey="name"
                  innerRadius={INNER}
                  outerRadius={OUTER}
                  paddingAngle={slices.length > 1 ? 1.5 : 0}
                  stroke={vars.surface}
                  strokeWidth={2}
                  startAngle={90}
                  endAngle={-270}
                  isAnimationActive={false}
                >
                  {slices.map((s, i) => (
                    <Cell
                      key={s.key}
                      fill={resolve(s.color)}
                      opacity={focus < 0 || focus === i ? 1 : 0.35}
                      className="cursor-pointer outline-none"
                    />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          )}
          {/* Centre : total, ou la part survolée (graphique ou légende). */}
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
            {centered ? (
              <div className="max-w-[104px]">
                <p className="truncate text-xs text-ink-3">{centered.name}</p>
                <p className="tabular text-lg leading-tight font-semibold text-ink">
                  {formatPercent(centered.total / total)}
                </p>
                <p className="tabular truncate text-[11px] text-ink-2">{formatMoney(centered.total)}</p>
              </div>
            ) : (
              <div>
                <p className="text-xs text-ink-3">Total</p>
                <p className="tabular text-[13px] font-semibold text-ink">{formatMoney(total)}</p>
              </div>
            )}
          </div>
        </div>
        <div className="flex w-full min-w-0 flex-col">
          <ul className="flex flex-col gap-0.5">
            {all.map((s) => {
              const isOff = hiddenNow.has(s.key);
              const locked = !isOff && slices.length === 1;
              const color = cssColor(s.color);
              const action = locked
                ? "Au moins une part doit rester affichée"
                : `${isOff ? "Afficher" : "Masquer"} « ${s.name} »`;
              return (
                <li
                  key={s.key}
                  onMouseEnter={() => !isOff && setHover({ key: s.key, from: "legend" })}
                  onMouseLeave={() => setHover(null)}
                >
                  <button
                    type="button"
                    aria-pressed={!isOff}
                    disabled={locked}
                    onClick={() => toggle(s.key)}
                    title={s.members ? `${action} — Inclut : ${s.members.join(", ")}` : action}
                    className={cn(
                      "flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors enabled:cursor-pointer",
                      !isOff && slices[focus]?.key === s.key ? "bg-surface-2" : "enabled:hover:bg-surface-2",
                    )}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ background: isOff ? "transparent" : color, border: `1.5px solid ${color}` }}
                    />
                    <span className={cn("min-w-0 flex-1 truncate", isOff ? "text-ink-3 line-through" : "text-ink-2")}>
                      {s.name}
                    </span>
                    <span className="tabular shrink-0 text-right text-ink-3 sm:w-12">
                      {isOff ? "—" : formatPercent(s.total / total)}
                    </span>
                    <span
                      className={cn(
                        "tabular shrink-0 text-right sm:w-28",
                        isOff ? "text-ink-3 line-through" : "font-medium text-ink",
                      )}
                    >
                      {formatMoney(s.total)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {hiddenNow.size > 0 && (
            <button
              type="button"
              onClick={() => setHidden(new Set())}
              className="mt-1 cursor-pointer self-start rounded-md px-2 py-1 text-xs text-ink-3 hover:bg-surface-2 hover:text-ink"
            >
              Tout afficher
            </button>
          )}
        </div>
        {tipSlice && pointer && (
          <FloatingTooltip at={pointer}>
            <DonutTooltip slice={tipSlice} total={total} slices={slices} />
          </FloatingTooltip>
        )}
      </div>
    </div>
  );
}

const GAP = 14;
const MARGIN = 8;

/**
 * Infobulle en position fixe, rendue dans <body> : elle ne modifie jamais la taille de la page
 * (pas de défilement ni de décalage) et se replace pour rester entièrement visible.
 */
function FloatingTooltip({ at, children }: { at: Point; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    let left = at.x + GAP;
    if (left + width > vw - MARGIN) left = at.x - GAP - width;
    let top = at.y + GAP;
    if (top + height > vh - MARGIN) top = at.y - GAP - height;
    el.style.left = `${Math.max(MARGIN, Math.min(left, vw - width - MARGIN))}px`;
    el.style.top = `${Math.max(MARGIN, Math.min(top, vh - height - MARGIN))}px`;
    el.style.visibility = "visible";
  });

  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      className="pointer-events-none fixed top-0 left-0 z-50 max-w-[calc(100vw-16px)]"
      style={{ visibility: "hidden" }}
    >
      {children}
    </div>,
    document.body,
  );
}

function DonutTooltip({ slice: s, total, slices }: { slice: Slice; total: number; slices: Slice[] }) {
  const share = s.total / total;
  const rank = slices.findIndex((x) => x.key === s.key) + 1;
  const showRank = slices.length > 2 && s.key !== "others" && rank > 0;
  const color = cssColor(s.color);
  const members = s.members ?? [];

  return (
    <div className="w-60 max-w-full rounded-xl border border-line/70 bg-surface/70 px-3 py-2.5 text-[13px] shadow-pop backdrop-blur-[3px]">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />
        <p className="min-w-0 flex-1 truncate font-medium text-ink">{s.name}</p>
        {showRank && (
          <span className="tabular shrink-0 rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink-3">
            {rank}/{slices.length}
          </span>
        )}
      </div>

      <p className="tabular mt-2 text-base font-semibold text-ink">{formatMoney(s.total)}</p>

      <div className="mt-1.5 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full" style={{ width: `${Math.max(share * 100, 2)}%`, background: color }} />
        </div>
        <span className="tabular shrink-0 text-ink-2">{formatPercent(share)}</span>
      </div>
      <p className="mt-0.5 text-xs text-ink-3">du total de {formatMoney(total)}</p>

      {s.count != null && s.count > 0 && (
        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-line pt-2 text-xs">
          <span className="whitespace-nowrap text-ink-2">
            {s.count} {s.unit ? s.unit[s.count > 1 ? 1 : 0] : "opération(s)"}
          </span>
          <span className="tabular whitespace-nowrap text-ink-3">
            moy. {formatMoney(Math.round(s.total / s.count))}
          </span>
        </div>
      )}

      {members.length > 0 && (
        <p className="mt-2 border-t border-line pt-2 text-xs leading-relaxed text-ink-3">
          Inclut : {members.slice(0, 4).join(", ")}
          {members.length > 4 && ` et ${members.length - 4} autre${members.length - 4 > 1 ? "s" : ""}`}
        </p>
      )}
    </div>
  );
}
