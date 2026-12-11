import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import { Splash } from "@/components/splash";
import { ToastProvider } from "@/components/ui/toast";
import { SESSION_COOKIE, verifySession } from "@/lib/session-token";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Caisse", template: "%s · Caisse" },
  description: "Gestion des dépenses et revenus",
};

// Applique le thème mémorisé avant l'affichage pour éviter un flash.
const themeScript = `try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Prénom affiché sur l'écran de démarrage : simple lecture du jeton de session, sans requête en base.
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  return (
    <html
      lang="fr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        <Splash name={session?.username} />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
