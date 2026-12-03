import Link from "next/link";
import { IconArrowRight } from "@tabler/icons-react";
import type { ReactNode } from "react";
import styles from "./hero-layout.module.css";

// The storefront and crop editor share this layout so the preview includes the
// same copy, image space, and responsive breakpoints as the published homepage.
export function HeroLayout({ children, preview = false }: { children: ReactNode; preview?: boolean }) {
  return <section className={styles.container} aria-label="The Everyday Edit">
    <div className={styles.layout}>
      <div className={styles.copy} aria-hidden={preview || undefined}>
        <p className={styles.eyebrow}>THE NEW SEASON · 2027</p>
        <h1>THE<br/><em>EVERYDAY</em><br/>EDIT</h1>
        <p className={styles.description}>Modern essentials.<br/>Made for your everyday.</p>
        {preview ? <span className={styles.shop}>SHOP NEW IN <IconArrowRight size={16}/></span> : <Link href="/collections/new-in" className={styles.shop}>SHOP NEW IN <IconArrowRight size={16}/></Link>}
        <span className={styles.note}>CONSIDERED STYLE, MADE TO LIVE IN</span>
      </div>
      <div className={styles.image}>{children}</div>
    </div>
  </section>;
}
