import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { listRevenues, parseRevenueFilters, withTodayDefault } from "@/lib/queries";
import { RevenuesView } from "./revenues-view";

export const metadata: Metadata = { title: "Revenus" };

export default async function RevenuesPage({ searchParams }: PageProps<"/revenues">) {
  const sp = await searchParams;
  const filters = withTodayDefault(sp, parseRevenueFilters(sp));
  const [, { rows, total, pageCount }] = await Promise.all([requireUser(), listRevenues(filters)]);
  return (
    <RevenuesView
      rows={rows}
      total={total}
      page={Math.min(filters.page, pageCount)}
      pageCount={pageCount}
      range={{ from: filters.from ?? "", to: filters.to ?? "" }}
    />
  );
}
