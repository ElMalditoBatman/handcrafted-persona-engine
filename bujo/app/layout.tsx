import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "~/journal",
  description: "Personal bullet-journal blog platform",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="site-header-inner">
            <Link href="/" className="site-title">
              <span className="tilde">~/</span>journal
            </Link>
            <nav className="site-nav">
              <Link href="/quests">Quests</Link>
              <Link href="/goals">Goals</Link>
              <Link href="/trackers">Trackers</Link>
              <Link href="/posts/new" className="btn">
                ✎ New entry
              </Link>
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
