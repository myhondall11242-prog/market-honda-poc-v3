import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Marketing Intelligence — Midwest Regional Bank",
  description:
    "Marketing effectiveness analytics: campaign portfolio, channel performance, experiment lift, business outcomes and governance. Synthetic demo data.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
