import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = ts.transpileModule(readFileSync(new URL("../components/store/store-context.tsx", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
}).outputText;
const product = { id: "p-admin-added", slug: "new-saree", name: "New Saree", category: "Women", price: 4000, image: "https://example.test/photo.webp", color: "#ffffff", colorName: "White", sizes: ["S", "M"], description: "Saree", material: "Silk", fit: "Regular" };
const data = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL("../lib/store-data.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: data, URL, localStorage: { getItem: () => null } });
const invoices = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL("../lib/invoices.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
  exports: invoices, require: () => data,
});

// Exercise provider state, async requests and browser events using the existing Node test runner.
function mount(path = "/", options = {}) {
  const hooks = [];
  const requests = [];
  let cursor = 0;
  let effects;
  let snapshot;
  let pathname = path;
  const browser = new EventTarget();
  const document = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const navigator = { onLine: true };
  let token = options.token || "";
  const wishlistRequests = [];
  const wishlistSaves = [];
  const invoiceWrites = [];
  const react = {
    createContext: () => ({ Provider: "provider" }),
    useState(initial) {
      const state = hooks[cursor++] ??= { value: initial };
      return [state.value, next => { state.value = typeof next === "function" ? next(state.value) : next; }];
    },
    useRef(initial) { return hooks[cursor++] ??= { current: initial }; },
    useMemo(callback, deps) {
      const slot = cursor++;
      const previous = hooks[slot];
      if (!previous || deps.some((value, index) => value !== previous.deps[index])) hooks[slot] = { deps, value: callback() };
      return hooks[slot].value;
    },
    useCallback(callback, deps) { return react.useMemo(() => callback, deps); },
    useEffect(effect, deps) {
      const slot = cursor++;
      const previous = hooks[slot];
      if (!previous || deps.some((value, index) => value !== previous.deps[index])) {
        const state = hooks[slot] = { deps };
        effects.push(() => { previous?.cleanup?.(); state.cleanup = effect(); });
      }
    },
  };
  const exports = {};
  const mocks = {
    react,
    "next/navigation": { usePathname: () => pathname },
    "@/lib/catalog": { products: options.demo || [] },
    "@/lib/invoices": invoices,
    "@/lib/store-data": { ...data, readStoredArray: (key, valid, fallback = []) => {
      const value = options.storage?.[key];
      return Array.isArray(value) ? value.filter(valid) : fallback;
    } },
    "@/lib/auth": {
      getAccessToken: () => token,
      getWishlist: () => new Promise((resolve, reject) => wishlistRequests.push({ resolve, reject })),
      saveWishlist: items => new Promise((resolve, reject) => wishlistSaves.push({ items, resolve, reject })),
      listProducts: () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
      getStorefrontSettings: async () => ({ hero_image_urls: [], prices_checkout_enabled: true }),
      syncCartInvoice: async lines => { invoiceWrites.push(lines); return lines.length ? { id: "draft" } : null; },
    },
  };
  vm.runInNewContext(source, {
    exports, require: name => mocks[name] ?? require(name), window: browser, document, navigator,
    localStorage: { getItem: () => null, setItem() {} }, setTimeout, clearTimeout,
  });
  function render() {
    cursor = 0;
    effects = [];
    snapshot = exports.StoreProvider({ children: null }).props.value;
    effects.forEach(effect => effect());
    return snapshot;
  }
  render();
  return {
    requests, wishlistRequests, wishlistSaves, invoiceWrites, browser, document, navigator, render,
    session(value) { token = value; browser.dispatchEvent(new Event("jf-session-change")); },
    navigate(path) { pathname = path; render(); },
    async settle() { await new Promise(resolve => setImmediate(resolve)); return render(); },
    dispose() { hooks.forEach(hook => hook?.cleanup?.()); },
  };
}

test("saved bag items use the latest catalogue price and discount", async () => {
  const app = mount("/collections/bag", { storage: { "jf-cart": [{ product, quantity: 2, size: "M" }] } });
  try {
    assert.equal((await app.settle()).cart[0].product.price, 4000);
    app.requests[0].resolve([{ ...product, price: 5000, discountPercent: 20 }]);
    let snapshot = await app.settle();
    assert.equal(snapshot.cart[0].product.discountPercent, 20);
    assert.equal(snapshot.cart[0].product.price, 5000);
    assert.equal(snapshot.cart[0].quantity, 2);
    app.browser.dispatchEvent(new Event("focus"));
    app.requests[1].resolve([{ ...product, price: 5000, discountPercent: 0 }]);
    snapshot = await app.settle();
    assert.equal(snapshot.cart[0].product.discountPercent, 0);
    assert.equal(snapshot.cart[0].size, "M");
  } finally { app.dispose(); }
});

test("adding to a signed-in cart updates its draft invoice and removing the last item clears it", async () => {
  const app = mount("/products/new-saree", { token: "customer" });
  try {
    app.requests[0].resolve([product]);
    (await app.settle()).add(product, "M");
    app.render();
    await new Promise(resolve => setTimeout(resolve, 300));
    const current = await app.settle();
    assert.equal(app.invoiceWrites[0][0].expectedPrice, 4000);
    assert.equal(current.cartInvoice.id, "draft");
    current.remove(product.id, "M");
    assert.equal(app.render().cartInvoice, null);
    await new Promise(resolve => setTimeout(resolve, 300));
    assert.equal(app.invoiceWrites[1].length, 0);
  } finally { app.dispose(); }
});

test("a fresh visitor receives admin products after the initial request finishes", async () => {
  const app = mount("/products/new-saree");
  try {
    assert.equal(app.render().catalogLoading, true);
    assert.equal(app.render().catalog.length, 0);
    app.requests[0].resolve([product]);
    const loaded = await app.settle();
    assert.equal(loaded.catalogLoading, false);
    assert.equal(loaded.catalog[0].slug, "new-saree");
  } finally { app.dispose(); }
});

test("navigation and returning to the tab refresh products without accepting stale requests", async () => {
  const app = mount();
  try {
    app.requests[0].resolve([]);
    await app.settle();
    app.navigate("/products/new-saree");
    assert.equal(app.requests.length, 2);
    assert.equal(app.render().catalogLoading, true);
    app.browser.dispatchEvent(new Event("focus"));
    app.requests[2].resolve([product]);
    await app.settle();
    app.requests[1].resolve([]);
    assert.equal((await app.settle()).catalog[0].id, product.id);
    app.document.dispatchEvent(new Event("visibilitychange"));
    assert.equal(app.requests.length, 4);
    app.requests[3].resolve([product]);
    await app.settle();
  } finally { app.dispose(); }
});

test("failed requests can be retried and offline visitors recover when reconnected", async () => {
  const app = mount("/products/new-saree");
  try {
    app.requests[0].reject(new Error("Network error"));
    const failed = await app.settle();
    assert.equal(failed.catalogLoading, false);
    assert.ok(failed.catalogError);
    failed.refreshCatalog();
    app.render();
    app.requests[1].resolve([product]);
    assert.equal((await app.settle()).catalog[0].id, product.id);
    app.navigator.onLine = false;
    app.browser.dispatchEvent(new Event("focus"));
    assert.match(app.render().catalogError, /offline/);
    app.navigator.onLine = true;
    app.browser.dispatchEvent(new Event("online"));
    app.requests[2].resolve([product]);
    assert.equal((await app.settle()).catalogError, "");
  } finally { app.dispose(); }
});

test("the live catalogue replaces demo products and stale cached products", async () => {
  const demo = { ...product, id: "p1", name: "Demo Saree" };
  const app = mount("/", { demo: [demo], storage: { "jf-products": [demo] } });
  try {
    app.requests[0].resolve([product]);
    const state = await app.settle();
    assert.deepEqual(Array.from(state.catalog, item => item.name), ["New Saree"]);
    app.browser.dispatchEvent(new Event("focus"));
    app.requests[1].resolve([]);
    assert.equal((await app.settle()).catalog.length, 0);
  } finally { app.dispose(); }
});

test("a pending catalogue request cannot undo a successful admin save", async () => {
  const app = mount();
  try {
    app.render().addProduct(product);
    app.requests[0].resolve([]);
    assert.equal((await app.settle()).catalog[0].id, product.id);
  } finally { app.dispose(); }
});

test("prices and checkout stay hidden until the saved setting loads", () => {
  const app = mount();
  try {
    assert.equal(app.render().pricesCheckoutEnabled, false);
    assert.equal(app.render().deliveryDetailsEnabled, false);
  } finally { app.dispose(); }
});

test("wishlist reads cannot undo a toggle and logout clears the previous account", async () => {
  const app = mount("/", { token: "customer-a" });
  try {
    app.requests[0].resolve([product]);
    const state = await app.settle();
    state.toggleWish(product.id);
    app.wishlistRequests.forEach(request => request.resolve([]));
    assert.deepEqual(Array.from((await app.settle()).wishlist), [product.id]);
    assert.equal(app.wishlistSaves.length, 1);
    app.session("");
    assert.deepEqual(Array.from(app.render().wishlist), []);
    app.wishlistSaves[0].resolve();
    await app.settle();
    app.session("customer-b");
    app.wishlistRequests.at(-1).resolve([{ ...product, id: "another-product" }]);
    assert.deepEqual(Array.from((await app.settle()).wishlist), ["another-product"]);
  } finally { app.dispose(); }
});

test("wishlist writes are serialized and failed saves show a retry", async () => {
  const app = mount("/", { token: "customer-a" });
  try {
    app.requests[0].resolve([product]);
    const state = await app.settle();
    state.toggleWish(product.id);
    state.toggleWish(product.id);
    await app.settle();
    assert.equal(app.wishlistSaves.length, 1);
    app.wishlistSaves[0].resolve();
    await app.settle();
    assert.equal(app.wishlistSaves.length, 2);
    assert.equal(app.wishlistSaves[1].items.length, 0);
    app.wishlistSaves[1].reject(new Error("Offline"));
    const failed = await app.settle();
    assert.ok(failed.wishlistError);
    failed.retryWishlist();
    await app.settle();
    app.wishlistSaves[2].resolve();
    assert.equal((await app.settle()).wishlistError, "");
  } finally { app.dispose(); }
});

test("cart sizes and quantities stay within checkout limits", async () => {
  const app = mount();
  try {
    const store = app.render();
    store.add(product, "XL");
    assert.equal(app.render().cart.length, 0);
    for (let count = 0; count < 105; count++) store.add(product, "S");
    assert.equal(app.render().cart[0].quantity, 99);
    app.render().setQuantity(product.id, "S", 2.5);
    assert.equal(app.render().cart[0].quantity, 99);
    app.render().setQuantity(product.id, "S", 0);
    assert.equal(app.render().cart.length, 0);
  } finally { app.dispose(); }
});
