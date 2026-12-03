# Jethu Fashion frontend

Next.js 16 storefront and account dashboard for Jethu Fashion.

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
