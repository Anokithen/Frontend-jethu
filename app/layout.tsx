import { Nunito_Sans, Noto_Sans } from "next/font/google"
import type { Metadata, Viewport } from "next";

import "./globals.css"
import "./responsive.css"
import "./desktop.css"
import { ThemeProvider } from "@/components/theme-provider"
import { cn } from "@/lib/utils";
import { StoreProvider } from "@/components/store/store-context";
import { BrandIntro } from "@/components/store/brand-intro";
import { SeasonalEffects } from "@/components/store/seasonal-effects";
import { PwaManager } from "@/components/pwa/pwa-manager";

export const metadata: Metadata = {
  title: "Jethu Fashion | Wear Your Style. Own Your Story.",
  description: "Discover modern everyday fashion at Jethu Fashion. Thoughtful clothing and accessories for Sri Lanka.",
  openGraph: { title: "Jethu Fashion", description: "Modern essentials. Made for your everyday.", type: "website" },
  applicationName: "Jethu Fashion",
  appleWebApp: { capable: true, title: "Jethu Fashion", statusBarStyle: "default" },
  icons: { apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }] },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0b0b0b" };

const notoSansHeading = Noto_Sans({subsets:['latin'],variable:'--font-heading'});

const nunitoSans = Nunito_Sans({subsets:['latin'],variable:'--font-sans'})

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", "font-sans", nunitoSans.variable, notoSansHeading.variable)}
    >
      <body>
        <ThemeProvider><StoreProvider><BrandIntro>{children}<SeasonalEffects /><PwaManager /></BrandIntro></StoreProvider></ThemeProvider>
      </body>
    </html>
  )
}
