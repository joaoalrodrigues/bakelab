import type { Metadata } from "next";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "FornoLab — Caderno de Fórmulas de Panificação e Confeitaria",
  description:
    "Caderno de fórmulas de panificação e confeitaria com cálculo automático de Porcentagem do Padeiro, escala de bancada, comparativo entre versões e diário de fornada.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();

  return (
    <html lang="pt-BR">
      <body className="min-h-screen font-sans antialiased selection:bg-amber-200/70 selection:text-zinc-900">
        <Navbar user={user} />
        <main className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
          {children}
        </main>
      </body>
    </html>
  );
}
