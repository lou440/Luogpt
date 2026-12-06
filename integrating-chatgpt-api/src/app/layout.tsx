import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import { RobotLogo } from "@/components/RobotLogo";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "luoai",
  description: "luoai — an AI assistant that writes code, searches the web, generates images and remembers you.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "luoai" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const themeScript = `try{var t=localStorage.getItem('luoai-theme');var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans antialiased">
        {/* Loading screen: shown immediately, removed by the app once it has booted. */}
        <div
          id="luoai-splash"
          aria-hidden
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#000000",
            transition: "opacity 0.4s ease",
          }}
        >
          <div style={{ animation: "luoai-splash-pulse 1.8s ease-in-out infinite" }}>
            <RobotLogo size={200} />
          </div>
        </div>
        <style>{`@keyframes luoai-splash-pulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.06);opacity:.82}}@media (prefers-reduced-motion:reduce){#luoai-splash>div{animation:none}}`}</style>
        <noscript>
          <style>{`#luoai-splash{display:none}`}</style>
        </noscript>
        {children}
      </body>
    </html>
  );
}
