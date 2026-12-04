import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = ts.transpileModule(readFileSync(new URL("../components/store/hero-slideshow.tsx", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;

function mount(images = ["first.jpg", "second.jpg", "third.jpg"], reduced = false) {
  const hooks = [], timers = new Map();
  let cursor, effects, tree, intersect, timerId = 0;
  const motion = Object.assign(new EventTarget(), { matches: reduced });
  const document = Object.assign(new EventTarget(), { hidden: false });
  const intro = { visible: false };
  const react = {
    useState(initial) {
      const state = hooks[cursor++] ??= { value: typeof initial === "function" ? initial() : initial };
      return [state.value, next => { state.value = typeof next === "function" ? next(state.value) : next; }];
    },
    useRef(initial) { return hooks[cursor++] ??= { current: initial }; },
    useEffect(effect, deps) {
      const slot = cursor++, previous = hooks[slot];
      if (!previous || deps.some((value, index) => value !== previous.deps[index])) {
        const state = hooks[slot] = { deps };
        effects.push(() => { previous?.cleanup?.(); state.cleanup = effect(); });
      }
    },
  };
  const exports = {};
  const mocks = {
    react, "next/image": "img",
    "@tabler/icons-react": { IconChevronLeft: "left-icon", IconChevronRight: "right-icon" },
    "./brand-intro": { useBrandIntroVisible: () => intro.visible },
    "./store-context": { DEFAULT_HERO_IMAGE_URL: "default.jpg" },
    "./hero-slideshow.module.css": {},
  };
  vm.runInNewContext(source, {
    exports, require: name => mocks[name] ?? require(name), document,
    window: { matchMedia: () => motion },
    IntersectionObserver: class {
      constructor(callback) { intersect = visible => callback([{ isIntersecting: visible }]); }
      observe() {}
      disconnect() {}
    },
    setTimeout(callback, delay) { assert.equal(delay, 3000); timers.set(++timerId, callback); return timerId; },
    clearTimeout(id) { timers.delete(id); },
  });
  const nodes = node => !node || typeof node !== "object" ? [] : Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props?.children)];
  function render() { cursor = 0; effects = []; tree = exports.HeroSlideshow({ images }); effects.forEach(effect => effect()); }
  render();
  return {
    timers, motion, document, intro, render,
    current: () => nodes(tree).find(node => node.type === "img" && !node.props["aria-hidden"]).props,
    buttons: () => nodes(tree).filter(node => node.type === "button"),
    root: () => tree.props,
    click(label) { nodes(tree).find(node => node.props?.["aria-label"] === label).props.onClick(); render(); },
    load() { nodes(tree).find(node => node.type === "img" && !node.props["aria-hidden"]).props.onLoad(); render(); },
    visible(value) { intersect(value); render(); },
    advance() { const [id, callback] = timers.entries().next().value; timers.delete(id); callback(); render(); },
    dispose() { hooks.forEach(hook => hook?.cleanup?.()); },
  };
}

test("arrow-only buttons move backwards and forwards and wrap at both ends", () => {
  const app = mount();
  try {
    assert.deepEqual(app.buttons().map(button => button.props["aria-label"]), ["Previous image", "Next image"]);
    assert.ok(app.buttons().every(button => typeof button.props.children !== "string"));
    assert.equal(app.current().src, "first.jpg");
    app.click("Previous image");
    assert.equal(app.current().src, "third.jpg");
    app.click("Next image");
    assert.equal(app.current().src, "first.jpg");
    app.click("Next image");
    assert.equal(app.current().src, "second.jpg");
  } finally { app.dispose(); }
});

test("automatic switching waits for loading and visibility and stops for manual navigation", () => {
  const app = mount();
  try {
    app.visible(true);
    assert.equal(app.timers.size, 0);
    app.load();
    assert.equal(app.timers.size, 1);
    app.root().onMouseEnter(); app.render();
    assert.equal(app.timers.size, 0);
    app.root().onMouseLeave(); app.render();
    app.advance();
    assert.equal(app.current().src, "second.jpg");
    assert.equal(app.timers.size, 0);
    app.load();
    app.document.hidden = true;
    app.document.dispatchEvent(new Event("visibilitychange")); app.render();
    assert.equal(app.timers.size, 0);
    app.document.hidden = false;
    app.document.dispatchEvent(new Event("visibilitychange")); app.render();
    app.visible(false);
    assert.equal(app.timers.size, 0);
    app.visible(true);
    assert.equal(app.timers.size, 1);
    app.click("Next image"); app.load();
    assert.equal(app.timers.size, 0);
  } finally { app.dispose(); }
});

test("reduced motion, the brand intro and keyboard focus stop automatic switching", () => {
  const app = mount(undefined, true);
  try {
    app.visible(true); app.load();
    assert.equal(app.timers.size, 0);
    app.motion.matches = false;
    app.motion.dispatchEvent(new Event("change")); app.render();
    assert.equal(app.timers.size, 1);
    app.intro.visible = true; app.render();
    assert.equal(app.timers.size, 0);
    app.intro.visible = false; app.render();
    assert.equal(app.timers.size, 1);
    app.root().onFocusCapture(); app.render();
    assert.equal(app.timers.size, 0);
  } finally { app.dispose(); }
});

test("single-image and default-image heroes have no navigation controls or timer", () => {
  for (const images of [["only.jpg"], []]) {
    const app = mount(images);
    try {
      app.visible(true); app.load();
      assert.equal(app.buttons().length, 0);
      assert.equal(app.timers.size, 0);
      assert.equal(app.current().src, images[0] ?? "default.jpg");
    } finally { app.dispose(); }
  }
});
