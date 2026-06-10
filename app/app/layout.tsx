import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: "Flare Dice — HIGH/LOW Game on Flare Network",
  description:
    "Play a provably fair HIGH/LOW dice game on the Flare Network. Uses Flare's native RandomNumberV2 for on-chain randomness. Win 1.9x your bet.",
  keywords: ["flare", "dice", "blockchain", "game", "defi", "coston2"],
  openGraph: {
    title: "Flare Dice",
    description: "Provably fair dice game on Flare Network",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased">
        <Providers>{children}</Providers>
        <Toaster position="bottom-center" theme="dark" />
      </body>
    </html>
  );
}
