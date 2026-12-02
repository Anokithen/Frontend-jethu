# Jethu Fashion frontend

Next.js 16 storefront and account dashboard for Jethu Fashion.

## Local development

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Set `NEXT_PUBLIC_API_BASE_URL` in `.env.local` to the backend API base URL, such as `http://localhost:5000/api/v1`. The backend must be running for account, catalogue, wishlist, and storefront settings features. The storefront keeps demo catalogue data available when the API cannot be reached.

## Deploy to Vercel

1. Import the repository into Vercel.
2. Set **Root Directory** to `Frontend-jethu` and leave **Framework Preset** as Next.js.
3. Use `npm run build` as the build command and leave the output directory at the Next.js default.
4. Add `NEXT_PUBLIC_API_BASE_URL` to the Vercel project environment variables. Set it to the public backend API base URL, including `/api/v1` (for example, `https://your-backend.example.com/api/v1`). Add it for Production and Preview as needed. This value is included in the client bundle, so it must not contain secrets. Redeploy after changing it.
5. In the backend environment, add the Vercel site origin to `FRONTEND_ORIGINS`, for example `https://your-store.vercel.app`. For preview deployments, add the preview origins you intend to use. Keep the backend URL reachable over HTTPS.

Vercel detects the Next.js runtime automatically; do not set a static export or a custom output directory. The app uses Next.js server rendering for dynamic product and account routes. The production build is `npm run build`; `npm run typecheck` is also available for a local TypeScript check.
