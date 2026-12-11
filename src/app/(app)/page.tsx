import { ArrowDownRight, ArrowUpRight, Info, Minus } from "lucide-react";
import type { Metadata } from "next";
import { CategoryFilter } from "@/components/category-filter";
import { Donut } from "@/components/charts/donut";
import { EvolutionChart } from "@/components/charts/evolution-chart";
import { NetLineChart } from "@/components/charts/net-line-chart";
import { PeriodSelector } from "@/components/period-selector";
import { Card, CardHeader, PageHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { formatDate, formatMoney, formatPercent } from "@/lib/format";
import { resolvePeriod } from "@/lib/periods";
import { getBalance, getEvolution, getExpenseByCategory, getPeriodTotals, listCategories } from "@/lib/queries";
import { evolutionSeries, margin as marginOf, periodBuckets, variation } from "@/lib/stats";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Statistiques" };

export default async function StatsPage({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const period = resolvePeriod({
    period: one("period"),
    from: one("from"),
    to: one("to"),
  });
  const categoryId = Number(one("category")) > 0 ? Number(one("category")) : undefined;

  const [, cats, balance, cur, prev, evo, byCat] = await Promise.all([
    requireUser(),
    listCategories(),
    getBalance(),
    getPeriodTotals(period.from, period.to, categoryId),
    getPeriodTotals(period.prevFrom, period.prevTo, categoryId),
    getEvolution(period.from, period.to, period.granularity, categoryId),
    getExpenseByCategory(period.from, period.to),
  ]);
  const category = cats.find((c) => c.id === categoryId);

  const net = cur.revenue - cur.expense;
  const prevNet = prev.revenue - prev.expense;
  const margin = marginOf(cur.revenue, cur.expense);
  const series = evolutionSeries(periodBuckets(period.from, period.to, period.granularity), evo);

  const expenseLabel = category ? `Dépenses · ${category.name}` : "Dépenses";

  return (
    <>
      <PageHeader
        title="Statistiques"
        description={`${period.label} · du ${formatDate(period.from)} au ${formatDate(period.to)}`}
      />

      <div className="mb-5">
        <PeriodSelector key={`${period.from}|${period.to}`} current={period.key} from={period.from} to={period.to}>
          <CategoryFilter
            options={cats.map((c) => ({
              value: String(c.id),
              label: c.name,
              color: c.color,
              hint: c.isActive ? undefined : "inactive",
            }))}
          />
        </PeriodSelector>
      </div>

      {category && (
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-2">
          <Info size={16} className="mt-0.5 shrink-0 text-ink-3" />
          <span>
            Les dépenses sont limitées à la catégorie{" "}
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: category.color }} />
              {category.name}
            </span>
            . Les revenus n&apos;ayant pas de catégorie, ils restent affichés en totalité.
          </span>
        </p>
      )}

      {/* KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Revenus"
          dot="var(--income)"
          value={cur.revenue}
          sub={`${cur.revenueCount} revenu${cur.revenueCount > 1 ? "s" : ""}`}
          delta={<Delta current={cur.revenue} previous={prev.revenue} goodWhenUp label={period.prevLabel} />}
        />
        <Kpi
          label={expenseLabel}
          dot="var(--expense)"
          value={cur.expense}
          sub={`${cur.expenseCount} transaction${cur.expenseCount > 1 ? "s" : ""}`}
          delta={<Delta current={cur.expense} previous={prev.expense} goodWhenUp={false} label={period.prevLabel} />}
        />
        <Kpi
          label="Résultat (revenus − dépenses)"
          dot="var(--net)"
          value={net}
          signed
          sub={margin != null ? `Marge : ${formatPercent(margin)}` : "Aucun revenu sur la période"}
          delta={<Delta current={net} previous={prevNet} goodWhenUp label={period.prevLabel} />}
        />
        <Kpi label="Solde global" value={balance.balance} signed sub="Depuis le début, toutes catégories" muted />
      </div>

      {/* Courbe du résultat */}
      <Card className="mt-4">
        <CardHeader
          title="Évolution du résultat"
          description={`Revenus − ${category ? `dépenses « ${category.name} »` : "dépenses"}, ${period.granularity === "day" ? "jour par jour" : "mois par mois"}`}
        />
        <div className="px-3 pt-3 pb-4">
          <NetLineChart data={series} granularity={period.granularity} />
        </div>
      </Card>

      {/* Barres */}
      <Card className="mt-4">
        <CardHeader
          title="Revenus vs dépenses"
          description={period.granularity === "day" ? "Jour par jour" : "Mois par mois"}
        />
        <div className="px-3 pt-3 pb-4">
          <EvolutionChart
            data={series}
            granularity={period.granularity}
            expenseLabel={category ? category.name : "Dépenses"}
          />
        </div>
      </Card>

      {/* Camemberts */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Dépenses par catégorie"
            description={category ? `« ${category.name} » mise en évidence` : "Part de chaque catégorie sur la période"}
          />
          <div className="px-5 pt-4 pb-5">
            <Donut
              data={byCat.map((c) => ({
                key: String(c.id),
                name: c.name,
                color: c.color,
                total: c.total,
                count: c.count,
                unit: ["transaction", "transactions"],
              }))}
              highlight={category ? String(category.id) : undefined}
              emptyLabel="Aucune dépense sur la période"
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Répartition revenus / dépenses" description="Poids de chaque flux sur la période" />
          <div className="px-5 pt-4 pb-5">
            <Donut
              data={[
                {
                  key: "revenue",
                  name: "Revenus",
                  color: "income",
                  total: cur.revenue,
                  count: cur.revenueCount,
                  unit: ["revenu", "revenus"],
                },
                {
                  key: "expense",
                  name: expenseLabel,
                  color: "expense",
                  total: cur.expense,
                  count: cur.expenseCount,
                  unit: ["transaction", "transactions"],
                },
              ]}
              emptyLabel="Aucun mouvement sur la période"
            />
          </div>
        </Card>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */

function Kpi({
  label,
  value,
  dot,
  delta,
  sub,
  signed,
  muted,
}: {
  label: string;
  value: number;
  dot?: string;
  delta?: React.ReactNode;
  sub?: string;
  signed?: boolean;
  muted?: boolean;
}) {
  return (
    <Card className={cn("flex flex-col px-5 py-4", muted && "bg-surface-2/50")}>
      <p className="flex items-center gap-2 text-[13px] font-medium text-ink-3">
        {dot && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dot }} />}
        <span className="truncate">{label}</span>
      </p>
      <p
        className={cn(
          "tabular mt-2 text-[22px] font-semibold tracking-tight",
          value < 0 ? "text-negative" : "text-ink",
        )}
      >
        {signed && value > 0 ? "+" : ""}
        {formatMoney(value)}
      </p>
      <div className="mt-auto flex flex-col gap-0.5 pt-2 text-xs text-ink-3">
        {delta}
        {sub && <span>{sub}</span>}
      </div>
    </Card>
  );
}

function Delta({
  current,
  previous,
  goodWhenUp,
  label,
}: {
  current: number;
  previous: number;
  goodWhenUp: boolean;
  label: string;
}) {
  const v = variation(current, previous);
  if (!v) return <span>{current === 0 ? `Stable vs ${label}` : `Pas de comparaison (${label} : 0)`}</span>;
  const { ratio } = v;
  const up = v.trend === "up";
  const down = v.trend === "down";
  const good = (up && goodWhenUp) || (down && !goodWhenUp);
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  return (
    <span className="flex items-center gap-1">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 font-medium",
          up || down ? (good ? "text-positive" : "text-negative") : "text-ink-2",
        )}
      >
        <Icon size={14} />
        {up ? "+" : ""}
        {formatPercent(ratio)}
      </span>
      <span>vs {label}</span>
    </span>
  );
}
