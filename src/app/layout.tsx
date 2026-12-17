import type { Metadata } from "next";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";
import { Navbar } from "@/components/Navbar";

const DEFAULT_TITLE = `${APP_NAME} — ${APP_TAGLINE}`;
const DEFAULT_DESCRIPTION =
  "Caderno de fórmulas de panificação e confeitaria com cálculo automático de Porcentagem do Padeiro, escala de bancada, comparativo entre versões e diário de fornada.";

export const metadata: Metadata = {
  applicationName: APP_NAME,
  title: {
    default: DEFAULT_TITLE,
    template: `%s · ${APP_NAME}`,
  },
  description: DEFAULT_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: APP_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
  twitter: {
    card: "summary",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();

  return (
    <html lang="pt-BR">
      <body className="min-h-screen font-sans antialiased selection:bg-amber-200/70 selection:text-zinc-900 print:bg-white">
        <Navbar user={user} />
        <main className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8 print:max-w-none print:p-0">
          {children}
        </main>
      </body>
    </html>
  );
}
