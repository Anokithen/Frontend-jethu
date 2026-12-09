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
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  vm.runInNewContext(source, {
    exports, File, Blob, URL, Error, AbortController,
    require: name => dependencies[name] ?? (name.endsWith(".module.css") ? {} : require(name)),
    document: { activeElement: null, body: { style: { overflow: "" } } }, HTMLElement: class {},
  });
  return exports;
}
const catalog = load("lib/catalog.ts");
const crop = load("lib/image-crop.ts");
const Image = props => React.createElement("img", props);
const Editor = () => null;
const photos = ["Front", "Back", "Left side", "Right side"].map((label, position) => ({ label, url: `https://res.cloudinary.com/test/view-${position}.webp` }));
const product = { name: "Linen shirt", image: photos[0].url, images: photos };

// Drive the real component handlers and effects without browser/network services.
function mount(file, name, props, dependencies = {}) {
  const hooks = [];
  let cursor = 0;
  let effects = [];
  let tree;
  const react = {
    useState(initial) {
      const state = hooks[cursor++] ??= { value: typeof initial === "function" ? initial() : initial };
      return [state.value, next => { state.value = typeof next === "function" ? next(state.value) : next; }];
    },
    useRef(initial) { return hooks[cursor++] ??= { current: initial }; },
    useId() { return (hooks[cursor++] ??= { value: "product-gallery-test" }).value; },
    useEffect(effect, deps) {
      const slot = cursor++;
      const previous = hooks[slot];
      if (!previous || deps.some((value, index) => value !== previous.deps[index])) {
        const state = hooks[slot] = { deps };
        effects.push(() => { previous?.cleanup?.(); state.cleanup = effect(); });
      }
    },
  };
  const Component = load(file, { react, "@/lib/catalog": catalog, "@/lib/image-crop": crop, "./store-image": { StoreImage: Image }, "next/dynamic": () => Editor, ...dependencies })[name];
  function nodes(node) {
    if (!node || typeof node !== "object") return [];
    if (Array.isArray(node)) return node.flatMap(nodes);
    return [node, ...nodes(node.props?.children)];
  }
  function render() { cursor = 0; effects = []; tree = Component(props); effects.forEach(effect => effect()); }
  render();
  return {
    props, render,
    find: predicate => nodes(tree).find(predicate),
    all: predicate => nodes(tree).filter(predicate),
    async settle() { await new Promise(resolve => setImmediate(resolve)); render(); },
    dispose() { hooks.forEach(hook => hook?.cleanup?.()); },
  };
}
function uploadField(upload, initial = []) {
  let busy = false;
  const props = {
    value: initial, disabled: false, draftUrl: "",
    onChange: images => { props.value = images; },
    onDraftUrlChange: url => { props.draftUrl = url; },
    onBusyChange: value => { busy = value; },
  };
  return { ...mount("components/store/image-upload-field.tsx", "ImageUploadField", props, { "@/lib/auth": { uploadProductImage: upload } }), busy: () => busy };
}
const button = (component, label) => component.find(node => node.type === "button" && node.props.children === label);
const currentImage = gallery => gallery.find(node => node.type === Image && node.props.fetchPriority === "high");

test("legacy products keep their cover while new products expose all labelled views", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(catalog.getProductImages({ image: photos[0].url }))), [{ url: photos[0].url, label: "Product view" }]);
  assert.deepEqual(JSON.parse(JSON.stringify(catalog.getProductImages(product))), photos);
  const { ProductGallery } = load("components/store/product-gallery.tsx", { "@/lib/catalog": catalog, "./store-image": { StoreImage: Image } });
  const html = renderToStaticMarkup(React.createElement(ProductGallery, { product }));
  for (const view of ["Front", "Back", "Left side", "Right side"]) assert.ok(html.includes(view));
  assert.ok(html.includes("Linen shirt — Front"));
  assert.ok(html.includes('aria-pressed="true"'));
});

test("customers can choose thumbnails, use the keyboard, and browse every angle", () => {
  const gallery = mount("components/store/product-gallery.tsx", "ProductGallery", { product });
  assert.equal(currentImage(gallery).props.src, photos[0].url);
  gallery.find(node => node.props?.["aria-label"] === "Show back photo 2 of 4").props.onClick();
  gallery.render();
  assert.equal(currentImage(gallery).props.src, photos[1].url);
  gallery.find(node => node.props?.["aria-roledescription"] === "carousel").props.onKeyDown({ key: "ArrowRight", preventDefault() {} });
  gallery.render();
  assert.equal(currentImage(gallery).props.src, photos[2].url);
  gallery.find(node => node.props?.["aria-roledescription"] === "carousel").props.onKeyDown({ key: "End", preventDefault() {} });
  gallery.render();
  assert.equal(currentImage(gallery).props.src, photos[3].url);
  gallery.find(node => node.props?.["aria-label"] === "Next product photo").props.onClick();
  gallery.render();
  assert.equal(currentImage(gallery).props.src, photos[0].url);
  button(gallery, "Enlarge photo").props.onClick();
  gallery.render();
  assert.equal(gallery.find(node => node.type === "img").props.src, photos[0].url);
  button(gallery, "Close photos").props.onClick();
  gallery.render();
  assert.equal(gallery.find(node => node.type === "img"), undefined);
});

test("horizontal touch swipes change photos while vertical swipes preserve the selected view", () => {
  const gallery = mount("components/store/product-gallery.tsx", "ProductGallery", { product });
  let frame = gallery.find(node => node.props?.onPointerDown);
  frame.props.onPointerDown({ isPrimary: true, pointerType: "touch", pointerId: 1, clientX: 120, clientY: 100 });
  frame.props.onPointerUp({ pointerId: 1, clientX: 40, clientY: 105 });
  gallery.render();
  assert.equal(currentImage(gallery).props.src, photos[1].url);
  frame = gallery.find(node => node.props?.onPointerDown);
  frame.props.onPointerDown({ isPrimary: true, pointerType: "touch", pointerId: 1, clientX: 120, clientY: 100 });
  frame.props.onPointerUp({ pointerId: 1, clientX: 110, clientY: 200 });
  gallery.render();
  assert.equal(currentImage(gallery).props.src, photos[1].url);
});

test("a partial batch upload preserves successes and retries only the remaining photos", async () => {
  let failBack = true;
  const calls = [];
  const field = uploadField(async file => {
    calls.push(file.name);
    if (file.name === "back.webp" && failBack) throw new Error("Connection lost");
    return file.name === "front.webp" ? photos[0].url : photos[1].url;
  });
  const files = [new File(["front"], "front.webp", { type: "image/webp" }), new File(["back"], "back.webp", { type: "image/webp" })];
  const picker = field.find(node => node.type === "input" && node.props.type === "file");
  assert.equal(picker.props.multiple, true);
  picker.props.onChange({ currentTarget: { files, value: "selected" } });
  field.render();
  assert.equal(field.busy(), true);
  field.find(node => node.type === Editor).props.onSave(files.map((file, index) => ({ file, index })));
  await field.settle();
  assert.equal(field.props.value.length, 1);
  assert.equal(field.props.value[0].url, photos[0].url);
  assert.equal(field.busy(), true);
  assert.ok(button(field, "Retry remaining photo uploads"));
  failBack = false;
  button(field, "Retry remaining photo uploads").props.onClick();
  await field.settle();
  assert.deepEqual(Array.from(field.props.value, photo => photo.url), [photos[0].url, photos[1].url]);
  assert.deepEqual(calls, ["front.webp", "back.webp", "back.webp"]);
  assert.equal(field.busy(), false);
});

test("photo labels, cover selection, reordering and removal stay in one product gallery", () => {
  const field = uploadField(async () => assert.fail("This edit must not reupload photos."), [...photos]);
  field.find(node => node.props?.["aria-label"] === "View label for photo 2").props.onChange({ target: { value: "Back detail" } });
  field.render();
  assert.equal(field.props.value[1].label, "Back detail");
  field.all(node => node.type === "button" && node.props.children === "Use as cover")[1].props.onClick();
  field.render();
  assert.equal(field.props.value[0].url, photos[1].url);
  field.find(node => node.props?.["aria-label"] === "Move photo 1 later").props.onClick();
  field.render();
  assert.equal(field.props.value[0].url, photos[0].url);
  field.find(node => node.props?.["aria-label"] === "Remove photo 4").props.onClick();
  field.render();
  assert.equal(field.props.value.length, 3);
});

test("existing photo crops replace only that photo and preserve its view label", async () => {
  const field = uploadField(async () => "https://res.cloudinary.com/test/back-crop.webp", [...photos]);
  field.all(node => node.type === "button" && node.props.children === "View / crop")[1].props.onClick();
  field.render();
  const editor = field.find(node => node.type === Editor);
  assert.equal(editor.props.images.length, 1);
  assert.equal(editor.props.images[0].url, photos[1].url);
  editor.props.onSave([{ index: 0, file: new File(["crop"], "crop.webp", { type: "image/webp" }) }]);
  await field.settle();
  assert.equal(field.props.value.length, 4);
  assert.equal(field.props.value[0].url, photos[0].url);
  assert.equal(field.props.value[1].url, "https://res.cloudinary.com/test/back-crop.webp");
  assert.equal(field.props.value[1].label, "Back");
  assert.equal(field.props.value[2].url, photos[2].url);
});

test("the photo limit is enforced before cropping or uploading", () => {
  const field = uploadField(async () => assert.fail("An over-capacity gallery must not upload."), photos.slice(0, 1));
  const files = Array.from({ length: 10 }, (_, index) => new File(["image"], `${index}.png`, { type: "image/png" }));
  field.find(node => node.type === "input" && node.props.type === "file").props.onChange({ currentTarget: { files, value: "selected" } });
  field.render();
  assert.equal(field.find(node => node.type === Editor), undefined);
  assert.equal(field.props.value.length, 1);
  assert.equal(field.busy(), false);
});

test("photo URL drafts validate before adding without marking the gallery as uploading", () => {
  const field = uploadField(async () => assert.fail("Photo URLs do not upload a file."));
  const enter = value => {
    field.find(node => node.props?.["aria-label"] === "Additional product photo URL").props.onChange({ target: { value } });
    field.render();
  };
  enter("https:incomplete");
  assert.equal(field.busy(), false);
  button(field, "Add photo URL").props.onClick();
  field.render();
  assert.equal(field.props.value.length, 0);
  enter(photos[0].url);
  button(field, "Add photo URL").props.onClick();
  field.render();
  assert.equal(field.props.value[0].url, photos[0].url);
  assert.equal(field.busy(), false);
  enter(photos[0].url);
  button(field, "Add photo URL").props.onClick();
  field.render();
  assert.equal(field.props.value.length, 1);
  assert.equal(field.busy(), false);
  button(field, "Clear URL").props.onClick();
  field.render();
  assert.equal(field.busy(), false);
});

test("closing the product form aborts an active photo upload without changing the gallery", async () => {
  let signal;
  const field = uploadField((_file, requestSignal) => new Promise((_resolve, reject) => {
    signal = requestSignal;
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  }));
  const file = new File(["image"], "front.png", { type: "image/png" });
  field.find(node => node.type === "input" && node.props.type === "file").props.onChange({ currentTarget: { files: [file], value: "selected" } });
  field.render();
  field.find(node => node.type === Editor).props.onSave([{ index: 0, file }]);
  field.render();
  field.dispose();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(signal.aborted, true);
  assert.equal(field.props.value.length, 0);
  assert.equal(field.busy(), false);
});
