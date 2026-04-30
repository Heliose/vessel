import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "VESSEL · Control" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <header className="border-b border-neutral-200 px-6 py-3 flex items-center gap-6 bg-white">
          <a href="/" className="font-semibold tracking-tight">VESSEL · Control</a>
          <nav className="flex gap-4 text-sm text-neutral-600">
            <a href="/" className="hover:text-black">Companies</a>
            <a href="/runbook" className="hover:text-black">Runbook</a>
            <a href="/audit" className="hover:text-black">Audit</a>
          </nav>
          <div className="ml-auto text-xs text-neutral-500">
            PROD: SSO + WebAuthn step-up. Dev: open access.
          </div>
        </header>
        <main className="px-6 py-6 max-w-6xl mx-auto">{children}</main>
      </body>
    </html>
  );
}
