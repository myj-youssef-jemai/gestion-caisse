import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { listCategories, listTransactions, parseTxFilters, withTodayDefault } from "@/lib/queries";
import { TransactionsView } from "./transactions-view";

export const metadata: Metadata = { title: "Transactions" };

export default async function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  const sp = await searchParams;
  const filters = withTodayDefault(sp, parseTxFilters(sp));
  const [, { rows, total, pageCount }, cats] = await Promise.all([
    requireUser(),
    listTransactions(filters),
    listCategories(),
  ]);

  return (
    <TransactionsView
      rows={rows}
      total={total}
      page={Math.min(filters.page, pageCount)}
      pageCount={pageCount}
      range={{ from: filters.from ?? "", to: filters.to ?? "" }}
      categories={cats.map((c) => ({ id: c.id, name: c.name, color: c.color, isActive: c.isActive }))}
    />
  );
}
