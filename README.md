# Jethu Fashion frontend

Next.js 16 storefront and account dashboard for Jethu Fashion.

## Progressive web app

The production site supports installation with a standalone window, branded regular/maskable icons, an Apple touch icon, and shortcuts to new arrivals, the bag, and wishlist. Supporting browsers show an **Install app** prompt; iPhone/iPad users see Share → Add to Home Screen instructions. Dismissing the prompt hides it for seven days. Installation requires HTTPS (localhost is suitable for testing), as described in [MDN’s installation guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).

Run `npm run build` followed by `npm start` to verify the PWA; service worker registration is intentionally disabled in development. `prebuild` generates `public/sw.js` from `pwa/sw.js` with a content hash of the application and offline assets. Always use the npm build command so the worker is generated. Changed source produces a new cache version automatically. An available update shows **Update now** on shopping pages and reloads only after the user selects it. Closing all app tabs also allows a waiting update to activate normally.

The offline document and its assets are saved on the first successful service worker installation. When a full page navigation fails, it shows a searchable snapshot of the catalogue stored on the device, saved product details and the saved bag count. Already cached product images are reused where available; otherwise the brand icon appears. It does not depend on React, remote fonts, or the API. If client navigation fails offline, use **Browse saved catalogue** in the connection panel. Bag and wishlist state remain in existing local storage, and catalogue/settings/wishlist reads retry when the device reconnects. Account actions, wishlist syncing and checkout require a connection. Browser storage can be cleared or evicted by the device.

The service worker caches up to 120 same-origin build assets and 60 optimized images per version. HTML, API responses, React Server Component payloads, authenticated requests, mutations, and cross-origin requests are not cached. Fresh server responses determine prices and account state. Old app-owned caches are removed after a replacement worker activates. This avoids storing account data or serving stale checkout pages; see [MDN’s caching guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching) for the underlying browser behavior.

Storefront images use responsive Next.js optimization for Unsplash and Cloudinary, with lazy loading below the hero. Only the current and next slideshow images are initially mounted. Account/admin/checkout screens load on demand. Local catalogue storage is written only when it changes, and storage failures do not interrupt shopping. The brand introduction runs once per tab session and is skipped in standalone/reduced-motion mode.

Validation:

```bash
npm test
npm run typecheck
npm run build
npm start
```

If this execution environment blocks Turbopack’s subprocess ports, `npm run build -- --webpack` uses Next.js’s alternative production builder. On an HTTPS deployment or localhost, check the browser’s Application panel for the manifest and active worker. Visit the catalogue, add a piece to the bag, turn off the network, and reload a product/collection URL: the saved catalogue and bag count should remain available. Reconnect and retry the store, then verify install/launch on Android and iOS. To test updates, build changed source while the old app stays open, reopen the site in another tab, and select **Update now** when offered. Real-device installation and performance measurements still need browser/device verification.

## Homepage slideshow

In **Admin dashboard → Everyday Edit homepage slideshow**, select **Add images** to upload multiple JPEG, PNG, or WebP files (up to 10 images, 8 MB each). Preview, remove, or move images earlier, then select **Publish homepage slideshow**. Failed uploads can be retried without uploading successful files again. Cancel discards drafts or restores the previous slideshow after a publish attempt.

The homepage loops through the published images every 3 seconds, with rounded white progress bars over the image. Visitors can select an image or pause playback. Playback waits for the opening animation and image loading, and pauses when the carousel or browser tab is hidden. Deploy the matching backend update first; existing single-image settings remain supported and no database migration is required.

## Local development

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Copy `.env.example` to `.env.local`. Set `NEXT_PUBLIC_API_BASE_URL` to the API version root, such as `http://localhost:5000/api/v1`. The frontend rejects malformed URLs and requires HTTPS outside development. The backend must be running for account, catalogue, wishlist, and storefront settings features. The storefront keeps demo catalogue data available when the API cannot be reached.

## Deploy to Vercel

1. Import the repository into Vercel.
2. Set **Root Directory** to `Frontend-jethu` and leave **Framework Preset** as Next.js.
3. Use `npm run build` as the build command and leave the output directory at the Next.js default.
4. In Railway, generate a public domain for the backend service. Confirm `https://<railway-domain>/health` returns `{"status":"ok"}`. Set `NEXT_PUBLIC_API_BASE_URL` in Vercel to `https://<railway-domain>/api/v1` (include `/api/v1`, with no trailing slash, credentials, or query string). Add it to Production and Preview environments as needed. This public URL is embedded in the browser bundle, so it must not contain secrets. Redeploy after changing it.
5. In Railway's backend service variables, set `FRONTEND_ORIGINS` to the exact Vercel site origin, such as `https://your-store.vercel.app` (no path or trailing slash). For preview deployments, include each preview origin you intend to use, comma-separated. Also set the database variables and a stable `JWT_SECRET_KEY` as described in `Backend-jethu/README.md`. Keep the backend URL reachable over HTTPS.
6. After deployment, open the Vercel site and check the browser's Network panel. Public catalogue and settings requests should reach `https://<railway-domain>/api/v1/...`; account requests additionally require a working database and valid Railway configuration. `/health/ready` reports whether the backend database and migrations are ready.

Vercel detects the Next.js runtime automatically; do not set a static export or a custom output directory. The app uses Next.js server rendering for dynamic product and account routes. The production build is `npm run build`; `npm run typecheck` is also available for a local TypeScript check.
