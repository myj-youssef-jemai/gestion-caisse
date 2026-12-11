"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { EvolutionPoint, Granularity } from "@/lib/stats";
import { formatDayShort, formatMoney, formatMoneyCompact, formatMonthLong, formatMonthShort } from "@/lib/format";
import { LegendToggle, useSeriesToggle } from "./legend-toggle";
import { useCssVars } from "./use-css-vars";

const VARS = ["income", "expense", "grid", "axis", "ink-3", "surface-2"] as const;

export const bucketLabel = (b: string, g: Granularity) => (g === "day" ? formatDayShort(b) : formatMonthShort(b));
export const bucketTitle = (b: string, g: Granularity) => (g === "day" ? formatDayShort(b) : formatMonthLong(b));

/** Barres groupées Revenus vs Dépenses ; la légende masque ou réaffiche chaque série. */
export function EvolutionChart({
  data,
  granularity,
  expenseLabel = "Dépenses",
}: {
  data: EvolutionPoint[];
  granularity: Granularity;
  expenseLabel?: string;
}) {
  const c = useCssVars(VARS);
  const { hidden, toggle } = useSeriesToggle(["revenue", "expense"]);

  return (
    <div>
      <LegendToggle
        items={[
          { key: "revenue", label: "Revenus", color: "var(--income)" },
          { key: "expense", label: expenseLabel, color: "var(--expense)" },
        ]}
        hidden={hidden}
        onToggle={toggle}
      />
      <div className="h-[280px] w-full">
        {c && (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 8, right: 4, bottom: 0, left: 4 }}
              barGap={2}
              barCategoryGap={granularity === "day" ? "18%" : "28%"}
            >
              <CartesianGrid vertical={false} stroke={c.grid} strokeWidth={1} />
              <XAxis
                dataKey="bucket"
                tickFormatter={(b: string) => bucketLabel(b, granularity)}
                tick={{ fill: c["ink-3"], fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: c.axis }}
                minTickGap={18}
              />
              <YAxis
                tickFormatter={(v: number) => formatMoneyCompact(v)}
                tick={{ fill: c["ink-3"], fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={72}
              />
              <Tooltip
                cursor={{ fill: c["surface-2"], fillOpacity: 0.6 }}
                offset={20}
                isAnimationActive={false}
                wrapperStyle={{ pointerEvents: "none", zIndex: 30 }}
                content={(p: TooltipContentProps) => (
                  <PointTooltip {...p} granularity={granularity} rows={["revenue", "expense", "net"]} hidden={hidden} />
                )}
              />
              {!hidden.has("revenue") && (
                <Bar dataKey="revenue" name="Revenus" fill={c.income} radius={[4, 4, 0, 0]} maxBarSize={28} />
              )}
              {!hidden.has("expense") && (
                <Bar dataKey="expense" name="Dépenses" fill={c.expense} radius={[4, 4, 0, 0]} maxBarSize={28} />
              )}
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

type TipSeries = "revenue" | "expense" | "net" | "cumulative";

const TIP_ROWS: Record<TipSeries, { color: string; label: string }> = {
  revenue: { color: "var(--income)", label: "Revenus" },
  expense: { color: "var(--expense)", label: "Dépenses" },
  net: { color: "var(--net)", label: "Résultat" },
  cumulative: { color: "var(--net-cum)", label: "Résultat cumulé" },
};

/**
 * Infobulle d'un point. `rows` : séries du graphique (seules celles-ci sont listées, pour rester compacte) ;
 * `hidden` : séries masquées par l'utilisateur.
 */
export function PointTooltip({
  active,
  payload,
  label,
  granularity,
  rows,
  hidden,
}: TooltipContentProps & { granularity: Granularity; rows: TipSeries[]; hidden?: ReadonlySet<string> }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as EvolutionPoint;
  return (
    <div className="pointer-events-none min-w-40 rounded-xl border border-line/70 bg-surface/70 px-3 py-2 text-[13px] shadow-pop backdrop-blur-[3px]">
      <p className="mb-1 font-medium text-ink">{bucketTitle(String(label), granularity)}</p>
      {rows
        .filter((k) => !hidden?.has(k))
        .map((k) => (
          <TipRow
            key={k}
            {...TIP_ROWS[k]}
            value={formatMoney(p[k])}
            negative={(k === "net" || k === "cumulative") && p[k] < 0}
          />
        ))}
    </div>
  );
}

function TipRow({
  color,
  label,
  value,
  negative,
}: {
  color: string;
  label: string;
  value: string;
  negative?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-0.5">
      <span className="flex items-center gap-1.5 text-ink-2">
        <span className="h-2 w-2 rounded-sm" style={{ background: color }} />
        {label}
      </span>
      <span className={`tabular ${negative ? "text-negative" : "text-ink"}`}>{value}</span>
    </div>
  );
}
