import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Arkana — The Childhood Archive",
  description: "A private family collection of a life being lived.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
