import { Geist_Mono, Nunito_Sans, Noto_Sans } from "next/font/google"

import "./globals.css"
import "./responsive.css"
import { ThemeProvider } from "@/components/theme-provider"
import { cn } from "@/lib/utils";
import { StoreProvider } from "@/components/store/store-context";
import { BrandIntro } from "@/components/store/brand-intro";

export const metadata = {
  title: "Jethu Fashion | Wear Your Style. Own Your Story.",
  description: "Discover modern everyday fashion at Jethu Fashion. Thoughtful clothing and accessories for Sri Lanka.",
  openGraph: { title: "Jethu Fashion", description: "Modern essentials. Made for your everyday.", type: "website" },
};

const notoSansHeading = Noto_Sans({subsets:['latin'],variable:'--font-heading'});

const nunitoSans = Nunito_Sans({subsets:['latin'],variable:'--font-sans'})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", nunitoSans.variable, notoSansHeading.variable)}
    >
      <body>
        <ThemeProvider><StoreProvider><BrandIntro>{children}</BrandIntro></StoreProvider></ThemeProvider>
      </body>
    </html>
  )
}
