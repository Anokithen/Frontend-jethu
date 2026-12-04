import Link from "next/link";

export default function NotFound() {
  return <main className="page-shell"><h1>Page not found</h1><p>This page is unavailable. Explore the latest arrivals or return to the home page.</p><Link className="button dark" href="/collections/new-in">SHOP NEW IN</Link><p><Link href="/">Back to home</Link></p></main>;
}
