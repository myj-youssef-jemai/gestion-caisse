"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { formatMoneyCompact } from "@/lib/format";
import type { EvolutionPoint, Granularity } from "@/lib/stats";
import { bucketLabel, PointTooltip } from "./evolution-chart";
import { LegendToggle, useSeriesToggle } from "./legend-toggle";
import { useCssVars } from "./use-css-vars";

const VARS = ["net", "net-cum", "grid", "axis", "ink-3", "line-strong", "surface"] as const;

/** Courbe du résultat (revenus − dépenses) par période et cumulé ; la légende masque ou réaffiche chaque courbe. */
export function NetLineChart({ data, granularity }: { data: EvolutionPoint[]; granularity: Granularity }) {
  const c = useCssVars(VARS);
  const { hidden, toggle } = useSeriesToggle(["net", "cumulative"]);
  const dots = data.length <= 31;

  return (
    <div>
      <LegendToggle
        items={[
          { key: "net", label: "Résultat", color: "var(--net)" },
          {
            key: "cumulative",
            label: "Résultat cumulé",
            color: "var(--net-cum)",
            dashed: true,
            hint: "Total (revenus − dépenses) depuis le début de la période : le niveau de la caisse après chaque point, en partant de zéro.",
          },
        ]}
        hidden={hidden}
        onToggle={toggle}
      />
      <div className="h-[260px] w-full">
        {c && (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 4 }}>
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
              <ReferenceLine y={0} stroke={c["line-strong"]} strokeWidth={1} />
              <Tooltip
                cursor={{ stroke: c["line-strong"], strokeWidth: 1 }}
                offset={20}
                isAnimationActive={false}
                wrapperStyle={{ pointerEvents: "none", zIndex: 30 }}
                content={(p: TooltipContentProps) => (
                  <PointTooltip {...p} granularity={granularity} rows={["net", "cumulative"]} hidden={hidden} />
                )}
              />
              {!hidden.has("net") && (
                <Line
                  type="monotone"
                  dataKey="net"
                  name="Résultat"
                  stroke={c.net}
                  strokeWidth={2}
                  dot={dots ? { r: 2.5, fill: c.net, stroke: c.surface, strokeWidth: 1 } : false}
                  activeDot={{ r: 5, stroke: c.surface, strokeWidth: 2 }}
                />
              )}
              {!hidden.has("cumulative") && (
                <Line
                  type="monotone"
                  dataKey="cumulative"
                  name="Résultat cumulé"
                  stroke={c["net-cum"]}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  activeDot={{ r: 5, stroke: c.surface, strokeWidth: 2 }}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
