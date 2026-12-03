import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../pwa/sw.js", import.meta.url), "utf8");
const origin = "https://shop.example.test";
const key = request => new URL(typeof request === "string" ? request : request.url, origin).href;

function worker(network = async () => new Response("network"), storageUnavailable = false) {
  const handlers = {};
  const stores = new Map();
  let claimed = false;
  let skipped = false;
  const caches = {
    async open(name) {
      if (storageUnavailable) throw new Error("Storage unavailable");
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        async match(request) { return store.get(key(request))?.clone(); },
        async put(request, response) { store.set(key(request), response.clone()); },
        async keys() { return [...store.keys()].map(url => new Request(url)); },
        async delete(request) { return store.delete(key(request)); },
        async addAll(urls) {
          for (const url of urls) {
            const response = await network(new Request(key(url)));
            if (!response.ok) throw new Error("Precache failed");
            store.set(key(url), response);
          }
        },
      };
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async match(request) {
      for (const store of stores.values()) if (store.has(key(request))) return store.get(key(request)).clone();
    },
  };
  vm.runInNewContext(source, {
    URL, Response, Set, Promise, caches, fetch: network,
    self: {
      location: { origin },
      clients: { claim: async () => { claimed = true; } },
      skipWaiting: () => { skipped = true; },
      addEventListener: (type, handler) => { handlers[type] = handler; },
    },
  });
  async function lifecycle(type, data) {
    const pending = [];
    handlers[type]({ data, waitUntil: promise => pending.push(promise) });
    await Promise.all(pending);
  }
  async function request(path, options = {}) {
    let response;
    const pending = [];
    handlers.fetch({
      request: { url: new URL(path, origin).href, method: "GET", mode: "cors", headers: new Headers(), ...options },
      respondWith: promise => { response = promise; },
      waitUntil: promise => pending.push(promise),
    });
    const result = response ? await response : undefined;
    await Promise.all(pending);
    return result;
  }
  return { caches, stores, request, lifecycle, get claimed() { return claimed; }, get skipped() { return skipped; } };
}

test("offline shell installs atomically without forcing an update", async () => {
  const app = worker();
  await app.lifecycle("install");
  assert.ok(await app.caches.match("/offline.html"));
  assert.ok(await app.caches.match("/offline.js"));
  assert.equal(app.skipped, false);
  await app.lifecycle("message", { type: "SKIP_WAITING" });
  assert.equal(app.skipped, true);
});

test("a failed offline shell download rejects installation", async () => {
  const app = worker(async () => new Response("Unavailable", { status: 503 }));
  await assert.rejects(app.lifecycle("install"), /Precache failed/);
});

test("failed navigation returns the offline document, including private URLs", async () => {
  let offline = false;
  const app = worker(async () => { if (offline) throw new TypeError("Offline"); return new Response("saved offline shell"); });
  await app.lifecycle("install");
  offline = true;
  for (const path of ["/", "/products/linen-shirt", "/account", "/admin/panel"]) {
    assert.equal(await (await app.request(path, { mode: "navigate" })).text(), "saved offline shell");
  }
});

test("HTML is always fetched fresh and never stored", async () => {
  const app = worker(async () => new Response("fresh prices"));
  assert.equal(await (await app.request("/", { mode: "navigate" })).text(), "fresh prices");
  assert.equal(await app.caches.match("/"), undefined);
});

test("APIs, RSC, mutations, authenticated, ranged and cross-origin requests bypass caching", async () => {
  const app = worker(() => { throw new Error("Must not be intercepted"); });
  for (const [path, options] of [
    ["/api/v1/auth/me", {}], ["/products/shirt?_rsc=123", { headers: new Headers({ RSC: "1" }) }],
    ["/_next/static/app.js", { method: "POST" }],
    ["/_next/static/app.js", { headers: new Headers({ Authorization: "Bearer secret" }) }],
    ["/_next/static/app.js", { headers: new Headers({ Range: "bytes=0-10" }) }],
    ["https://api.example.test/products", {}],
  ]) assert.equal(await app.request(path, options), undefined);
  assert.equal(app.stores.size, 0);
});

test("static assets are cached and reused during a network failure", async () => {
  let calls = 0;
  const app = worker(async () => { if (++calls > 1) throw new TypeError("Offline"); return new Response("chunk"); });
  assert.equal(await (await app.request("/_next/static/abc.js")).text(), "chunk");
  assert.equal(await (await app.request("/_next/static/abc.js")).text(), "chunk");
  assert.equal(calls, 1);
});

test("image cache is bounded and does not store failed responses", async () => {
  const app = worker(async request => new Response("image", { status: request.url.includes("bad") ? 404 : 200 }));
  for (let index = 0; index < 65; index++) await app.request(`/_next/image?url=${index}&w=640&q=75`);
  const imageStore = [...app.stores.entries()].find(([name]) => name.endsWith("-images"))[1];
  assert.equal(imageStore.size, 60);
  await app.request("/_next/image?url=bad&w=640&q=75");
  assert.equal(imageStore.size, 60);
  assert.equal(await app.caches.match("/_next/image?url=0&w=640&q=75"), undefined);
});

test("unavailable cache storage still allows online asset loads", async () => {
  const app = worker(async () => new Response("network still works"), true);
  assert.equal(await (await app.request("/_next/static/abc.js")).text(), "network still works");
});

test("activation removes only this app's old caches", async () => {
  const app = worker();
  await app.lifecycle("install");
  app.stores.set("jethu-pwa-old-shell", new Map());
  app.stores.set("another-app-cache", new Map());
  await app.lifecycle("activate");
  assert.equal(app.stores.has("jethu-pwa-old-shell"), false);
  assert.equal(app.stores.has("another-app-cache"), true);
  assert.equal(app.claimed, true);
});

test("manifest points to valid PNG icons with the declared dimensions", () => {
  const exports = {};
  const manifestSource = ts.transpileModule(readFileSync(new URL("../app/manifest.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(manifestSource, { exports });
  const manifest = exports.default();
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");
  for (const icon of manifest.icons) {
    const file = readFileSync(new URL(`../public${icon.src}`, import.meta.url));
    assert.equal(file.subarray(1, 4).toString(), "PNG");
    assert.equal(`${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`, icon.sizes);
  }
});
