import type { Metadata } from "next";
import { Zilla_Slab } from "next/font/google";
import "./globals.css";

// Display font for headings (free stand-in for a condensed editorial slab serif)
const zillaSlab = Zilla_Slab({
  variable: "--font-zilla-slab",
  weight: "700",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "RonFinder",
  description: "Guess where and when these photos were taken",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${zillaSlab.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
