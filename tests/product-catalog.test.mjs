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
const product = { id: "p-admin-added", slug: "new-saree", name: "New Saree" };

// Exercise provider state, async requests and browser events using the existing Node test runner.
function mount(path = "/") {
  const hooks = [];
  const requests = [];
  let cursor = 0;
  let effects;
  let snapshot;
  let pathname = path;
  const browser = new EventTarget();
  const document = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const navigator = { onLine: true };
  const react = {
    createContext: () => ({ Provider: "provider" }),
    useState(initial) {
      const state = hooks[cursor++] ??= { value: initial };
      return [state.value, next => { state.value = typeof next === "function" ? next(state.value) : next; }];
    },
    useRef(initial) { return hooks[cursor++] ??= { current: initial }; },
    useMemo: callback => callback(),
    useCallback: callback => callback,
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
    "@/lib/catalog": { products: [] },
    "@/lib/auth": {
      listProducts: () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
      getStorefrontSettings: async () => ({ hero_image_urls: [], prices_checkout_enabled: true }),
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
    requests, browser, document, navigator, render,
    navigate(path) { pathname = path; render(); },
    async settle() { await new Promise(resolve => setImmediate(resolve)); return render(); },
    dispose() { hooks.forEach(hook => hook?.cleanup?.()); },
  };
}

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
