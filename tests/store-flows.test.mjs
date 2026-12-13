import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import QRCode from "qrcode";
import jsQR from "jsqr";

const require = createRequire(import.meta.url);
const storage = new Map();
const localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
function load(file, dependencies = {}, globals = {}) {
  const exports = {};
  const source = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  vm.runInNewContext(source, { exports, URL, Error, localStorage, require: name => dependencies[name] ?? require(name), ...globals });
  return exports;
}
const data = load("lib/store-data.ts");
const catalog = load("lib/catalog.ts");
const invoices = load("lib/invoices.ts", { "./store-data": data }, { TextEncoder });
function mount(file, name, props, dependencies, browser = {}) {
  const hooks = [];
  let cursor, effects, tree;
  const react = {
    useState(initial) {
      const state = hooks[cursor++] ??= { value: typeof initial === "function" ? initial() : initial };
      return [state.value, next => { state.value = typeof next === "function" ? next(state.value) : next; }];
    },
    useRef(initial) { return hooks[cursor++] ??= { current: initial }; },
    useMemo(callback, deps) {
      const slot = cursor++;
      const previous = hooks[slot];
      if (!previous || deps.some((value, index) => value !== previous.deps[index])) hooks[slot] = { deps, value: callback() };
      return hooks[slot].value;
    },
    useEffect(effect, deps) {
      const slot = cursor++;
      const previous = hooks[slot];
      if (!previous || deps.some((value, index) => value !== previous.deps[index])) {
        const state = hooks[slot] = { deps };
        effects.push(() => { previous?.cleanup?.(); state.cleanup = effect(); });
      }
    },
  };
  const Component = load(file, {
    react, "@/lib/catalog": catalog, "@/lib/store-data": data, "@/lib/invoices": invoices,
    "next/link": "a", "./hero-image-settings": {}, "./seasonal-effect-settings": {}, "./image-upload-field": {}, ...dependencies,
    "./invoice-details": { InvoiceDetails() {} }, "./invoices.module.css": {},
  }, {
    crypto,
    window: {
      confirm: () => true,
      matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
      ...browser,
    },
  })[name];
  const nodes = node => !node || typeof node !== "object" ? [] : Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props?.children)];
  function render() { cursor = 0; effects = []; tree = Component(props); effects.forEach(effect => effect()); }
  render();
  return {
    render, all: predicate => nodes(tree).filter(predicate), find: predicate => nodes(tree).find(predicate),
    async settle() { await new Promise(resolve => setImmediate(resolve)); render(); },
    dispose() { hooks.forEach(hook => hook?.cleanup?.()); },
  };
}
const form = app => app.find(node => node.type === "form");

test("login honors a safe checkout return URL and prevents duplicate submissions", async () => {
  const destinations = [];
  let calls = 0;
  let finish;
  const app = mount("components/store/auth-pages.tsx", "AuthPage", { mode: "login", nextPath: "/collections/checkout", initialEmail: "qa@example.test" }, {
    "next/navigation": { useRouter: () => ({ replace: path => destinations.push(path) }) },
    "@/lib/auth": { signIn: () => { calls++; return new Promise(resolve => { finish = resolve; }); } },
  });
  assert.ok(app.find(node => node.type === "a" && node.props.href === "/signup?next=%2Fcollections%2Fcheckout"));
  const first = form(app).props.onSubmit({ preventDefault() {} });
  await form(app).props.onSubmit({ preventDefault() {} });
  assert.equal(calls, 1);
  finish({ role: "customer" });
  await first;
  assert.deepEqual(destinations, ["/collections/checkout"]);
  app.dispose();
});

test("reset codes stay tied to their original email until a new code is requested", async () => {
  const app = mount("components/store/auth-pages.tsx", "AuthPage", { mode: "reset", initialEmail: "qa@example.test" }, {
    "next/navigation": { useRouter: () => ({ replace() {} }) }, "@/lib/auth": { requestPasswordReset: async () => {} },
  });
  await form(app).props.onSubmit({ preventDefault() {} });
  app.render();
  assert.equal(app.find(node => node.type === "input" && node.props.type === "email").props.readOnly, true);
  app.find(node => node.type === "button" && node.props.type === "button").props.onClick();
  app.render();
  assert.equal(app.find(node => node.type === "input" && node.props.type === "email").props.readOnly, false);
  app.dispose();
});

test("COD checkout requires an address and submits once before clearing the bag", async () => {
  let calls = 0, removed = 0, finish;
  let submitted;
  const store = { cart: [{ product: catalog.products[0], quantity: 1, size: "S" }], pricesCheckoutEnabled: true, deliveryDetailsEnabled: true, settingsLoaded: true, remove: () => { removed++; } };
  const app = mount("components/store/checkout.tsx", "Checkout", {}, {
    "./store-context": { useStore: () => store },
    "@/lib/auth": { getAccessToken: () => "token", currentUser: async () => ({ phone: "077 123 4567" }), submitCheckout: details => {
      submitted = details;
      calls++;
      return new Promise(resolve => { finish = resolve; });
    } },
  });
  try {
    await app.settle();
    app.all(node => node.props?.type === "radio")[1].props.onChange();
    app.render();
    const event = { preventDefault() {} };
    await form(app).props.onSubmit(event);
    assert.equal(calls, 0);
    app.find(node => node.type === "textarea").props.onChange({ target: { value: "24 Kalikovil Road, Vavuniya" } });
    app.render();
    const first = form(app).props.onSubmit(event);
    await form(app).props.onSubmit(event);
    assert.equal(calls, 1);
    assert.equal(submitted.method, "cash_on_delivery");
    assert.equal(submitted.address, "24 Kalikovil Road, Vavuniya");
    assert.equal(submitted.phone, "077 123 4567");
    assert.equal(removed, 0);
    finish({ id: "order-1", method: "cash_on_delivery" });
    await first;
    assert.equal(removed, 1);
    store.cart = [];
    app.render();
    assert.equal(app.find(node => node.type === "h1").props.children, "COD order received");
  } finally { app.dispose(); }
});

test("temporary account request failures preserve the login session and provide retry", async () => {
  let loggedOut = false;
  class ApiError extends Error {}
  const app = mount("components/store/account-admin.tsx", "AccountPage", {}, {
    "./store-context": { useStore: () => ({ cart: [], wishlist: [] }) },
    "@/lib/auth": { ApiError, getAccessToken: () => "token", currentUser: async () => { throw new Error("Offline"); }, signOut: () => { loggedOut = true; } },
  });
  try {
    await app.settle();
    assert.equal(loggedOut, false);
    assert.ok(app.find(node => node.props?.role === "alert"));
    assert.ok(app.find(node => node.type === "button" && node.props.children === "Try again"));
  } finally { app.dispose(); }
});

test("a failed shop checkout keeps the bag and reuses the checkout reference", async () => {
  let removed = false;
  const attempts = [];
  const store = { cart: [{ product: catalog.products[0], quantity: 1, size: "S" }], pricesCheckoutEnabled: true, deliveryDetailsEnabled: true, settingsLoaded: true, remove: () => { removed = true; } };
  const app = mount("components/store/checkout.tsx", "Checkout", {}, {
    "./store-context": { useStore: () => store },
    "@/lib/auth": { ApiError: class extends Error {}, getAccessToken: () => "token", currentUser: async () => ({ phone: "0771234567" }), submitCheckout: async details => {
      attempts.push(details.requestId);
      throw new Error("Order unavailable");
    } },
  });
  try {
    await app.settle();
    await form(app).props.onSubmit({ preventDefault() {} });
    app.render();
    assert.equal(removed, false);
    assert.equal(store.cart.length, 1);
    assert.equal(app.find(node => node.props?.role === "alert").props.children, "Order unavailable");
    assert.equal(app.find(node => node.type === "button").props.disabled, false);
    await form(app).props.onSubmit({ preventDefault() {} });
    assert.equal(attempts.length, 2);
    assert.equal(attempts[0], attempts[1]);
  } finally { app.dispose(); }
});

test("checkout submits the displayed discounted unit price and refreshes a stale quote", async () => {
  class ApiError extends Error { code = "order_price_changed"; }
  const product = { ...catalog.products[0], price: 999, discountPercent: 50 };
  let refreshed = 0;
  let sent;
  const store = {
    cart: [{ product, quantity: 2, size: "S" }], pricesCheckoutEnabled: true, deliveryDetailsEnabled: true, settingsLoaded: true,
    remove() { assert.fail("A rejected order must keep the bag"); }, refreshCatalog() { refreshed++; },
  };
  const app = mount("components/store/checkout.tsx", "Checkout", {}, {
    "./store-context": { useStore: () => store },
    "@/lib/auth": {
      ApiError, getAccessToken: () => "token", currentUser: async () => ({ phone: "0771234567" }),
      submitCheckout: async ({ lines }) => { sent = lines; throw new ApiError("A product price changed."); },
    },
  });
  try {
    await app.settle();
    assert.equal(app.find(node => node.type === "strong").props.children, "Rs. 1,000");
    await form(app).props.onSubmit({ preventDefault() {} });
    app.render();
    assert.equal(sent[0].expectedPrice, 500);
    assert.equal(refreshed, 1);
    assert.equal(app.find(node => node.props?.role === "alert").props.children, "A product price changed.");
  } finally { app.dispose(); }
});

test("shop invoice QR codes decode to the reference, product prices and shop contact only", () => {
  const invoice = {
    id: "qri_01234567890123456789", total: 2_500,
    shop: { address: "24 Kalikovil Road, Kurumankadu, Vavuniya", phone: "+94770268143" },
    customer: { name: "Private Customer", phone: "0770000000" },
    lines: Array.from({ length: 15 }, (_, index) => ({
      sku: `JF-QR-${index}`, size: "M", quantity: 1, regularPrice: 200, discountPercent: 25, price: 150,
    })),
  };
  const payloads = invoices.invoiceQrPayloads(invoice);
  assert.ok(payloads.length > 1);
  const decoded = Array.from(payloads, payload => {
    const { modules } = QRCode.create(payload, { errorCorrectionLevel: "M" });
    const scale = 5;
    const width = (modules.size + 8) * scale;
    const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
    for (let row = 0; row < modules.size; row++) {
      for (let col = 0; col < modules.size; col++) {
        if (!modules.get(row, col)) continue;
        for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) {
          const offset = (((row + 4) * scale + y) * width + (col + 4) * scale + x) * 4;
          pixels.fill(0, offset, offset + 3);
        }
      }
    }
    const result = jsQR(pixels, width, width);
    assert.equal(result?.data, payload);
    assert.equal(invoices.invoiceIdFromQr(result.data), invoice.id);
    assert.doesNotMatch(payload, /Private Customer|0770000000/);
    return JSON.parse(payload);
  });
  assert.deepEqual(decoded.flatMap(code => code.items), invoice.lines);
  assert.ok(decoded.every(code => code.shop === invoice.shop.address && code.phone === invoice.shop.phone));
  assert.equal(invoices.invoiceIdFromQr("https://example.test"), null);
});

test("admin catalog previews, validates, saves and clears an optional discount", async () => {
  const store = { catalog: [{ ...catalog.products[0], price: 999 }], updateProduct(product) { store.catalog = [product]; } };
  let writes = 0;
  const app = mount("components/store/account-admin.tsx", "AdminProductCatalogPage", {}, {
    "./store-context": { useStore: () => store },
    "@/lib/auth": { checkAdmin: async () => {}, updateCatalogProduct: async product => { writes++; return product; } },
  });
  function edit() {
    app.find(node => node.type === "button" && node.props.children === "EDIT").props.onClick();
    app.render();
  }
  const discount = () => app.find(node => node.props?.id === "product-discount");
  function enter(value) {
    discount().props.onChange({ target: { value } });
    app.render();
  }
  try {
    await app.settle();
    edit();
    assert.equal(discount().props.value, "");
    enter("12.5");
    await form(app).props.onSubmit({ preventDefault() {} });
    app.render();
    assert.equal(writes, 0);
    assert.match(app.find(node => node.props?.role === "alert").props.children, /whole-number discount/);
    enter("50");
    assert.equal(app.find(node => node.type === "output").props.children.join(""), "Sale price Rs. 500");
    await form(app).props.onSubmit({ preventDefault() {} });
    app.render();
    assert.equal(store.catalog[0].discountPercent, 50);
    edit();
    assert.equal(discount().props.value, "50");
    enter("");
    await form(app).props.onSubmit({ preventDefault() {} });
    assert.equal(store.catalog[0].discountPercent, 0);
  } finally { app.dispose(); }
});

test("admin edits and deletes persisted products regardless of their ID format", async () => {
  const product = { ...catalog.products[0], id: "p1" };
  let updated, deleted;
  const store = { catalog: [product], addProduct() {}, updateProduct() {}, deleteProduct() {} };
  const app = mount("components/store/account-admin.tsx", "AdminProductCatalogPage", {}, {
    "./store-context": { useStore: () => store },
    "@/lib/auth": {
      checkAdmin: async () => {}, updateCatalogProduct: async value => { updated = value; return value; },
      createCatalogProduct: async () => assert.fail("An existing live product must be updated, not duplicated."),
      deleteCatalogProduct: async id => { deleted = id; },
    },
  });
  try {
    await app.settle();
    app.find(node => node.type === "button" && node.props.children === "EDIT").props.onClick();
    app.render();
    app.find(node => node.type === "input" && node.props.value === product.sizes.join(", ")).props.onChange({ target: { value: "S, M, L, XL, XXL, " } });
    app.render();
    assert.ok(app.find(node => node.type === "input" && node.props.value === "S, M, L, XL, XXL, "));
    await form(app).props.onSubmit({ preventDefault() {} });
    assert.equal(updated.id, product.id);
    assert.deepEqual(Array.from(updated.sizes), ["S", "M", "L", "XL", "XXL"]);
    app.render();
    await app.find(node => node.type === "button" && node.props.children === "DELETE").props.onClick();
    assert.equal(deleted, product.id);
  } finally { app.dispose(); }
});

test("admin catalog paginates, searches by SKU, and edits products from later pages", async () => {
  const store = {
    catalog: Array.from({ length: 22 }, (_, index) => ({
      ...catalog.products[0], id: `item-${index}`, name: `Product ${String(index + 1).padStart(2, "0")}`,
      sku: index === 21 ? "JF-LAST" : null,
    })),
    updateProduct(saved) { store.catalog = store.catalog.map(product => product.id === saved.id ? saved : product); },
    deleteProduct(id) { store.catalog = store.catalog.filter(product => product.id !== id); },
  };
  const app = mount("components/store/account-admin.tsx", "AdminProductCatalogPage", {}, {
    "./store-context": { useStore: () => store },
    "@/lib/auth": { checkAdmin: async () => {}, updateCatalogProduct: async product => product, deleteCatalogProduct: async () => {} },
  });
  const cards = () => app.all(node => node.props?.className === "admin-product");
  const button = label => app.find(node => node.type === "button" && node.props.children === label);
  const search = value => {
    app.find(node => node.props?.type === "search").props.onChange({ target: { value } });
    app.render();
  };
  try {
    await app.settle();
    assert.equal(cards().length, 21);
    button("Next").props.onClick();
    app.render();
    assert.equal(cards().length, 1);
    assert.equal(cards()[0].key, "item-21");
    search("jf-last");
    assert.equal(cards()[0].key, "item-21");
    button("EDIT").props.onClick();
    app.render();
    app.find(node => node.props?.["aria-describedby"] === "product-sku-help").props.onChange({ target: { value: "jf-renamed" } });
    app.render();
    await form(app).props.onSubmit({ preventDefault() {} });
    app.render();
    assert.equal(store.catalog.at(-1).sku, "JF-RENAMED");
    assert.equal(cards()[0].key, "item-21");
    await button("DELETE").props.onClick();
    app.render();
    assert.equal(cards().length, 21);
    assert.equal(button("Next"), undefined);
  } finally { app.dispose(); }
});

test("the mobile admin catalog shows ten products per page and keeps its place when resized", async () => {
  const viewport = Object.assign(new EventTarget(), { matches: true });
  const store = {
    catalog: Array.from({ length: 31 }, (_, index) => ({
      ...catalog.products[0], id: `item-${index}`, name: `Product ${String(index + 1).padStart(2, "0")}`,
    })),
    deleteProduct(id) { store.catalog = store.catalog.filter(product => product.id !== id); },
  };
  const app = mount("components/store/account-admin.tsx", "AdminProductCatalogPage", {}, {
    "./store-context": { useStore: () => store },
    "@/lib/auth": { checkAdmin: async () => {}, deleteCatalogProduct: async () => {} },
  }, {
    matchMedia(query) {
      assert.equal(query, "(max-width: 700px)");
      return viewport;
    },
  });
  const cards = () => app.all(node => node.props?.className === "admin-product");
  const button = label => app.find(node => node.type === "button" && node.props.children === label);
  const next = () => { button("Next").props.onClick(); app.render(); };
  const resize = matches => {
    viewport.matches = matches;
    viewport.dispatchEvent(new Event("change"));
    app.render();
  };
  try {
    await app.settle();
    assert.equal(cards().length, 10);
    next();
    assert.equal(cards().length, 10);
    assert.equal(cards()[0].key, "item-10");
    next();
    next();
    assert.deepEqual(cards().map(card => card.key), ["item-30"]);
    assert.equal(button("Next").props.disabled, true);
    resize(false);
    assert.equal(cards().length, 10);
    assert.equal(cards()[0].key, "item-21");
    resize(true);
    assert.deepEqual(cards().map(card => card.key), ["item-30"]);
    await button("DELETE").props.onClick();
    app.render();
    assert.equal(cards().length, 10);
    assert.equal(cards()[0].key, "item-20");
    button("Previous").props.onClick();
    app.render();
    assert.equal(cards()[0].key, "item-10");
  } finally { app.dispose(); }
});

for (const editing of [false, true]) {
  for (const sizes of [["7", "9", "11.5"], ["7-11", "13-17"]]) {
    test(`admin can ${editing ? "edit" : "create"} a product with sizes ${sizes.join(", ")}`, async () => {
      let saved;
      let rejectedSlug = false;
      let saveCalls = 0;
      class ApiError extends Error {
        code = "slug_exists";
      }
      const product = { ...catalog.products[0] };
      const store = {
        catalog: editing ? [product] : [],
        addProduct(value) { store.catalog = [value]; },
        updateProduct(value) { store.catalog = [value]; },
      };
      const persist = async value => {
        saveCalls++;
        if (!editing && !rejectedSlug) {
          rejectedSlug = true;
          throw new ApiError("A product with this slug already exists.");
        }
        saved = { ...value, id: editing ? product.id : "p-saved" };
        return saved;
      };
      const app = mount("components/store/account-admin.tsx", "AdminProductCatalogPage", {}, {
        "./store-context": { useStore: () => store },
        "@/lib/auth": { ApiError, checkAdmin: async () => {}, createCatalogProduct: persist, updateCatalogProduct: persist },
      });
      try {
        await app.settle();
        if (!editing) {
          app.find(node => node.props?.["aria-label"] === "Filter product category").props.onChange({ target: { value: "Women" } });
          app.render();
        }
        app.find(node => node.type === "button" && node.props.children === (editing ? "EDIT" : "+ ADD PRODUCT")).props.onClick();
        app.render();
        if (!editing) {
          app.find(node => node.type === "input" && node.props.maxLength === 160).props.onChange({ target: { value: "Numeric Size Shirt" } });
          app.render();
          app.find(node => node.type === "select" && node.props.value === "Women" && !node.props["aria-label"]).props.onChange({ target: { value: "Men" } });
          app.render();
          app.find(node => node.props?.onDraftUrlChange).props.onDraftUrlChange(product.image);
          app.all(node => node.type === "input" && node.props.maxLength === 160)[1].props.onChange({ target: { value: "numeric-size-shirt" } });
          app.render();
        }
        const range = sizes[0].includes("-");
        app.find(node => node.type === "select" && node.props["aria-label"] === "Number format").props.onChange({ target: { value: range ? "range" : "number" } });
        app.render();
        assert.ok(!app.find(node => node.props?.["aria-label"] === "Size presets"));
        if (!editing) assert.ok(app.find(node => node.type === "input" && node.props["aria-describedby"] === "product-sizes-help" && node.props.value === ""));
        for (const size of sizes) {
          const [first, last] = size.split("-");
          app.find(node => node.type === "input" && node.props["aria-label"] === (range ? "From size" : "Size number")).props.onChange({ target: { value: first } });
          app.render();
          if (range) {
            app.find(node => node.type === "input" && node.props["aria-label"] === "To size").props.onChange({ target: { value: String(Number(first) - 1) } });
            app.render();
            app.find(node => node.type === "button" && node.props.children === "Add size").props.onClick();
            app.render();
            assert.ok(app.find(node => node.props?.role === "alert" && node.props.children.includes("greater than")));
            app.find(node => node.type === "input" && node.props["aria-label"] === "To size").props.onChange({ target: { value: last } });
            app.render();
          }
          app.find(node => node.type === "button" && node.props.children === "Add size").props.onClick();
          app.render();
          assert.ok(app.find(node => node.type === "button" && node.props["aria-label"] === `Remove size ${size}`));
        }
        const expected = [...(editing ? product.sizes : []), ...sizes];
        app.find(node => node.type === "button" && node.props["aria-label"] === `Remove size ${sizes[0]}`).props.onClick();
        app.render();
        assert.ok(!app.find(node => node.type === "button" && node.props["aria-label"] === `Remove size ${sizes[0]}`));
        expected.splice(expected.indexOf(sizes[0]), 1);
        const pendingStart = () => app.find(node => node.type === "input" && node.props["aria-label"] === (range ? "From size" : "Size number"));
        pendingStart().props.onChange({ target: { value: range ? "18" : "invalid" } });
        app.render();
        await form(app).props.onSubmit({ preventDefault() {} });
        app.render();
        assert.equal(saveCalls, 0, "An incomplete or invalid size should stop before calling the API.");

        if (range) {
          app.find(node => node.type === "input" && node.props["aria-label"] === "To size").props.onChange({ target: { value: "21" } });
        } else {
          pendingStart().props.onChange({ target: { value: "12.5" } });
        }
        expected.push(range ? "18-21" : "12.5");
        app.render();
        await form(app).props.onSubmit({ preventDefault() {} });
        if (!editing) {
          app.render();
          assert.match(app.find(node => node.props?.role === "alert").props.children, /numeric-size-shirt.*already in use/);
          assert.equal(saved, undefined);
          app.all(node => node.type === "input" && node.props.maxLength === 160)[1].props.onChange({ target: { value: "another-shirt" } });
          app.render();
          await form(app).props.onSubmit({ preventDefault() {} });
          assert.equal(saved.slug, "another-shirt");
          assert.equal(saved.image, product.image);
          assert.equal(saved.images[0].url, product.image);
        }
        assert.deepEqual(Array.from(saved.sizes), expected);
        app.render();
        app.find(node => node.type === "button" && node.props.children === "EDIT").props.onClick();
        app.render();
        assert.ok(app.find(node => node.type === "input" && node.props.value === expected.join(", ")));
      } finally { app.dispose(); }
    });
  }
}

test("return paths reject external destinations and accept internal query strings", () => {
  for (const path of ["https://evil.test", "//evil.test", "/\\evil.test", "/\nevil.test", "javascript:alert(1)"]) assert.equal(data.safeReturnPath(path), "");
  assert.equal(data.safeReturnPath("/collections/checkout?from=bag"), "/collections/checkout?from=bag");
});

for (const slug of ["mens favourite", "new dress #1?", "தமிழ் ஆடை", "100% cotton", "mens%20favourite"]) {
  test(`admin product details resolve the encoded slug ${JSON.stringify(slug)}`, async () => {
    const product = { ...catalog.products[0], id: "p-admin", slug, name: "Saved Admin Product" };
    const app = mount("app/admin/panel/products/[slug]/page.tsx", "default", {}, {
      "next/navigation": { useParams: () => ({ slug: encodeURIComponent(slug) }) },
      "@/components/store/store-context": { useStore: () => ({ catalog: [product], catalogLoading: false, catalogError: "" }) },
      "@/components/store/product-gallery": { ProductGallery: () => null },
      "@/lib/auth": { checkAdmin: async () => {} },
    });
    try {
      await app.settle();
      assert.ok(app.find(node => node.type === "h1" && node.props.children === product.name));
      assert.ok(!app.find(node => node.type === "h1" && node.props.children === "Product not found"));
    } finally { app.dispose(); }
  });
}

test("newest and price sorting work without mutating the catalogue", () => {
  const products = [{ ...catalog.products[0], name: "Older", price: 500, createdAt: "2026-01-01T00:00:00Z" }, { ...catalog.products[1], name: "Newest", price: 100, createdAt: "2026-12-01T00:00:00Z" }];
  assert.equal(data.sortProducts(products, "Newest")[0].name, "Newest");
  assert.equal(data.sortProducts(products, "Price: Low to High")[0].price, 100);
  assert.equal(data.sortProducts(products, "Price: High to Low")[0].price, 500);
  const discounted = [{ ...products[0], discountPercent: 90 }, products[1]];
  assert.equal(data.sortProducts(discounted, "Price: Low to High")[0].name, "Older");
  assert.equal(data.sortProducts(discounted, "Price: High to Low")[0].name, "Newest");
  assert.equal(products[0].name, "Older");
});

test("malformed browser storage falls back safely and invalid array items are discarded", () => {
  const valid = value => typeof value === "string";
  for (const value of ["broken-json", "{}", "null", "42"]) {
    storage.set("qa-cache", value);
    assert.equal(data.readStoredArray("qa-cache", valid).length, 0);
  }
  storage.set("qa-cache", '["valid",null,2,{}]');
  assert.deepEqual(Array.from(data.readStoredArray("qa-cache", valid)), ["valid"]);
});
