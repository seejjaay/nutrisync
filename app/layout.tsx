import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";

const nunito = Nunito({ subsets: ["latin", "latin-ext"], variable: "--font-nunito" });

export const metadata: Metadata = {
  title: { default: "NutriSync: your meals and medicines, on time", template: "%s | NutriSync" },
  description: "NutriSync keeps a doctor's food and medicine routine easy to follow at home.",
  // Invite links carry a secret, so it never travels on to another site.
  referrer: "no-referrer",
};
export const viewport: Viewport = { themeColor: "#fff5f7" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={nunito.variable}>
      <body className="min-h-dvh">
        <a href="#main" className="btn btn-primary skip">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
