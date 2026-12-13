import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./nightward.css";
import "./midrate.css";
import Providers from "@/components/Providers";
import Shell from "@/components/Shell";

export const metadata: Metadata = {
  title: "Midrate: the real cost of swapping dollars into euros, pounds, pesos and more on Solana",
  description: "Fair rate from Coingecko, best live route on Solana, and exactly how much you lose at your size, before you sign.",
  icons: { icon: "/mark.svg" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#100c20" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers><Shell>{children}</Shell></Providers>
      </body>
    </html>
  );
}
