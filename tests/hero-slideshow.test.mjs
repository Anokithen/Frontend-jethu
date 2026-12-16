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
const heroImages = {};
const videoUrl = "https://res.cloudinary.com/shop/video/upload/v123/homepage/clip.mp4";
vm.runInNewContext(ts.transpileModule(readFileSync(new URL("../lib/hero-image.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: heroImages });

function mount(images = ["first.jpg", "second.jpg", "third.jpg"], reduced = false) {
  const hooks = [], timers = new Map();
  let cursor, effects, tree, intersect, timerId = 0;
  const motion = Object.assign(new EventTarget(), { matches: reduced });
  const document = Object.assign(new EventTarget(), { hidden: false });
  const intro = { visible: false };
  const media = {
    paused: true, ended: false, plays: 0,
    play() { this.paused = false; this.plays++; return Promise.resolve(); },
    pause() { this.paused = true; },
  };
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
    "@tabler/icons-react": { IconChevronLeft: "left-icon", IconChevronRight: "right-icon", IconPlayerPlay: "play-icon", IconPlayerPause: "pause-icon" },
    "./brand-intro": { useBrandIntroVisible: () => intro.visible },
    "./store-context": { DEFAULT_HERO_IMAGE_URL: "default.jpg" },
    "@/lib/hero-image": heroImages,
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
    setTimeout(callback, delay) { assert.ok([0, 3000].includes(delay)); timers.set(++timerId, callback); return timerId; },
    clearTimeout(id) { timers.delete(id); },
  });
  const nodes = node => !node || typeof node !== "object" ? [] : Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props?.children)];
  const currentVideo = () => nodes(tree).find(node => node.type === "video")?.props;
  function render() {
    const previous = currentVideo();
    cursor = 0; effects = []; tree = exports.HeroSlideshow({ images });
    if (previous) previous.ref.current = null;
    const video = currentVideo();
    if (video) video.ref.current = media;
    effects.forEach(effect => effect());
  }
  render();
  return {
    timers, motion, document, intro, render, media,
    video: currentVideo,
    current: () => nodes(tree).find(node => node.type === "img" && !node.props["aria-hidden"]).props,
    buttons: () => nodes(tree).filter(node => node.type === "button"),
    backgrounds: () => nodes(tree).filter(node => node.type === "img" && node.props.alt === ""),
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

test("published photos use one border-trimmed image with top-aligned framing", () => {
  const original = "https://res.cloudinary.com/shop/image/upload/v123/homepage/photo.webp";
  const app = mount([original]);
  try {
    const expected = original.replace("/upload/", "/upload/e_trim:10/");
    assert.equal(app.current().src, expected);
    assert.equal(app.backgrounds().length, 0);
    assert.equal(app.current().style.objectPosition, "center top");
    app.current().onError(); app.render();
    assert.equal(app.current().src, original);
    assert.equal(app.backgrounds().length, 0);
  } finally { app.dispose(); }
});

test("external and already-transformed image URLs keep their original delivery settings", () => {
  for (const url of [
    "https://images.example.test/photo.jpg",
    "https://res.cloudinary.com/shop/image/upload/c_fill,w_800/v123/photo.webp",
    "https://res.cloudinary.com/shop/image/upload/s--signature--/v123/photo.webp",
  ]) assert.equal(heroImages.heroImageSource(url), url);
  const app = mount([]);
  try { assert.equal(app.backgrounds().length, 0); } finally { app.dispose(); }
});

test("horizontal swipes and keyboard arrows navigate while vertical gestures scroll", () => {
  const app = mount();
  try {
    const pointer = { pointerType: "touch", pointerId: 1, isPrimary: true, clientX: 150, clientY: 100, target: { closest: () => null } };
    app.root().onPointerDown(pointer);
    app.root().onPointerUp({ ...pointer, clientX: 90, clientY: 200 });
    app.render();
    assert.equal(app.current().src, "first.jpg");
    app.root().onPointerDown(pointer);
    app.root().onPointerUp({ ...pointer, clientX: 60 });
    app.render();
    assert.equal(app.current().src, "second.jpg");
    app.root().onKeyDown({ key: "ArrowLeft", preventDefault() {} });
    app.render();
    assert.equal(app.current().src, "first.jpg");
  } finally { app.dispose(); }
});

test("previously published editor crops also remove baked-in margins", () => {
  const src = "https://res.cloudinary.com/shop/image/upload/v123/homepage/photo.webp";
  const app = mount([src + "#jethu-editor-crop"]);
  try { assert.equal(app.current().src, src.replace("/upload/", "/upload/e_trim:10/")); } finally { app.dispose(); }
});

test("mixed slides load the video only when active and advance after it ends", () => {
  const app = mount(["first.jpg", videoUrl, "last.jpg"]);
  try {
    app.visible(true);
    app.load();
    assert.equal(app.video(), undefined);
    app.advance();
    assert.equal(app.video().src, videoUrl);
    assert.equal(app.video().poster, videoUrl.replace(/mp4$/, "jpg"));
    assert.equal(app.video().muted, true);
    assert.equal(app.video().playsInline, true);
    assert.equal(app.media.paused, false);
    assert.equal(app.timers.size, 0);
    app.visible(false);
    assert.equal(app.media.paused, true);
    app.visible(true);
    assert.equal(app.media.paused, false);
    app.media.ended = true;
    app.root().onMouseEnter();
    app.video().onEnded();
    app.render();
    assert.equal(app.timers.size, 0);
    app.root().onMouseLeave();
    app.render();
    app.advance();
    assert.equal(app.current().src, "last.jpg");
    assert.equal(app.video(), undefined);
  } finally { app.dispose(); }
});

test("a single video loops, respects reduced motion, and falls back on playback error", () => {
  const app = mount([videoUrl], true);
  try {
    app.visible(true);
    assert.equal(app.media.plays, 0);
    assert.equal(app.video().loop, true);
    app.click("Play video");
    assert.equal(app.media.paused, false);
    app.video().onPlay();
    app.render();
    app.click("Pause video");
    assert.equal(app.media.paused, true);
    app.video().onError();
    app.render();
    assert.equal(app.current().src, "default.jpg");
  } finally { app.dispose(); }
});
