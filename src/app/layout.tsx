import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

export const metadata: Metadata = {
  title: "Meridian IQ — Marketing & Acquisition Intelligence",
  description:
    "Enterprise marketing analytics on the Databricks Unity Catalog Gold layer: campaign performance, acquisition funnel, paid media, omnichannel, contribution, finance reconciliation, targets, experiments and brand lift.",
  keywords: ["marketing analytics", "gold layer", "databricks", "campaign performance", "acquisition", "BI", "Meridian IQ"],
  icons: {
    icon: "/logo.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=Libre+Baskerville:ital,wght@0,700;1,400&display=swap"
        />
      </head>
      <body className="antialiased bg-[#F3F3F3] text-[#12151B] font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
