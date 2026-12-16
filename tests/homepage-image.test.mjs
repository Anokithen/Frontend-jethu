import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const imageUrl = "https://res.cloudinary.com/test/image/upload/v123/homepage.jpg";
const secondImageUrl = "https://res.cloudinary.com/test/image/upload/v123/second.jpg";
const videoUrl = "https://res.cloudinary.com/test/video/upload/v123/homepage/clip.mp4";
const source = ts.transpileModule(readFileSync(new URL("../lib/auth.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
function loadLibrary(name) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../lib/${name}.ts`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, { exports });
  return exports;
}
const seasonalEffects = loadLibrary("seasonal-effects");
const heroImages = loadLibrary("hero-image");

function api(fetch, expire = false) {
  const exports = {};
  const timeouts = [];
  vm.runInNewContext(source, {
    exports, fetch, URL, Headers, FormData, Error, TypeError,
    require: name => {
      if (name === "@/lib/hero-image") return heroImages;
      assert.equal(name, "@/lib/seasonal-effects");
      return seasonalEffects;
    },
    process: { env: { NEXT_PUBLIC_API_BASE_URL: "https://api.example.test/api/v1" } },
    window: { location: { origin: "https://shop.example.test" } },
    localStorage: { getItem: () => "admin-token" },
    AbortSignal: {
      any: signals => AbortSignal.any(signals),
      timeout(ms) {
        timeouts.push(ms);
        const controller = new AbortController();
        if (expire) queueMicrotask(() => controller.abort(new DOMException("Timed out", "TimeoutError")));
        return controller.signal;
      },
    },
  });
  return { ...exports, timeouts };
}

test("publishing a slideshow sends and confirms every image in order", async () => {
  const images = [imageUrl, secondImageUrl];
  const operationId = "6984838b-25c5-4c94-8eae-d7f270f304ac";
  const client = api(async (_url, options) => {
    assert.equal(options.headers.get("Authorization"), "Bearer admin-token");
    assert.deepEqual(JSON.parse(options.body), { image_urls: images, operation_id: operationId });
    return Response.json({ hero_image_url: images[0], hero_image_urls: images });
  });
  assert.deepEqual(Array.from(await client.saveStorefrontHeroImages(images, { operationId })), images);
});

test("slideshow publishing rejects incomplete or reordered server confirmations", async () => {
  for (const response of [{ hero_image_url: imageUrl }, { hero_image_urls: [imageUrl] }, { hero_image_urls: [secondImageUrl, imageUrl] }]) {
    const client = api(async () => Response.json(response));
    await assert.rejects(client.saveStorefrontHeroImages([imageUrl, secondImageUrl], { operationId: "test" }), /did not confirm/);
  }
});

test("slideshow cancellation returns the full previous list including the default", async () => {
  for (const images of [[imageUrl, secondImageUrl], []]) {
    const client = api(async (_url, options) => {
      assert.equal(options.method, "POST");
      assert.equal(JSON.parse(options.body).operation_id, "test");
      return Response.json({ cancelled: true, hero_image_urls: images });
    });
    assert.deepEqual(Array.from(await client.cancelStorefrontHeroImages("test")), images);
  }
});

test("public settings support existing single-image backends", async () => {
  const client = api(async () => Response.json({ hero_image_url: imageUrl, prices_checkout_enabled: true }));
  const settings = await client.getStorefrontSettings();
  assert.deepEqual(Array.from(settings.hero_image_urls), [imageUrl]);
  assert.deepEqual(Array.from(settings.hero_slide_urls), [imageUrl]);
  assert.equal(settings.seasonal_effect, "off");
});

test("video upload uses the admin endpoint and mixed slides round-trip in their original order", async () => {
  const slides = [videoUrl, imageUrl, secondImageUrl];
  const response = { hero_slide_urls: slides, hero_image_urls: slides.slice(1) };
  const client = api(async (url, options) => {
    if (url.endsWith("/hero-video")) {
      assert.equal(options.method, "POST");
      assert.equal(options.headers.get("Authorization"), "Bearer admin-token");
      assert.equal(options.body.get("video").name, "clip.mp4");
      return Response.json({ video_url: videoUrl }, { status: 201 });
    }
    if (options.method === "PUT") assert.deepEqual(JSON.parse(options.body).image_urls, slides);
    return Response.json({ ...response, cancelled: true });
  });
  assert.equal(await client.uploadHomepageVideo(new File(["video"], "clip.mp4", { type: "video/mp4" })), videoUrl);
  assert.deepEqual(Array.from(await client.saveStorefrontHeroImages(slides, { operationId: "test" })), slides);
  assert.deepEqual(Array.from(await client.cancelStorefrontHeroImages("test")), slides);
  assert.deepEqual(Array.from((await client.getStorefrontSettings()).hero_slide_urls), slides);
});

test("the seasonal effect API publishes the selected mode and reads the public setting", async () => {
  const client = api(async (url, options) => {
    if (!options.method) return Response.json({ seasonal_effect: "winter" });
    assert.match(url, /\/admin\/storefront-settings\/seasonal-effect$/);
    assert.equal(options.method, "PUT");
    assert.equal(options.headers.get("Authorization"), "Bearer admin-token");
    assert.deepEqual(JSON.parse(options.body), { mode: "winter" });
    return Response.json({ seasonal_effect: "winter" });
  });
  assert.equal(await client.saveSeasonalEffect("winter"), "winter");
  assert.equal((await client.getStorefrontSettings()).seasonal_effect, "winter");
});

test("automatic seasonal effects switch at the start of a season in Sri Lanka", () => {
  assert.equal(seasonalEffects.calendarSeason(new Date("2026-02-28T18:29:59Z")), "winter");
  assert.equal(seasonalEffects.calendarSeason(new Date("2026-02-28T18:30:00Z")), "spring");
  assert.equal(seasonalEffects.calendarSeason(new Date("2026-05-31T18:30:00Z")), "summer");
  assert.equal(seasonalEffects.calendarSeason(new Date("2026-08-31T18:30:00Z")), "autumn");
  assert.equal(seasonalEffects.calendarSeason(new Date("2026-11-30T18:30:00Z")), "winter");
});

test("publishing sends the uploaded URL with admin authentication", async () => {
  const client = api(async (url, options) => {
    assert.equal(url, "https://api.example.test/api/v1/admin/storefront-settings/hero-image");
    assert.equal(options.method, "PUT");
    assert.equal(options.headers.get("Authorization"), "Bearer admin-token");
    assert.equal(JSON.parse(options.body).image_url, imageUrl);
    return Response.json({ hero_image_url: imageUrl });
  });
  assert.equal(await client.saveStorefrontHeroImage(imageUrl), imageUrl);
  assert.deepEqual(client.timeouts, [20000]);
});

test("publishing reports an expired admin session", async () => {
  const client = api(async () => Response.json({ msg: "Token has expired" }, { status: 401 }));
  await assert.rejects(client.saveStorefrontHeroImage(imageUrl), /Token has expired/);
});

test("publishing requires the server to confirm the selected image", async () => {
  const client = api(async () => Response.json({ hero_image_url: "https://res.cloudinary.com/test/old.jpg" }));
  await assert.rejects(client.saveStorefrontHeroImage(imageUrl), /did not confirm/);
});

test("a stalled publish times out and can be retried", async () => {
  let stalled = true;
  const client = api(async (_url, options) => {
    if (!stalled) return Response.json({ hero_image_url: imageUrl });
    return new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
    });
  }, true);
  await assert.rejects(client.saveStorefrontHeroImage(imageUrl), /too long to respond/);
  stalled = false;
  assert.equal(await client.saveStorefrontHeroImage(imageUrl), imageUrl);
});

test("the timeout also covers a stalled response body", async () => {
  const client = api(async (_url, options) => ({
    ok: true,
    json: () => Promise.reject(options.signal.reason),
  }), true);
  await assert.rejects(client.saveStorefrontHeroImage(imageUrl), /too long to respond/);
});

test("image uploads keep multipart encoding and allow 45 seconds", async () => {
  const client = api(async (url, options) => {
    assert.equal(url, "https://api.example.test/api/v1/products/upload-image");
    assert.equal(options.headers.has("Content-Type"), false);
    assert.equal(options.body.get("image").name, "hero.png");
    return Response.json({ image_url: imageUrl }, { status: 201 });
  });
  assert.equal(await client.uploadProductImage(new File(["image"], "hero.png", { type: "image/png" })), imageUrl);
  assert.deepEqual(client.timeouts, [45000]);
});

test("Cancel aborts an active image upload", async () => {
  let signal;
  const client = api(async (_url, options) => {
    signal = options.signal;
    return new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  });
  const controller = new AbortController();
  const upload = client.uploadProductImage(new File(["image"], "hero.png", { type: "image/png" }), controller.signal);
  controller.abort();
  await assert.rejects(upload, { name: "AbortError" });
  assert.equal(signal.aborted, true);
});

test("Cancel aborts the publish request and sends its operation ID to the backend", async () => {
  const operationId = "6984838b-25c5-4c94-8eae-d7f270f304ac";
  const calls = [];
  const client = api(async (url, options) => {
    calls.push(url);
    assert.equal(JSON.parse(options.body).operation_id, operationId);
    if (url.endsWith("/cancel")) {
      assert.equal(options.method, "POST");
      return Response.json({ cancelled: true, hero_image_url: null });
    }
    return new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
    });
  });
  const controller = new AbortController();
  const publish = client.saveStorefrontHeroImage(imageUrl, { operationId, signal: controller.signal });
  controller.abort();
  await assert.rejects(publish, { name: "AbortError" });
  assert.equal(await client.cancelStorefrontHeroImage(operationId), null);
  assert.equal(calls.length, 2);
});

test("cancellable requests still time out when the caller has not aborted", async () => {
  const client = api(async (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
  }), true);
  const controller = new AbortController();
  await assert.rejects(client.saveStorefrontHeroImage(imageUrl, { signal: controller.signal }), /too long to respond/);
  assert.equal(controller.signal.aborted, false);
});

test("failed cancellation is reported instead of claiming the image was restored", async () => {
  const client = api(async () => Response.json({ error: "Cancellation unavailable" }, { status: 503 }));
  await assert.rejects(client.cancelStorefrontHeroImage("6984838b-25c5-4c94-8eae-d7f270f304ac"), /Cancellation unavailable/);
});
