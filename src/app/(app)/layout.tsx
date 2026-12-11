import { Sidebar } from "@/components/sidebar";
import { requireUser } from "@/lib/auth";
import { backupsEnabled } from "@/lib/backups";
import { getBalance } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // Le layout n'est pas ré-exécuté lors d'une navigation interne : chaque page vérifie aussi la session
  // (requireUser est mémorisé pour la requête, la base n'est interrogée qu'une fois).
  const [user, { balance }] = await Promise.all([requireUser(), getBalance()]);

  return (
    <div className="min-h-screen lg:flex">
      <Sidebar username={user.username} role={user.role} balance={balance} backups={backupsEnabled()} />
      <main className="min-w-0 flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
