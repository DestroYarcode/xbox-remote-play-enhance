"use strict";

const DEFAULTS = {
  enabled: true,
  sharpness: 62,
  denoise: true,
  compare: false,
  quality: "full",
  look: "real",
  motion: true,
  stream: "auto",
  lookEdits: {},
};

const power = document.getElementById("power");
const sharpness = document.getElementById("sharpness");
const sharpnessOut = document.getElementById("sharpness-out");
const denoise = document.getElementById("denoise");
const compare = document.getElementById("compare");
const quality = document.getElementById("quality");
const look = document.getElementById("look");
const motion = document.getElementById("motion");
const stream = document.getElementById("stream");
const langSelect = document.getElementById("lang");
const tune = document.getElementById("tune");
const reset = document.getElementById("reset");

let appliedLang = "";

function t(key) {
  return XBU_I18N.t(key);
}

function knownLook(value) {
  return value === "neutral" || value === "vivid" || value === "ultra" || value === "eigen" ? value : "real";
}

function currentTune(source) {
  return XBU_LOOKS.resolve(knownLook(source.look), source.lookEdits || {});
}

function syncLang(source) {
  const lang = XBU_I18N.resolveLang(source && source.lang);
  XBU_I18N.setLang(lang);
  if (appliedLang !== lang) {
    document.documentElement.lang = lang;
    XBU_I18N.apply(document);
    appliedLang = lang;
  }
  if (document.activeElement !== langSelect) langSelect.value = lang;
}

function buildTune() {
  tune.innerHTML = XBU_I18N.tuneMarkup(XBU_LOOKS.FIELDS);
  tune.querySelectorAll("[data-tune]").forEach((input) => {
    input.addEventListener(input.type === "checkbox" ? "change" : "input", () => {
      const id = input.dataset.tune;
      const value = input.type === "checkbox" ? input.checked : Number(input.value);
      const out = tune.querySelector(`[data-out="${id}"]`);
      if (out) out.textContent = String(input.value);
      const edits = Object.assign({}, cfg.lookEdits);
      const name = knownLook(cfg.look);
      edits[name] = Object.assign({}, edits[name], { [id]: value });
      save({ lookEdits: edits });
    });
  });
}

function paintTune(values) {
  const active = document.activeElement;
  tune.querySelectorAll("[data-tune]").forEach((input) => {
    const id = input.dataset.tune;
    if (input.type === "checkbox") {
      input.checked = !!values[id];
      return;
    }
    if (active !== input) input.value = String(Math.round(Number(values[id])));
    const out = tune.querySelector(`[data-out="${id}"]`);
    if (out) out.textContent = input.value;
  });
}

function paint(source) {
  syncLang(source);
  const on = source.enabled !== false;
  power.textContent = on ? t("powerOn") : t("powerOff");
  power.classList.toggle("on", on);
  sharpness.value = String(source.sharpness);
  sharpnessOut.textContent = String(source.sharpness);
  denoise.checked = source.denoise !== false;
  compare.checked = !!source.compare;
  quality.value = source.quality === "light" ? "light" : "full";
  look.value = knownLook(source.look);
  motion.checked = source.motion !== false;
  stream.value = source.stream === "1080p" || source.stream === "auto" ? source.stream : "hq";
  paintTune(currentTune(source));
}

let cfg = { ...DEFAULTS };

function hasStorage() {
  return typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;
}

buildTune();
paint(cfg);

if (hasStorage()) {
  chrome.storage.local.get({ ...DEFAULTS, lang: "" }, (stored) => {
    cfg = { ...DEFAULTS, ...stored };
    cfg.lang = XBU_I18N.resolveLang(stored.lang);
    paint(cfg);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    Object.keys(changes).forEach((key) => {
      cfg[key] = changes[key].newValue;
    });
    if (Object.prototype.hasOwnProperty.call(changes, "lang")) {
      cfg.lang = XBU_I18N.resolveLang(changes.lang.newValue);
    }
    paint(cfg);
  });
}

function save(partial) {
  Object.assign(cfg, partial);
  if (!hasStorage()) {
    paint(cfg);
    return;
  }
  chrome.storage.local.set(partial);
}

power.addEventListener("click", () => {
  save({ enabled: cfg.enabled === false });
});

sharpness.addEventListener("input", () => {
  sharpnessOut.textContent = sharpness.value;
  save({ sharpness: Number(sharpness.value) });
});

denoise.addEventListener("change", () => {
  save({ denoise: denoise.checked });
});

compare.addEventListener("change", () => {
  save({ compare: compare.checked });
});

quality.addEventListener("change", () => {
  save({ quality: quality.value });
});

look.addEventListener("change", () => {
  save({ look: look.value });
});

motion.addEventListener("change", () => {
  save({ motion: motion.checked });
});

stream.addEventListener("change", () => {
  save({ stream: stream.value });
});

langSelect.addEventListener("change", () => {
  save({ lang: langSelect.value === "en" ? "en" : "de" });
});

reset.addEventListener("click", () => {
  const edits = Object.assign({}, cfg.lookEdits);
  delete edits[knownLook(cfg.look)];
  save({ lookEdits: edits });
});
