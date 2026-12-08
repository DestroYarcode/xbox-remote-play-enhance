// Reglerstände der Looks. 50 ist bei den meisten neutral, 0 ist aus.
(function (root) {
  "use strict";

  // id ist gleichzeitig der Übersetzungsschlüssel in i18n.js.
  const FIELDS = [
    { id: "brightness" },
    { id: "contrast" },
    { id: "gamma" },
    { id: "saturation" },
    { id: "vibrance" },
    { id: "temperature" },
    { id: "tint" },
    { id: "hue" },
    { id: "shadow" },
    { id: "highlight" },
    { id: "black" },
    { id: "white" },
    { id: "clarity" },
    { id: "sharpBoost" },
    { id: "vignette" },
    { id: "aa", type: "check" },
  ];

  const BASE = {
    brightness: 50,
    contrast: 33,
    gamma: 50,
    saturation: 50,
    vibrance: 0,
    temperature: 50,
    tint: 50,
    hue: 50,
    shadow: 0,
    highlight: 50,
    black: 50,
    white: 50,
    clarity: 0,
    sharpBoost: 0,
    vignette: 0,
    aa: false,
  };

  function preset(partial) {
    return Object.assign({}, BASE, partial);
  }

  const FACTORY = {
    neutral: preset({}),
    real: preset({ contrast: 49, vibrance: 28, shadow: 30 }),
    vivid: preset({ contrast: 60, vibrance: 48, shadow: 13, aa: true }),
    ultra: preset({ contrast: 51, vibrance: 34, shadow: 37, clarity: 32, aa: true, sharpBoost: 15 }),
    eigen: preset({ contrast: 49, vibrance: 28, shadow: 30 }),
  };

  function resolve(look, edits) {
    const base = FACTORY[look] || FACTORY.real;
    const over = edits && edits[look];
    return Object.assign({}, base, over || {});
  }

  function pct(value, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(100, Math.max(0, n));
  }

  function toGrade(sliders) {
    const p = (key) => pct(sliders[key], BASE[key]);
    return {
      brightness: (p("brightness") - 50) / 250,
      contrast: 0.7 + p("contrast") / 100 * 0.9,
      gamma: 0.6 + p("gamma") / 100 * 0.8,
      saturation: p("saturation") / 50,
      vibrance: p("vibrance") / 100,
      temperature: (p("temperature") - 50) / 50,
      tint: (p("tint") - 50) / 50,
      hue: (p("hue") - 50) / 50,
      shadow: p("shadow") / 100 * 0.15,
      highlight: (p("highlight") - 50) / 250,
      black: (p("black") - 50) / 250,
      white: (p("white") - 50) / 250,
      clarity: p("clarity") / 100 * 1.2,
      sharpBoost: p("sharpBoost") / 100 * 40,
      vignette: p("vignette") / 100 * 0.7,
      aa: !!sliders.aa,
    };
  }

  root.XBU_LOOKS = { FIELDS, BASE, FACTORY, resolve, toGrade, pct };
})(typeof globalThis !== "undefined" ? globalThis : this);
