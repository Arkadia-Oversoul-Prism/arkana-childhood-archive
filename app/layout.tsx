import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Arkana — The Childhood Archive",
  description: "A private family heritage collection of a childhood being lived.",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
  applicationName: "Arkana Childhood Archive",
};

export const viewport: Viewport = {
  themeColor: "#f5f0e6",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
