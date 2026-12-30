import type { Metadata } from "next";
import { Inter, Inter_Tight } from "next/font/google";
import "./globals.css";

const body = Inter({ subsets: ["latin"], variable: "--font-body" });
const title = Inter_Tight({ subsets: ["latin"], variable: "--font-title" });

export const metadata: Metadata = {
  title: "Biblioteca de skills",
  description: "Guarde e organize suas skills do Claude em pastas.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${body.variable} ${title.variable}`}>
      <body>{children}</body>
    </html>
  );
}
