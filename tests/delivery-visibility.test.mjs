import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
let store;
const link = ({ children, href, ...props }) => React.createElement("a", { href, ...props }, children);
const mocks = {
  "next/link": link,
  "next/navigation": { usePathname: () => "/" },
  "next/dynamic": () => () => null,
  "next-themes": { useTheme: () => ({ resolvedTheme: "dark", setTheme() {} }) },
  "./store-context": { useStore: () => store },
  "./store-image": { StoreImage: ({ src, alt }) => React.createElement("img", { src, alt }) },
  "./hero-slideshow": { HeroSlideshow: () => null },
};
function load(file, overrides = {}) {
  const exports = {};
  const source = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, { exports, require: name => overrides[name] ?? mocks[name] ?? require(name) });
  return exports;
}
const catalog = load("lib/catalog.ts");
mocks["@/lib/catalog"] = catalog;
mocks["@/lib/store-data"] = load("lib/store-data.ts");
mocks["@/lib/invoices"] = load("lib/invoices.ts", { "./store-data": mocks["@/lib/store-data"] });
mocks["./hero-layout"] = load("components/store/hero-layout.tsx", { "./hero-layout.module.css": {} });
mocks["./product-gallery"] = load("components/store/product-gallery.tsx", { "./product-gallery.module.css": {} });
const Storefront = load("components/store/storefront.tsx").default;
const ProductPage = load("app/products/[slug]/page.tsx", { "@/components/store/storefront": Storefront }).default;
const { InformationContent } = load("components/store/information-page.tsx");

function mode(enabled, loaded = true) {
  store = {
    pricesCheckoutEnabled: enabled, deliveryDetailsEnabled: loaded && enabled,
    cart: [{ product: catalog.products[0], quantity: 1, size: "S" }],
    wishlist: [], catalog: catalog.products, heroImageUrls: [],
    add() {}, remove() {}, setQuantity() {}, toggleWish() {},
  };
}
const render = (Component, props = {}) => renderToStaticMarkup(React.createElement(Component, props));

test("Contact Us uses the shop address and phone numbers from About Us", () => {
  mode(false);
  const contact = render(InformationContent, { slug: "contact-us" });
  const about = render(InformationContent, { slug: "about-us" });
  assert.match(contact, /<h1>Contact Us<\/h1>/);
  for (const html of [contact, about]) {
    assert.ok(html.includes("No. 24, Kalikovil Road, Kurumankadu, Vavuniya, Sri Lanka"));
    assert.ok(html.includes("https://maps.google.com/?q=No.%2024%2C"));
    assert.ok(html.includes('href="tel:+94770268143"'));
    assert.ok(html.includes('href="tel:+94742822901"'));
  }
  assert.ok(about.includes('href="/pages/contact-us"'));
});

test("sale collection, product details and bag display the discounted prices", () => {
  mode(true);
  const discounted = { ...catalog.products[0], price: 2000, discountPercent: 25 };
  const regular = catalog.products[1];
  store.catalog = [discounted, regular];
  store.cart = [{ product: discounted, quantity: 2, size: "S" }];

  const sale = render(Storefront, { collection: "sale" });
  assert.ok(sale.includes(discounted.name));
  assert.ok(!sale.includes(regular.name));
  assert.match(sale, /Rs\. 1,500/);
  assert.match(sale, /<del>.*Rs\. 2,000<\/del>/);
  assert.match(sale, /25% off/);
  assert.match(render(Storefront, { productSlug: discounted.slug }), /ADD TO BAG · Rs\. 1,500/);
  assert.match(render(Storefront, { collection: "bag" }), /Subtotal <b>Rs\. 3,000<\/b>/);

  store.pricesCheckoutEnabled = false;
  assert.doesNotMatch(render(Storefront, { productSlug: discounted.slug }), /Rs\.|25% off/);
  assert.match(render(Storefront, { collection: "sale" }), /Sale is currently unavailable/);

  store.pricesCheckoutEnabled = true;
  store.catalog = [{ ...discounted, discountPercent: 0 }, regular];
  assert.match(render(Storefront, { collection: "sale" }), /No sale pieces are listed/);
});

test("new product URLs stay on the product page while the catalogue loads", () => {
  mode(true);
  store.catalogLoading = true;
  const props = { productSlug: "admin-added-saree" };
  const pending = render(Storefront, props);
  assert.ok(pending.includes("Loading product…"));
  assert.ok(!pending.includes("storefront-home"));
  const product = { ...catalog.products[0], id: "p-new", slug: props.productSlug, name: "Admin Added Saree" };
  store.catalog.push(product);
  try {
    const loaded = render(Storefront, props);
    assert.ok(loaded.includes("<h1>Admin Added Saree</h1>"));
    assert.ok(!loaded.includes("storefront-home"));
  } finally {
    store.catalog.pop();
  }
});

test("missing products and failed catalogue requests never render the homepage", () => {
  mode(true);
  store.catalogLoading = false;
  const props = { productSlug: "missing-product" };
  const missing = render(Storefront, props);
  assert.ok(missing.includes("Product not found"));
  assert.ok(!missing.includes("storefront-home"));
  store.catalogError = "Please reconnect and try again.";
  const failed = render(Storefront, props);
  assert.ok(failed.includes(store.catalogError));
  assert.ok(failed.includes("TRY AGAIN"));
  assert.ok(!failed.includes("Product not found"));
  assert.ok(!failed.includes("storefront-home"));
});

test("product links encode special characters in admin-entered slugs", () => {
  mode(true);
  store.catalog = [{ ...catalog.products[0], slug: "new dress #1?" }];
  const html = render(Storefront, { collection: "new-in" });
  assert.ok(html.includes('href="/products/new%20dress%20%231%3F"'));
});

test("customer product pages and catalogue cards display numeric sizes and ranges as saved", () => {
  mode(true);
  store.catalog = [{ ...catalog.products[0], sizes: ["8", "10", "8-12", "12-16"] }];
  const detail = render(Storefront, { productSlug: store.catalog[0].slug });
  const collection = render(Storefront, { collection: "new-in" });
  for (const size of store.catalog[0].sizes) {
    assert.ok(detail.includes(`>${size}</button>`), `Product size: ${size}`);
    assert.ok(collection.includes(`>${size}</option>`), `Catalogue size: ${size}`);
  }
});

for (const slug of ["mens favourite", "new dress #1?", "தமிழ் ஆடை", "100% cotton", "mens%20favourite", "linen-shirt"]) {
  test(`product route displays the saved admin product for slug ${JSON.stringify(slug)}`, async () => {
    mode(true);
    store.catalogLoading = false;
    store.catalog = [
      { ...catalog.products[0], id: "p-space", slug: "mens favourite", name: "Other Product" },
      { ...catalog.products[0], id: "p-new", slug, name: "Admin Added Product" },
    ].filter((product, index) => index !== 0 || slug !== "mens favourite");
    const page = await ProductPage({ params: Promise.resolve({ slug: encodeURIComponent(slug) }) });
    const html = renderToStaticMarkup(page);
    assert.ok(html.includes("<h1>Admin Added Product</h1>"));
    assert.ok(!html.includes("Product not found"));
  });
}

test("malformed product route encoding does not crash the page", async () => {
  mode(true);
  store.catalogLoading = false;
  const page = await ProductPage({ params: Promise.resolve({ slug: "%E0%A4%A" }) });
  assert.ok(renderToStaticMarkup(page).includes("Product not found"));
});

test("GOD Button off removes homepage delivery benefits and footer entry points", () => {
  mode(false);
  const html = render(Storefront);
  for (const text of ["Delivery details", "Delivery Information", "Track Order", "/pages/delivery-information", "/pages/track-order"]) assert.ok(!html.includes(text), text);
  assert.ok(html.includes("Customer support"));
  assert.ok(html.includes("/pages/size-guide"));
  mode(true);
  const enabled = render(Storefront);
  for (const text of ["Delivery details", "Delivery Information", "Track Order"]) assert.ok(enabled.includes(text), text);
});

test("product delivery notice, accordion, and policy text follow the same switch", () => {
  mode(false);
  const hidden = render(Storefront, { productSlug: "linen-shirt" });
  for (const text of ["Delivery details available before order", "Delivery and Returns", "delivery policies"]) assert.ok(!hidden.includes(text), text);
  assert.ok(hidden.includes("Fabric and Care"));
  mode(true);
  const shown = render(Storefront, { productSlug: "linen-shirt" });
  for (const text of ["Delivery details available before order", "Delivery and Returns", "delivery policies"]) assert.ok(shown.includes(text), text);
});

test("bag delivery charges disappear and return with the GOD Button", () => {
  mode(false);
  assert.ok(!render(Storefront, { collection: "bag" }).includes("Confirmed by the shop"));
  mode(true);
  assert.ok(render(Storefront, { collection: "bag" }).includes("Confirmed by the shop"));
});

test("direct delivery and both tracking URLs do not expose disabled details", () => {
  for (const slug of ["delivery-information", "track-order", "order-tracking"]) {
    mode(false);
    const hidden = render(InformationContent, { slug });
    assert.ok(hidden.includes("INFORMATION CURRENTLY UNAVAILABLE"), slug);
    assert.ok(!hidden.includes("Island-wide delivery"), slug);
    assert.ok(!hidden.includes("delivery integrations"), slug);
    mode(true);
    const shown = render(InformationContent, { slug });
    assert.ok(!shown.includes("INFORMATION CURRENTLY UNAVAILABLE"), slug);
    assert.ok(shown.includes(slug === "delivery-information" ? "Island-wide delivery" : "delivery integrations"), slug);
  }
});

test("FAQ and terms pages omit delivery text while retaining their other information", () => {
  for (const slug of ["faqs", "terms-and-conditions"]) {
    mode(false);
    const hidden = render(InformationContent, { slug });
    assert.ok(!hidden.toLowerCase().includes("delivery"), slug);
    assert.ok(!hidden.includes("INFORMATION CURRENTLY UNAVAILABLE"), slug);
    mode(true);
    assert.ok(render(InformationContent, { slug }).includes("delivery"), slug);
  }
});

test("delivery stays hidden until the saved setting has been read", () => {
  mode(true, false);
  assert.ok(!render(Storefront).includes("Delivery details"));
  assert.ok(!render(Storefront, { productSlug: "linen-shirt" }).includes("Delivery and Returns"));
  assert.ok(!render(Storefront, { collection: "bag" }).includes("Confirmed by the shop"));
  assert.ok(render(InformationContent, { slug: "delivery-information" }).includes("INFORMATION CURRENTLY UNAVAILABLE"));
});

test("the real store provider starts with delivery hidden before its settings request", () => {
  const context = load("components/store/store-context.tsx", {
    "next/navigation": { usePathname: () => "/" },
    "@/lib/auth": {},
  });
  let snapshot;
  function Probe() { snapshot = context.useStore(); return null; }
  renderToStaticMarkup(React.createElement(context.StoreProvider, {}, React.createElement(Probe)));
  assert.equal(snapshot.deliveryDetailsEnabled, false);
});

test("kids and accessories omit the filter and sort toolbar", () => {
  mode(true);
  for (const collection of ["kids", "accessories"]) {
    const html = render(Storefront, { collection });
    assert.ok(!html.includes("collection-toolbar"), collection);
  }
});

test("women and men have clothing types and featured sorting", () => {
  mode(true);
  for (const [collection, types] of [["women", catalog.womenProductTypes], ["men", catalog.menProductTypes]]) {
    const html = render(Storefront, { collection });
    for (const text of ["All clothing types", "Featured", ...types]) assert.ok(html.includes(text), text);
    assert.ok(!html.includes("MAX PRICE"));
    assert.ok(!html.includes("Filter category"));
  }
});

test("hidden prices also hide quick add, price filters and price sort choices", () => {
  mode(false);
  const hidden = render(Storefront, { collection: "new-in" });
  for (const text of ["MAX PRICE", "Price: Low to High", "Price: High to Low", "QUICK ADD"]) assert.ok(!hidden.includes(text), text);
  mode(true);
  const shown = render(Storefront, { collection: "new-in" });
  for (const text of ["MAX PRICE", "Price: Low to High", "Price: High to Low", "QUICK ADD"]) assert.ok(shown.includes(text), text);
});

test("an empty live catalogue does not render an empty image source", () => {
  mode(true);
  store.catalog = [];
  const html = render(Storefront);
  assert.ok(!html.includes('src=""'));
  assert.ok(!html.includes('href="#"'));
  assert.ok(html.includes("Newsletter subscriptions will open soon"));
  assert.ok(!html.includes("SUBSCRIBE"));
});
