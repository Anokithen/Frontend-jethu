# Jethu Fashion frontend

Next.js 16 storefront and account dashboard for Jethu Fashion.

## QA fixes

See `QA_REPORT.txt` for findings, verification, and remaining launch configuration. The live API catalogue now replaces demo/cached data on successful refreshes. Product pages retain loading/error states, and catalogue reads cannot overwrite successful admin mutations. Prices, price filters, quick add, delivery, and checkout stay hidden until the saved storefront setting permits them.

Sign-in/sign-up/password-reset links preserve validated internal return destinations. Wishlist writes are serialized, failed writes can be retried, and account changes clear the previous account's wishlist. Temporary account request failures retain the session. Cart quantities match the API's 99-item limit; repeated order submission is blocked while saving. Unknown collection/information URLs return 404.

Deploy the backend and apply `0009_product_created_at` (`flask --app run.py db upgrade`) before this frontend. Newest sorting uses server-controlled creation dates; existing products without dates retain their relative order after dated products.

Use `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build -- --webpack` for verification. In environments that cannot capture test subprocess output, `node --test --test-isolation=none tests/*.test.mjs` runs the same tests with individual results visible. Image editor previews intentionally include native image elements and may produce Next.js image optimization warnings.

## Product sizes

In **Admin → Product catalogue → Add product / Edit**, **Available sizes** lets you enter any size number and click **Add size**. Choose **Number range** to enter a start and end, such as `8` and `12`, adding `8-12` as one selectable size. A completed size or range still in the input is included when you save. You can remove individual sizes with their × buttons or edit the comma-separated list to enter letters, numbers or ranges directly.

Saving also includes a valid URL still in the photo URL field. Leave the slug blank on a new product to let the API generate a unique product URL. Deploy the backend that supports automatic slugs before this frontend.

## Product photo galleries

In **Admin → Product catalogue → Add product / Edit**, the **Product photos** section accepts up to 10 JPEG, PNG or WebP files, each up to 8 MB. Select several files, preview/crop each one, and label the views (Front, Back, Left side, Right side, Detail, or a custom label). You can also add a photo URL. **Use as cover** moves a photo to the first position, which is used on catalogue cards and in the cart. Reorder or remove photos before saving the product.

Uploads happen sequentially. If a batch fails, completed photos remain in the draft and **Retry remaining photo uploads** retries only unfinished photos. Saving is blocked while cropping, uploading, or waiting for a failed upload to be retried/discarded. Cancelling the product form aborts an active upload.

The product page shows the saved photos together with labelled thumbnails, previous/next controls, keyboard arrows, mobile swiping, and **Enlarge photo**. Single-photo products remain supported. The admin product detail page uses the same gallery.

Deploy the backend with migration `0008_product_images` before deploying this frontend. The API returns `images: [{ url, label }]` and keeps `image` equal to the first photo for compatibility. Apply pending backend migrations with `flask --app run.py db upgrade`; Railway's existing startup command already performs that step.

## GOD Button visibility

The admin dashboard's **GOD Button** controls product prices, checkout, and delivery options/details together using the existing saved store setting. **OFF** hides the homepage delivery benefit, product delivery notice and accordion, delivery policy text, bag delivery charges, delivery/tracking footer links, and the content of delivery/tracking information pages opened directly. FAQ and terms pages keep their general information while omitting delivery copy. **ON** restores the delivery content.

### Cash on delivery and shop invoices

Adding an item while signed in creates a draft shop invoice. Customers can open its QR from the bag. Saving the shop invoice at checkout keeps it in the customer's account. Customers can also choose **Cash on delivery** and enter a delivery address. The store confirms delivery charges by phone.

Open **Invoices** or **QR Scanner** from the admin dashboard. Admins can scan with a camera on HTTPS, upload a QR image, or enter the invoice reference. The QR contains product SKUs, prices, discounts and the shop's public contact information. The authenticated invoice page displays the customer's name and mobile number.

Delivery content stays hidden until the store setting has loaded, including in the installed PWA. Changes use the existing storefront settings refresh on navigation, focus and reconnect. No backend migration or additional toggle is required.

## Clothing types

Women and Men have a **Clothing type** filter and a sort menu that defaults to **Featured**. Women offers Saree, Top, Salwar, Modern Dress, Frock, Skirt, Blouses, T-shirt and Jeans. Men offers Shirt and T-shirt. **All clothing types** includes products without an assigned type.

In **Admin → Product catalogue**, select a category to see its clothing types. Women requires a type. Men allows an empty type for existing and new products.

Deploy the matching backend before the frontend. Both categories use the existing `productType` field from migration `0007_product_type`.

## Progressive web app

The production site supports installation with a standalone window, branded regular/maskable icons, an Apple touch icon, and shortcuts to new arrivals, the bag, and wishlist. Supporting browsers show an **Install app** prompt; iPhone/iPad users see Share → Add to Home Screen instructions. Dismissing the prompt hides it for seven days. Installation requires HTTPS (localhost is suitable for testing), as described in [MDN’s installation guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).

Run `npm run build` followed by `npm start` to verify the PWA; service worker registration is intentionally disabled in development. `prebuild` generates `public/sw.js` from `pwa/sw.js` with a content hash of the application and offline assets. Always use the npm build command so the worker is generated. Changed source produces a new cache version automatically. An available update shows **Update now** on shopping pages and reloads only after the user selects it. Closing all app tabs also allows a waiting update to activate normally.

The offline document and its assets are saved on the first successful service worker installation. When a full page navigation fails, it shows a searchable snapshot of the catalogue stored on the device, saved product details and the saved bag count. Already cached product images are reused where available; otherwise the brand icon appears. It does not depend on React, remote fonts, or the API. If client navigation fails offline, use **Browse saved catalogue** in the connection panel. Bag and wishlist state remain in existing local storage, and catalogue/settings/wishlist reads retry when the device reconnects. Account actions, wishlist syncing and checkout require a connection. Browser storage can be cleared or evicted by the device.

The service worker caches up to 120 same-origin build assets and 60 optimized images per version. HTML, API responses, React Server Component payloads, authenticated requests, mutations, and cross-origin requests are not cached. Fresh server responses determine prices and account state. Old app-owned caches are removed after a replacement worker activates. This avoids storing account data or serving stale checkout pages; see [MDN’s caching guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching) for the underlying browser behavior.

Storefront images use responsive Next.js optimization for Unsplash and Cloudinary, with lazy loading below the hero. Only the current and next slideshow images are initially mounted. Account/admin/checkout screens load on demand. Local catalogue storage is written only when it changes, and storage failures do not interrupt shopping. The brand introduction plays on every website load and installed PWA launch, including when returning to the installed app from the background or restoring a cached page. It does not replay during ordinary in-app navigation. If an image editor is open, a return animation waits until the editor closes. Reduced-motion preferences keep the brief, static version, and the Skip intro button remains available.

Validation:

```bash
npm test
npm run typecheck
npm run build
npm start
```

If this execution environment blocks Turbopack’s subprocess ports, `npm run build -- --webpack` uses Next.js’s alternative production builder. On an HTTPS deployment or localhost, check the browser’s Application panel for the manifest and active worker. Visit the catalogue, add a piece to the bag, turn off the network, and reload a product/collection URL: the saved catalogue and bag count should remain available. Reconnect and retry the store, then verify install/launch on Android and iOS. To test updates, build changed source while the old app stays open, reopen the site in another tab, and select **Update now** when offered. Real-device installation and performance measurements still need browser/device verification.

## Homepage slideshow

Published homepage photos fill the entire image area edge to edge using a top-centered cover crop. Portrait photos are cropped to fit the banner while keeping the top of the image visible. Standard Cloudinary uploads have uniform border padding trimmed at delivery time; the stored photo and published URL stay intact. If trimming is unavailable, the slideshow retries the original image. The built-in default banner keeps its original cover layout.

In **Admin dashboard → Everyday Edit homepage slideshow**, select **Add images** to choose multiple JPEG, PNG, or WebP files (up to 10 images, 8 MB each). The preview editor lets you scroll through the image strip or use **Previous / Next**. Each image keeps its own crop settings. Choose original proportions, portrait, landscape, square or mobile portrait; zoom and drag, use the position sliders, or focus the crop and use arrow keys (Shift for larger steps). Desktop/mobile previews show approximate responsive framing. Select **Use images** to upload the prepared crops.

The uploaded gallery scrolls horizontally with touch, the scrollbar, or **Previous images / Next images**. **View / crop** opens the full gallery and lets you re-crop existing photos. Remove images or move them earlier, then select **Publish homepage slideshow** to make the draft live. Failed uploads keep successful work and retry only the remaining crops. Cancel discards drafts or restores the previous slideshow after a publish attempt. While a replacement crop needs retrying, gallery ordering is locked so the retry updates the correct image.

**Admin → Product catalogue → Add product / Edit** uses the same crop editor. Upload a local photo, or choose **View / crop current image** for the existing image URL. Save the product after the image upload completes. Failed product uploads can be retried or discarded; saving is blocked until the pending crop is resolved. The product currently supports one image per product.

Crops are exported as optimized files (up to 2048 pixels on the longest edge, with no upscaling) and stored through the existing Cloudinary upload endpoint. The selected area persists for all visitors without a backend migration. Browsers that cannot export WebP use PNG. Images over 40 megapixels are rejected to limit memory use. Remote image hosts must permit cross-origin image editing; if a host blocks it, upload the original photo from the device. Crop editing does not replace the published image until the slideshow is published or the product saved. Source originals are not deleted, but a saved crop cannot restore pixels outside that crop; upload the original again to restore them.

The **GOD Button** card includes **Back to home** and **My account** links for admin navigation.

The homepage loops through the published images every 3 seconds, with arrow-only previous/next buttons centered on the left and right sides of the image. Manual navigation or keyboard focus stops autoplay; hovering pauses it temporarily. Playback waits for the opening animation and image loading, pauses when the carousel or browser tab is hidden, and respects reduced-motion preferences. The crop preview uses the same arrow overlays. Deploy the matching backend update first; existing single-image settings remain supported and no database migration is required.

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
