import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Postgres Reachability Check",
  description: "Safely test a server-to-server PostgreSQL connection.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
