import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Arkana — The Childhood Archive",
  description: "A private family collection of a life being lived.",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
  applicationName: "Arkana Childhood Archive",
};

export const viewport: Viewport = {
  themeColor: "#f7f2e8",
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
