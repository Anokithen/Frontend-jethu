import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
function load(file, dependencies = {}, globals = {}) {
  const exports = {};
  const source = ts.transpileModule(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, { exports, File, Blob, require: name => dependencies[name] ?? require(name), ...globals });
  return exports;
}

// Exercise the editor's event handlers and asynchronous image loading without a
// browser or additional test dependencies. The preview reports its measured frame.
function editorHarness(target, dimensions = { naturalWidth: 4000, naturalHeight: 3000 }) {
  const hooks = [];
  let cursor = 0;
  let effects = [];
  let tree;
  let exported;
  let exportedSettings;
  let saved;
  const image = { src: "https://res.cloudinary.com/test/photo.webp", ...dimensions };
  const react = {
    useRef(value) { return hooks[cursor++] ??= { current: value }; },
    useState(initial) {
      const slot = cursor++;
      const state = hooks[slot] ??= { value: typeof initial === "function" ? initial() : initial };
      return [state.value, next => { state.value = typeof next === "function" ? next(state.value) : next; }];
    },
    useCallback(callback) { cursor++; return callback; },
    useEffect(effect, deps) {
      const slot = cursor++;
      const previous = hooks[slot];
      if (!previous || deps.some((value, position) => value !== previous.deps[position])) {
        const state = hooks[slot] = { deps };
        effects.push(() => { previous?.cleanup?.(); state.cleanup = effect(); });
      }
    },
  };
  const { ImageEditor: Editor } = load("components/store/image-editor.tsx", {
    ...editorDependencies,
    react,
    "@/lib/image-crop": {
      ...cropApi,
      loadCropImage: async () => image,
      exportCrop: async (source, settings) => {
        exported = cropApi.cropRect(source.naturalWidth, source.naturalHeight, settings);
        exportedSettings = settings;
        return new File(["cropped pixels"], "photo-crop.webp", { type: "image/webp" });
      },
    },
  }, { URL, document: { activeElement: null, body: { style: { overflow: "" } } } });
  const props = { target, images: [{ url: image.src, name: "Photo" }], includeAll: true, onSave: results => { saved = results; }, onClose() {} };
  function render() {
    cursor = 0;
    effects = [];
    tree = Editor(props);
    effects.forEach(effect => effect());
  }
  function nodes(node) {
    if (!node || typeof node !== "object") return [];
    if (Array.isArray(node)) return node.flatMap(nodes);
    return [node, ...nodes(node.props?.children)];
  }
  return {
    async ready() { render(); render(); await new Promise(resolve => setImmediate(resolve)); render(); },
    render,
    find: predicate => nodes(tree).find(predicate),
    previews: () => nodes(tree).filter(node => node.type === preview.ImagePlacementPreview),
    exported: () => exported,
    exportedSettings: () => exportedSettings,
    saved: () => saved,
  };
}

test("dragging the scaled product placement and zooming saves exactly the previewed crop", async () => {
  const editor = editorHarness("product");
  await editor.ready();
  editor.previews()[0].props.onFrameRatioChange(3 / 4);
  editor.render();
  editor.find(node => node.type === "input" && node.props.max === "4").props.onChange({ target: { value: "2" } });
  editor.render();
  const frame = { setPointerCapture() {}, getBoundingClientRect: () => ({ width: 300, height: 400 }) };
  const handlers = editor.previews()[0].props.frameProps;
  handlers.onPointerDown({ isPrimary: true, button: 0, pointerId: 1, clientX: 0, clientY: 0, currentTarget: frame });
  handlers.onPointerMove({ pointerId: 1, clientX: 100, clientY: 50, currentTarget: frame });
  handlers.onPointerUp();
  editor.render();
  const selected = editor.previews()[0].props.crop;
  assert.ok(Math.abs(selected.x - 1062.5) < 1e-8);
  assert.ok(Math.abs(selected.y - 562.5) < 1e-8);
  assert.equal(selected.width, 1125);
  assert.equal(selected.height, 1500);
  editor.find(node => node.type === "button" && node.props.children === "Use 1 image").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(editor.exported(), selected);
  assert.equal(editor.saved()[0].file.type, "image/webp");
});

test("desktop and mobile placement changes keep zoom and share the saved crop across all screen previews", async () => {
  const editor = editorHarness("homepage");
  await editor.ready();
  editor.previews()[0].props.onFrameRatioChange(1.4);
  editor.render();
  editor.find(node => node.type === "input" && node.props.max === "4").props.onChange({ target: { value: "2" } });
  editor.render();
  editor.find(node => node.type === "button" && node.props.children === "Mobile").props.onClick();
  editor.render();
  assert.equal(editor.previews()[0].props.viewportWidth, 390);
  editor.previews()[0].props.onFrameRatioChange(1);
  editor.render();
  const previews = editor.previews();
  const selected = previews[0].props.crop;
  assert.equal(selected.y, 0);
  assert.equal(selected.width, 1500);
  assert.equal(selected.height, 1500);
  assert.equal(previews.length, 4);
  for (const item of previews) assert.deepEqual(item.props.crop, selected);
  editor.find(node => node.type === "button" && node.props.children === "Use 1 image").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(editor.exported(), selected);
});

for (const target of ["product", "homepage"]) {
  test(`${target} zoom-out and Fit whole image keep the padded preview and saved crop consistent`, async () => {
    const editor = editorHarness(target);
    await editor.ready();
    editor.previews()[0].props.onFrameRatioChange(3 / 4);
    editor.render();
    editor.find(node => node.type === "button" && node.props.children === "Zoom out −").props.onClick();
    editor.render();
    const zoom = editor.find(node => node.type === "input" && node.props["aria-label"] === "Image zoom");
    assert.equal(zoom.props.value, .9);
    assert.ok(zoom.props.min < 1);
    assert.ok(editor.previews()[0].props.crop.height > 3000);
    editor.find(node => node.type === "button" && node.props.children === "Fit whole image").props.onClick();
    editor.render();
    const selected = editor.previews()[0].props.crop;
    assert.ok(selected.x <= 0 && selected.y <= 0);
    assert.ok(selected.x + selected.width >= 4000);
    assert.ok(selected.y + selected.height >= 3000);
    editor.find(node => node.type === "input" && node.props.type === "color").props.onChange({ target: { value: "#e0c9a0" } });
    editor.render();
    for (const item of editor.previews()) {
      assert.equal(item.props.background, "#e0c9a0");
      assert.deepEqual(item.props.crop, selected);
    }
    editor.find(node => node.type === "button" && node.props.children === "Use 1 image").props.onClick();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(editor.exported(), selected);
    assert.equal(editor.exportedSettings().background, "#e0c9a0");
    assert.equal(editor.saved()[0].file.type, "image/webp");
  });
}

test("a zoomed-out image can be dragged within its background space", async () => {
  const editor = editorHarness("product");
  await editor.ready();
  editor.previews()[0].props.onFrameRatioChange(3 / 4);
  editor.render();
  editor.find(node => node.type === "input" && node.props["aria-label"] === "Image zoom").props.onChange({ target: { value: ".5" } });
  editor.render();
  const before = editor.previews()[0].props.crop;
  const frame = { setPointerCapture() {}, getBoundingClientRect: () => ({ width: 300, height: 400 }) };
  const handlers = editor.previews()[0].props.frameProps;
  handlers.onPointerDown({ isPrimary: true, button: 0, pointerId: 1, clientX: 0, clientY: 0, currentTarget: frame });
  handlers.onPointerMove({ pointerId: 1, clientX: 10, clientY: 20, currentTarget: frame });
  handlers.onPointerUp();
  editor.render();
  const after = editor.previews()[0].props.crop;
  assert.ok(after.x < before.x && after.y < before.y);
  assert.equal(after.width, before.width);
  assert.equal(after.height, before.height);
});

test("changing the preview frame keeps extreme zoom-out values inside the new slider limits", async () => {
  const editor = editorHarness("homepage", { naturalWidth: 100, naturalHeight: 2000 });
  await editor.ready();
  editor.previews()[0].props.onFrameRatioChange(2);
  editor.render();
  editor.find(node => node.type === "button" && node.props.children === "Fit whole image").props.onClick();
  editor.render();
  assert.equal(editor.find(node => node.type === "input" && node.props["aria-label"] === "Image zoom").props.value, .025);
  editor.previews()[0].props.onFrameRatioChange(.5);
  editor.render();
  const zoom = editor.find(node => node.type === "input" && node.props["aria-label"] === "Image zoom");
  assert.equal(zoom.props.value, .1);
  assert.equal(zoom.props.min, .1);
  assert.equal(editor.find(node => node.type === "button" && node.props.children === "Zoom out −").props.disabled, true);
});
const cropApi = load("lib/image-crop.ts");
const { HeroLayout } = load("components/store/hero-layout.tsx", { "./hero-layout.module.css": {} });
const preview = load("components/store/image-placement-preview.tsx", {
  "@/lib/image-crop": cropApi,
  "./hero-layout": { HeroLayout },
  "./image-placement-preview.module.css": {},
  "./hero-slideshow.module.css": {},
});
const editorDependencies = {
  "@/lib/hero-image": load("lib/hero-image.ts"),
  "@/lib/image-crop": cropApi,
  "./image-placement-preview": preview,
  "./image-editor.module.css": {},
};
const { ImageEditor } = load("components/store/image-editor.tsx", editorDependencies);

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
