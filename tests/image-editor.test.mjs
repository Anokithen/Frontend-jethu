import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
function load(file, dependencies = {}) {
  const exports = {};
  const source = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, { exports, File, Blob, require: name => dependencies[name] ?? require(name) });
  return exports;
}
const { ImageEditor } = load("components/store/image-editor.tsx", {
  "@/lib/image-crop": load("lib/image-crop.ts"),
  "./image-editor.module.css": {},
});

for (const target of ["product", "homepage"]) {
  test(`${target} upload opens the crop editor before the selected file has loaded`, () => {
    const html = renderToStaticMarkup(React.createElement(ImageEditor, {
      images: [{ name: "photo.png", file: new File(["image"], "photo.png", { type: "image/png" }) }],
      includeAll: true,
      target,
      onSave() { assert.fail("An unloaded image must not be saved."); },
      onClose() {},
    }));
    assert.ok(html.includes("<dialog"));
    assert.ok(html.includes("Loading image…"));
    assert.match(html, /<button[^>]*disabled=""[^>]*>Use 1 image<\/button>/);
  });

  test(`${target} current-image crop opens before its remote source has loaded`, () => {
    const html = renderToStaticMarkup(React.createElement(ImageEditor, {
      images: [{ name: "First image", url: "https://res.cloudinary.com/test/first.webp" }, { name: "Second image", url: "https://res.cloudinary.com/test/second.webp" }],
      initialIndex: 1,
      target,
      onSave() { assert.fail("An unloaded image must not be saved."); },
      onClose() {},
    }));
    assert.ok(html.includes("Loading image…"));
    assert.ok(html.includes("Image 2 of 2"));
    assert.match(html, /<button[^>]*disabled=""[^>]*>Use crop changes<\/button>/);
  });
}
