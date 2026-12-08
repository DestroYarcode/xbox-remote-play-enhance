"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const sandbox = { console };
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, "..", "extension", "layout.js"), "utf8"),
  sandbox,
);

const compute = sandbox.computeStreamLayout;
let failed = 0;

function assert(cond, message) {
  if (!cond) {
    failed += 1;
    console.error("FAIL", message);
  }
}

function close(a, b, eps, message) {
  assert(Math.abs(a - b) <= eps, `${message}: ${a} != ${b}`);
}

const base = { left: 10, top: 20 };

// 16:9 Stream auf größerem 16:9-Fenster: hochskalieren, kein Beschnitt.
{
  const layout = compute({
    videoWidth: 1920,
    videoHeight: 1080,
    rect: { ...base, width: 2560, height: 1440 },
    objectFit: "contain",
    objectPosition: "50% 50%",
    dpr: 1,
  });
  assert(layout.mode === "upscale", "contain 1440p should upscale");
  close(layout.scale, 2560 / 1920, 0.001, "scale");
  assert(layout.canvasW === 2560 && layout.canvasH === 1440, "canvas size");
  assert(layout.viewX === 0 && layout.viewY === 0 && layout.viewW === 2560, "full view");
  close(layout.crop.u, 0, 1e-6, "crop u");
  close(layout.crop.w, 1, 1e-6, "crop w");
  assert(layout.x === 10 && layout.y === 20, "origin");
}

// Breiteres Fenster: Balken links/rechts, Bild 1:1 schärfen.
{
  const layout = compute({
    videoWidth: 1920,
    videoHeight: 1080,
    rect: { left: 0, top: 0, width: 2560, height: 1080 },
    objectFit: "contain",
    objectPosition: "50% 50%",
    dpr: 1,
  });
  assert(layout.mode === "sharpen", "letterbox should sharpen");
  assert(layout.viewW === 1920 && layout.viewH === 1080, "picture size");
  assert(layout.viewX === 320, "centered x");
  assert(layout.viewY === 0, "gl y");
}

// object-position links oben.
{
  const layout = compute({
    videoWidth: 1920,
    videoHeight: 1080,
    rect: { left: 0, top: 0, width: 2560, height: 1080 },
    objectFit: "contain",
    objectPosition: "0% 0%",
    dpr: 1,
  });
  assert(layout.viewX === 0, "left aligned");
}

// cover quadratisch: Seiten wegschneiden, GL-Ursprung bleibt unten.
{
  const layout = compute({
    videoWidth: 1920,
    videoHeight: 1080,
    rect: { left: 0, top: 0, width: 1000, height: 1000 },
    objectFit: "cover",
    objectPosition: "center center",
    dpr: 1,
  });
  close(layout.crop.w, 1080 / 1920, 1e-4, "cover width fraction");
  close(layout.crop.h, 1, 1e-4, "cover height fraction");
  close(layout.crop.u, (1 - 1080 / 1920) / 2, 1e-4, "cover x");
  close(layout.crop.v, 0, 1e-4, "cover gl y");
  assert(layout.mode === "downscale", "cover to smaller square downscales");
  assert(layout.viewW === 1000 && layout.viewH === 1000, "cover fills element");
}

// fill streckt auf das Element, ohne zu schneiden.
{
  const layout = compute({
    videoWidth: 1920,
    videoHeight: 1080,
    rect: { left: 0, top: 0, width: 800, height: 600 },
    objectFit: "fill",
    dpr: 1,
  });
  close(layout.crop.w, 1, 1e-6, "fill crop");
  assert(layout.viewW === 800 && layout.viewH === 600, "fill picture");
  assert(layout.mode === "downscale", "fill downscale");
}

// Retina verdoppelt die Bitmap.
{
  const layout = compute({
    videoWidth: 50,
    videoHeight: 50,
    rect: { left: 0, top: 0, width: 100, height: 100 },
    objectFit: "contain",
    dpr: 2,
  });
  assert(layout.canvasW === 200 && layout.viewW === 200, "dpr 2");
  assert(layout.mode === "upscale", "dpr upscale");
}

// Obergrenze der Kantenlänge senkt nur die Bitmap, nicht die CSS-Größe.
{
  const layout = compute({
    videoWidth: 100,
    videoHeight: 100,
    rect: { left: 0, top: 0, width: 2000, height: 1000 },
    objectFit: "fill",
    dpr: 2,
    maxEdge: 1000,
  });
  assert(layout.cssW === 2000, "css stays");
  assert(Math.max(layout.canvasW, layout.canvasH) === 1000, "capped edge");
}

// scale-down vergrößert ein kleineres Video nicht auf das Element.
{
  const layout = compute({
    videoWidth: 1920,
    videoHeight: 1080,
    rect: { left: 0, top: 0, width: 2000, height: 2000 },
    objectFit: "scale-down",
    objectPosition: "50% 50%",
    dpr: 1,
  });
  assert(layout.viewW === 1920 && layout.viewH === 1080, "intrinsic size");
  assert(layout.viewX === 40, "centered in element");
  assert(layout.mode === "sharpen", "no fake upscale");
}

// Balken oben und unten: GL-Viewport zählt von unten.
{
  const layout = compute({
    videoWidth: 1920,
    videoHeight: 1080,
    rect: { left: 0, top: 0, width: 1080, height: 1080 },
    objectFit: "contain",
    objectPosition: "50% 50%",
    dpr: 1,
  });
  assert(layout.viewW === 1080, "width fits");
  assert(layout.viewH < 1080, "height letterboxed");
  assert(layout.viewY > 0, "gl origin above bottom bar");
  assert(layout.viewY + layout.viewH < 1080, "top bar remains");
}

if (failed) {
  console.error(`${failed} assertion(s) failed`);
  process.exit(1);
}
console.log("layout ok");
