import type { Metadata } from "next";
import { Activity, GitBranch, History, Bookmark } from "lucide-react";
import Link from "next/link";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Build Triage", template: "%s | Build Triage" },
  description: "Investigate failed CI/CD builds and keep track of the findings.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a href="#content" className="skip-link">Skip to content</a>
        <header className="topbar">
          <div className="shell topbar-inner">
            <Link href="/" className="brand"><span className="brand-icon"><Activity size={20} /></span>Build Triage</Link>
            <nav aria-label="Primary" className="primary-nav">
              <Link href="/" className="nav-link"><GitBranch size={16} /> Builds</Link>
              <Link href="/analysis-history" className="nav-link"><History size={16} /> Analysis history</Link>
              <Link href="/workspace" className="nav-link"><Bookmark size={16} /> My workspace</Link>
            </nav>
          </div>
        </header>
        <Providers><main id="content" className="shell content">{children}</main></Providers>
      </body>
    </html>
  );
}
