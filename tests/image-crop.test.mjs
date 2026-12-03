import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = ts.transpileModule(readFileSync(new URL("../lib/image-crop.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
function cropApi(context = {}) {
  const exports = {};
  vm.runInNewContext(source, { exports, File, Blob, Error, ...context });
  return exports;
}
const { cropRect, displayCropRect, initialCrop, validateImageFiles } = cropApi();

test("website preview shows exactly the centered cover of the exported crop", () => {
  const selected = cropRect(4000, 3000, { ratio: 16 / 9, zoom: 2, x: 100, y: 0 });
  const visible = displayCropRect(selected, 1);
  assert.equal(visible.width, selected.height);
  assert.equal(visible.height, selected.height);
  assert.equal(visible.x, selected.x + (selected.width - selected.height) / 2);
  assert.equal(visible.y, selected.y);
});

test("product card preview and saved crop show the same source pixels", () => {
  const selected = cropRect(3000, 4000, { ratio: 3 / 4, zoom: 2, x: 20, y: 80 });
  const visible = displayCropRect(selected, 3 / 4);
  for (const key of ["x", "y", "width", "height"]) assert.equal(visible[key], selected[key]);
});

test("responsive previews preserve proportions and stay inside the saved crop", () => {
  for (const ratio of [.6, .75, 1, 1.4, 2.5]) {
    const selected = cropRect(4000, 3000, { ratio: 1.4, zoom: 2.5, x: 80, y: 35 });
    const visible = displayCropRect(selected, ratio);
    assert.ok(Math.abs(visible.width / visible.height - ratio) < 1e-8);
    assert.ok(visible.x >= selected.x && visible.y >= selected.y);
    assert.ok(visible.x + visible.width <= selected.x + selected.width + 1e-8);
    assert.ok(visible.y + visible.height <= selected.y + selected.height + 1e-8);
  }
});

test("original crop preserves the whole image", () => {
  const crop = cropRect(1200, 1600, initialCrop());
  assert.equal(crop.x, 0);
  assert.equal(crop.y, 0);
  assert.equal(crop.width, 1200);
  assert.equal(crop.height, 1600);
});

test("portrait image can be cropped to a landscape hero and moved from top to bottom", () => {
  const top = cropRect(1200, 1600, { ratio: 16 / 9, zoom: 1, x: 50, y: 0 });
  const bottom = cropRect(1200, 1600, { ratio: 16 / 9, zoom: 1, x: 50, y: 100 });
  assert.equal(top.width, 1200);
  assert.equal(top.height, 675);
  assert.equal(top.y, 0);
  assert.equal(bottom.y + bottom.height, 1600);
});

test("zoom and pan never expose pixels beyond any source edge", () => {
  for (const [width, height] of [[1200, 1600], [4000, 900], [10, 10]]) {
    for (const ratio of [null, 1, 3 / 4, 16 / 9, 4 / 5]) {
      for (const zoom of [0, 1, 2, 4, 8]) {
        for (const position of [-100, 0, 50, 100, 200]) {
          const crop = cropRect(width, height, { ratio, zoom, x: position, y: position });
          assert.ok(crop.x >= 0 && crop.y >= 0);
          assert.ok(crop.x + crop.width <= width + 1e-8);
          assert.ok(crop.y + crop.height <= height + 1e-8);
          assert.ok(crop.width > 0 && crop.height > 0);
        }
      }
    }
  }
});

test("invalid dimensions and nonfinite crop settings are rejected", () => {
  for (const [width, height] of [[0, 10], [10, 0], [NaN, 20], [Infinity, 10]]) assert.throws(() => cropRect(width, height, initialCrop()), /Invalid image dimensions/);
  for (const settings of [{ ...initialCrop(), ratio: -1 }, { ...initialCrop(), zoom: NaN }, { ...initialCrop(), x: Infinity }]) assert.throws(() => cropRect(100, 100, settings), /Invalid crop settings/);
});

test("file validation enforces types, size, and remaining gallery capacity", () => {
  const valid = new File(["image"], "photo.webp", { type: "image/webp" });
  assert.doesNotThrow(() => validateImageFiles([valid], 1));
  assert.throws(() => validateImageFiles([valid, valid], 1), /1 more image/);
  assert.throws(() => validateImageFiles([new File(["svg"], "image.svg", { type: "image/svg+xml" })], 1), /JPEG, PNG, or WebP/);
  assert.throws(() => validateImageFiles([new File([], "empty.png", { type: "image/png" })], 1), /between 1 byte and 8 MB/);
  assert.throws(() => validateImageFiles([new File([new Uint8Array(8 * 1024 * 1024 + 1)], "large.png", { type: "image/png" })], 1), /between 1 byte and 8 MB/);
});

test("export saves the selected source rectangle as an optimized file without upscaling", async () => {
  let drawn;
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage(...args) { drawn = args; } }), toBlob(callback, type, quality) {
    assert.equal(canvas.width, 2048);
    assert.equal(canvas.height, 2048);
    assert.equal(type, "image/webp");
    assert.equal(quality, .88);
    callback(new Blob(["cropped pixels"], { type }));
  } };
  const api = cropApi({ document: { createElement: () => canvas } });
  const image = { naturalWidth: 6000, naturalHeight: 4000 };
  const file = await api.exportCrop(image, { ratio: 1, zoom: 1, x: 100, y: 50 }, "product.jpg");
  assert.equal(drawn[1], 2000);
  assert.equal(drawn[2], 0);
  assert.equal(drawn[3], 4000);
  assert.equal(drawn[4], 4000);
  assert.equal(file.name, "product-crop.webp");
  assert.equal(file.type, "image/webp");
  assert.equal(canvas.width, 0);
});

test("export reports a blocked remote image instead of claiming the crop was saved", async () => {
  const api = cropApi({ document: { createElement: () => ({ getContext: () => ({ drawImage() {} }), toBlob() { throw new Error("Tainted canvas"); } }) } });
  await assert.rejects(api.exportCrop({ naturalWidth: 100, naturalHeight: 100 }, initialCrop(), "remote.jpg"), /Upload the original file/);
});

test("small images keep their native resolution when exported", async () => {
  const canvas = { width: 0, height: 0, getContext: () => ({ drawImage() {} }), toBlob(callback, type) {
    assert.equal(canvas.width, 300);
    assert.equal(canvas.height, 400);
    callback(new Blob(["pixels"], { type }));
  } };
  const api = cropApi({ document: { createElement: () => canvas } });
  await api.exportCrop({ naturalWidth: 300, naturalHeight: 400 }, initialCrop(), "small.png");
});
