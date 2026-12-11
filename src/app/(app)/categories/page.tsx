import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { listCategoriesWithStats } from "@/lib/queries";
import { CategoriesView } from "./categories-view";

export const metadata: Metadata = { title: "Catégories" };

export default async function CategoriesPage() {
  const [, rows] = await Promise.all([requireUser(), listCategoriesWithStats()]);
  return <CategoriesView rows={rows} />;
}
