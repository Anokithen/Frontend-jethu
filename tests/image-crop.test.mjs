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
const { cropRect, displayCropRect, fitCropZoom, initialCrop, validateImageFiles } = cropApi();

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

test("zooming in and panning stay within the source image", () => {
  for (const [width, height] of [[1200, 1600], [4000, 900], [10, 10]]) {
    for (const ratio of [null, 1, 3 / 4, 16 / 9, 4 / 5]) {
      for (const zoom of [1, 2, 4, 8]) {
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

test("zooming out keeps the image movable inside the padded frame without distortion", () => {
  const centered = cropRect(300, 400, { ratio: 3 / 4, zoom: .5, x: 50, y: 50 });
  assert.equal(centered.width, 600);
  assert.equal(centered.height, 800);
  assert.equal(centered.x, -150);
  assert.equal(centered.y, -200);
  const bottomRight = cropRect(300, 400, { ratio: 3 / 4, zoom: .5, x: 100, y: 100 });
  assert.equal(bottomRight.x, -300);
  assert.equal(bottomRight.y, -400);
});

test("Fit whole image includes every source pixel even for very wide or tall images", () => {
  for (const [width, height] of [[4000, 3000], [1200, 6000], [20000, 100], [100, 20000]]) {
    for (const ratio of [3 / 4, 1, 16 / 9]) {
      const zoom = fitCropZoom(width, height, ratio);
      assert.ok(zoom > 0 && zoom <= 1);
      const crop = cropRect(width, height, { ratio, zoom, x: 50, y: 50 });
      assert.ok(crop.x <= 1e-8 && crop.y <= 1e-8);
      assert.ok(crop.x + crop.width >= width - 1e-8);
      assert.ok(crop.y + crop.height >= height - 1e-8);
      assert.ok(Math.abs(crop.width / crop.height - ratio) < 1e-8);
    }
  }
});

test("zoom-out limits keep invalid low zoom values bounded and preserve an overlap with the source", () => {
  for (const zoom of [-2, 0, .01, .5, .9]) {
    for (const position of [-100, 0, 50, 100, 200]) {
      const crop = cropRect(1200, 1600, { ratio: 16 / 9, zoom, x: position, y: position });
      assert.ok(crop.width <= 12000);
      assert.ok(crop.x < 1200 && crop.y < 1600);
      assert.ok(crop.x + crop.width > 0 && crop.y + crop.height > 0);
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
  const canvas = { width: 0, height: 0, getContext: () => ({ fillRect() {}, drawImage(...args) { drawn = args; } }), toBlob(callback, type, quality) {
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
  const api = cropApi({ document: { createElement: () => ({ getContext: () => ({ fillRect() {}, drawImage() {} }), toBlob() { throw new Error("Tainted canvas"); } }) } });
  await assert.rejects(api.exportCrop({ naturalWidth: 100, naturalHeight: 100 }, initialCrop(), "remote.jpg"), /Upload the original file/);
});

test("small images keep their native resolution when exported", async () => {
  const canvas = { width: 0, height: 0, getContext: () => ({ fillRect() {}, drawImage() {} }), toBlob(callback, type) {
    assert.equal(canvas.width, 300);
    assert.equal(canvas.height, 400);
    callback(new Blob(["pixels"], { type }));
  } };
  const api = cropApi({ document: { createElement: () => canvas } });
  await api.exportCrop({ naturalWidth: 300, naturalHeight: 400 }, initialCrop(), "small.png");
});

test("zoomed-out export saves the visible background and places the complete image inside it", async () => {
  const calls = [];
  const context = { fillRect(...args) { calls.push(["fill", this.fillStyle, ...args]); }, drawImage(...args) { calls.push(["draw", ...args]); } };
  const canvas = { width: 0, height: 0, getContext: () => context, toBlob(callback, type) {
    assert.equal(canvas.width, 600);
    assert.equal(canvas.height, 800);
    callback(new Blob(["padded pixels"], { type }));
  } };
  const api = cropApi({ document: { createElement: () => canvas } });
  const image = { naturalWidth: 300, naturalHeight: 400 };
  await api.exportCrop(image, { ratio: 3 / 4, zoom: .5, x: 50, y: 50, background: "#e0c9a0" }, "small.png");
  assert.deepEqual(calls[0], ["fill", "#e0c9a0", 0, 0, 600, 800]);
  assert.deepEqual(calls[1], ["draw", image, 0, 0, 300, 400, 150, 200, 300, 400]);
});

test("homepage previews anchor a tall saved crop to the top on wider screens", () => {
  const crop = { x: 100, y: 80, width: 600, height: 900 };
  const desktop = displayCropRect(crop, 1.5, 0);
  assert.equal(desktop.y, 80);
  assert.equal(desktop.height, 400);
  assert.equal(desktop.x, 100);
});
