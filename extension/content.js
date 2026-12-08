(function () {
  "use strict";

  if (window.__xbuBoot) return;
  window.__xbuBoot = true;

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
    menuClosed: false,
    panelLeft: null,
    panelTop: null,
  };

  let cfg = { ...DEFAULTS };
  let active = null;
  let panel = null;
  let errorKey = "";
  let saveTimer = 0;
  let pending = {};

  function t(key) {
    return globalThis.XBU_I18N.t(key);
  }

  function knownLook(value) {
    return value === "neutral" || value === "vivid" || value === "ultra" || value === "eigen" ? value : "real";
  }

  function currentTune(source) {
    const lib = globalThis.XBU_LOOKS;
    if (!lib) return null;
    return lib.resolve(knownLook(source.look), source.lookEdits || {});
  }

  function buildTune(box) {
    const lib = globalThis.XBU_LOOKS;
    if (!box || !lib) return;
    box.innerHTML = globalThis.XBU_I18N.tuneMarkup(lib.FIELDS);
  }

  function paintTune(box, tune) {
    if (!box || !tune) return;
    const active = box.getRootNode().activeElement;
    box.querySelectorAll("[data-tune]").forEach((input) => {
      const id = input.dataset.tune;
      if (input.type === "checkbox") {
        input.checked = !!tune[id];
        return;
      }
      if (active !== input) input.value = String(Math.round(Number(tune[id])));
      const out = box.querySelector(`[data-out="${id}"]`);
      if (out) out.textContent = input.value;
    });
  }

  function bindTune(box, onValue) {
    box.querySelectorAll("[data-tune]").forEach((input) => {
      input.addEventListener(input.type === "checkbox" ? "change" : "input", () => {
        const value = input.type === "checkbox" ? input.checked : Number(input.value);
        const out = box.querySelector(`[data-out="${input.dataset.tune}"]`);
        if (out) out.textContent = String(input.value);
        onValue(input.dataset.tune, value);
      });
    });
  }

  function optionsFrom(source) {
    return {
      sharpness: source.sharpness,
      denoise: source.denoise !== false,
      compare: !!source.compare,
      quality: source.quality === "light" ? "light" : "full",
      look: knownLook(source.look),
      motion: source.motion !== false,
      tune: currentTune(source),
    };
  }

  function streamValue(value) {
    return value === "1080p" || value === "auto" ? value : "hq";
  }

  function publishStream() {
    try {
      localStorage.setItem("xbu.streamQuality", streamValue(cfg.stream));
    } catch (err) {
      /* Seite blockiert den Speicher */
    }
  }

  function readNet() {
    try {
      return JSON.parse(document.documentElement.dataset.xbuNet || "null");
    } catch (err) {
      return null;
    }
  }

  function persist(partial) {
    Object.assign(cfg, partial);
    Object.assign(pending, partial);
    if (active) {
      active.upscaler.setOptions(optionsFrom(cfg));
      if (Object.prototype.hasOwnProperty.call(partial, "enabled")) {
        active.upscaler.setEnabled(cfg.enabled !== false);
      }
    }
    updatePanel();
    publishStream();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const batch = pending;
      pending = {};
      try {
        chrome.storage.local.set(batch);
      } catch (err) {
        /* Erweiterung wurde neu geladen */
      }
    }, 40);
  }

  function eachRoot(node, visit) {
    if (!node || !node.querySelectorAll) return;
    visit(node);
    node.querySelectorAll("*").forEach((el) => {
      if (el.shadowRoot) eachRoot(el.shadowRoot, visit);
    });
  }

  function findStream() {
    const found = [];
    eachRoot(document, (root) => {
      root.querySelectorAll("video").forEach((video) => found.push(video));
    });
    let best = null;
    let bestArea = 0;
    found.forEach((video) => {
      const stream = video.srcObject;
      if (!(typeof MediaStream !== "undefined" && stream instanceof MediaStream)) return;
      if (video.videoWidth < 320 || video.videoHeight < 180) return;
      const live = stream.getVideoTracks().some((track) => track.readyState === "live");
      if (!live) return;
      const area = video.videoWidth * video.videoHeight;
      if (area > bestArea) {
        best = video;
        bestArea = area;
      }
    });
    return best;
  }

  function modeLabel(mode) {
    if (mode === "upscale") return t("modeUpscale");
    if (mode === "sharpen") return t("modeSharpen");
    if (mode === "downscale") return t("modeFit");
    return "";
  }

  function statsLine() {
    if (errorKey) return t(errorKey);
    const stats = active ? active.upscaler.getStats() : null;
    if (!cfg.enabled) return t("offVisible");
    if (!stats || !stats.enabled || !stats.inW) return t("waiting");
    const scale = (Math.round(stats.scale * 100) / 100).toFixed(2);
    let line = stats.inW + "×" + stats.inH + " → " + stats.outW + "×" + stats.outH
      + " · " + scale + "× · " + modeLabel(stats.mode);
    if (stats.fps) line += " · " + Math.round(stats.fps) + " fps";
    const net = readNet();
    if (net && net.mbps) line += " · " + net.mbps.toFixed(1) + " Mb/s";
    if ((stats.ms && stats.ms > 14) || (stats.fps && stats.fps < 35)) {
      line += " · " + t("heavy");
    }
    return line;
  }

  function updatePanel() {
    if (!panel) return;
    const lang = globalThis.XBU_I18N.resolveLang(cfg.lang);
    globalThis.XBU_I18N.setLang(lang);
    if (panel.appliedLang !== lang) {
      globalThis.XBU_I18N.apply(panel.host.shadowRoot);
      panel.appliedLang = lang;
    }
    if (panel.host.shadowRoot.activeElement !== panel.lang) panel.lang.value = lang;
    panel.power.textContent = cfg.enabled ? t("powerOn") : t("powerOff");
    panel.power.setAttribute("aria-pressed", cfg.enabled ? "true" : "false");
    panel.power.classList.toggle("on", !!cfg.enabled);
    panel.sharpness.value = String(cfg.sharpness);
    panel.sharpnessOut.textContent = String(cfg.sharpness);
    panel.denoise.checked = cfg.denoise !== false;
    panel.compare.checked = !!cfg.compare;
    panel.quality.value = cfg.quality === "light" ? "light" : "full";
    panel.look.value = knownLook(cfg.look);
    paintTune(panel.tune, currentTune(cfg));
    panel.motion.checked = cfg.motion !== false;
    panel.stream.value = streamValue(cfg.stream);
    panel.root.hidden = !!cfg.menuClosed;
    panel.dot.classList.toggle("on", cfg.enabled !== false);
    panel.dot.textContent = cfg.menuClosed ? "\u203A" : "\u2039";
    panel.dot.title = cfg.menuClosed ? t("openPanel") : t("minimizePanel");
    panel.dot.setAttribute("aria-expanded", cfg.menuClosed ? "false" : "true");
    panel.stats.textContent = statsLine();
  }

  function buildPanel(layer) {
    const host = document.createElement("div");
    host.style.cssText = "position:absolute;inset:0;pointer-events:none;";
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        .panel {
          all: initial;
          position: absolute;
          left: 16px;
          bottom: 16px;
          width: 300px;
          box-sizing: border-box;
          padding: 10px 12px 12px;
          border-radius: 14px;
          background: rgba(12, 18, 14, 0.92);
          color: #f3f7f4;
          border: 1px solid rgba(140, 190, 150, 0.28);
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
          font: 13px/1.4 "Segoe UI", system-ui, sans-serif;
          pointer-events: auto;
          user-select: none;
        }
        .head { display: flex; align-items: center; gap: 8px; cursor: grab; }
        .name { font-weight: 650; letter-spacing: 0.01em; flex: 1; }
        button, select, input { font: inherit; color: inherit; }
        button {
          border: 0; border-radius: 999px; padding: 4px 10px; cursor: pointer;
          background: #2a3330; color: #d5e2da;
        }
        button.on { background: #107c10; color: white; }
        .fold { width: 28px; padding: 4px 0; }
        .body { margin-top: 10px; display: grid; gap: 8px; }
        .panel[hidden], .dot[hidden] { display: none !important; }
        .dot {
          all: initial;
          position: absolute;
          left: 0;
          top: 50%;
          width: 18px;
          height: 44px;
          margin: -22px 0 0;
          border: 0;
          border-radius: 0 10px 10px 0;
          padding: 0;
          background: rgba(12, 18, 14, 0.92);
          box-shadow: 0 0 0 1px rgba(140, 190, 150, 0.35);
          color: #e7f6ec;
          font: 18px/44px "Segoe UI", system-ui, sans-serif;
          text-align: center;
          cursor: pointer;
          pointer-events: auto;
        }
        .dot.on {
          background: #107c10;
          color: white;
        }
        label.row { display: flex; justify-content: space-between; color: #c5d5cb; }
        input[type="range"] { width: 100%; accent-color: #3ddc84; }
        label.check { display: flex; gap: 8px; align-items: center; color: #d5e2da; }
        select {
          width: 100%; background: #1b2420; border: 1px solid #31443a;
          border-radius: 8px; padding: 4px 6px;
        }
        .tune { display: grid; gap: 8px; max-height: 220px; overflow: auto; padding-right: 4px; }
        .reset { justify-self: start; }
        .stats { margin: 2px 0 0; color: #9aaba0; font-size: 12px; line-height: 1.35; }
        .hint { margin: 0; color: #73867c; font-size: 11px; }
      </style>
      <button class="dot" type="button" title="Panel einklappen" aria-expanded="true">‹</button>
      <div class="panel">
        <div class="head">
          <span class="name" data-i18n="panelName">Bild</span>
          <button class="power" type="button">An</button>
          <button class="fold" type="button" data-i18n="close" data-i18n-attr="title" title="Schließen">×</button>
        </div>
        <div class="body">
          <label class="row"><span data-i18n="sharpness">Schärfe</span> <span class="val">62</span></label>
          <input class="sharpness" type="range" min="0" max="100" value="62" />
          <label class="check"><input class="denoise" type="checkbox" checked /> <span data-i18n="denoise">Kompression glätten</span></label>
          <select class="look">
            <option value="real" data-i18n="panelLookReal">Look: realistischer</option>
            <option value="vivid" data-i18n="panelLookVivid">Look: kräftig, Kanten glatt</option>
            <option value="ultra" data-i18n="panelLookUltra">Test: ultra real</option>
            <option value="eigen" data-i18n="panelLookCustom">Look: eigen</option>
            <option value="neutral" data-i18n="panelLookNeutral">Look: nur scharf</option>
          </select>
          <div class="tune"></div>
          <button class="reset" type="button" data-i18n="reset">Diesen Look zurücksetzen</button>
          <label class="check"><input class="motion" type="checkbox" checked /> <span data-i18n="motion">Bewegung weicher</span></label>
          <select class="stream">
            <option value="auto" data-i18n="panelStreamAuto">Stream: automatisch</option>
            <option value="hq" data-i18n="panelStreamHq">Stream: 1080p HQ</option>
            <option value="1080p" data-i18n="panelStream1080">Stream: 1080p</option>
          </select>
          <label class="check"><input class="compare" type="checkbox" /> <span data-i18n="compare">Vergleich, links Original</span></label>
          <select class="quality">
            <option value="full" data-i18n="panelQualityFull">Leistung: voll, extra Filter</option>
            <option value="light" data-i18n="panelQualityLight">Leistung: leicht</option>
          </select>
          <label class="row"><span data-i18n="language">Sprache</span></label>
          <select class="lang">
            <option value="de">Deutsch</option>
            <option value="en">English</option>
          </select>
          <p class="stats"></p>
          <p class="hint" data-i18n="hint">Die Streamstufe gilt erst nach erneutem Verbinden. Strg+Umschalt+Y schaltet den Filter um.</p>
        </div>
      </div>
    `;
    const root = shadow.querySelector(".panel");
    panel = {
      host,
      root,
      power: shadow.querySelector(".power"),
      fold: shadow.querySelector(".fold"),
      dot: shadow.querySelector(".dot"),
      body: shadow.querySelector(".body"),
      sharpness: shadow.querySelector(".sharpness"),
      sharpnessOut: shadow.querySelector(".val"),
      denoise: shadow.querySelector(".denoise"),
      compare: shadow.querySelector(".compare"),
      quality: shadow.querySelector(".quality"),
      look: shadow.querySelector(".look"),
      tune: shadow.querySelector(".tune"),
      reset: shadow.querySelector(".reset"),
      motion: shadow.querySelector(".motion"),
      stream: shadow.querySelector(".stream"),
      lang: shadow.querySelector(".lang"),
      stats: shadow.querySelector(".stats"),
      appliedLang: "",
    };
    buildTune(panel.tune);

    const dot = shadow.querySelector(".dot");
    ["pointerdown", "pointerup", "pointermove", "mousedown", "mouseup", "click", "contextmenu", "keydown", "keyup"].forEach((type) => {
      root.addEventListener(type, (event) => event.stopPropagation());
      dot.addEventListener(type, (event) => event.stopPropagation());
    });
    root.addEventListener("wheel", (event) => {
      event.stopPropagation();
      if (!event.target.closest(".tune")) event.preventDefault();
    }, { passive: false });

    panel.power.addEventListener("click", () => persist({ enabled: !cfg.enabled }));
    panel.fold.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      persist({ menuClosed: true });
    });
    panel.dot.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      persist({ menuClosed: !cfg.menuClosed });
    });
    panel.sharpness.addEventListener("input", () => {
      persist({ sharpness: Number(panel.sharpness.value) });
    });
    panel.denoise.addEventListener("change", () => persist({ denoise: panel.denoise.checked }));
    panel.compare.addEventListener("change", () => persist({ compare: panel.compare.checked }));
    panel.quality.addEventListener("change", () => persist({ quality: panel.quality.value }));
    panel.look.addEventListener("change", () => persist({ look: panel.look.value }));
    bindTune(panel.tune, (id, value) => {
      const edits = Object.assign({}, cfg.lookEdits);
      const look = knownLook(cfg.look);
      edits[look] = Object.assign({}, edits[look], { [id]: value });
      persist({ lookEdits: edits });
    });
    panel.reset.addEventListener("click", () => {
      const edits = Object.assign({}, cfg.lookEdits);
      delete edits[knownLook(cfg.look)];
      persist({ lookEdits: edits });
    });
    panel.motion.addEventListener("change", () => persist({ motion: panel.motion.checked }));
    panel.stream.addEventListener("change", () => persist({ stream: panel.stream.value }));
    panel.lang.addEventListener("change", () => {
      persist({ lang: panel.lang.value === "en" ? "en" : "de" });
    });

    const head = shadow.querySelector(".head");
    let drag = null;
    head.addEventListener("pointerdown", (event) => {
      if (event.target.closest("button")) return;
      const rect = root.getBoundingClientRect();
      drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
      head.setPointerCapture(event.pointerId);
    });
    head.addEventListener("pointermove", (event) => {
      if (!drag) return;
      const left = Math.max(8, Math.min(window.innerWidth - root.offsetWidth - 8, event.clientX - drag.dx));
      const top = Math.max(8, Math.min(window.innerHeight - 48, event.clientY - drag.dy));
      root.style.left = left + "px";
      root.style.top = top + "px";
      root.style.bottom = "auto";
      root.style.right = "auto";
    });
    head.addEventListener("pointerup", () => {
      if (!drag) return;
      drag = null;
      persist({ panelLeft: root.offsetLeft, panelTop: root.offsetTop });
    });

    if (Number.isFinite(cfg.panelLeft) && Number.isFinite(cfg.panelTop)) {
      root.style.left = cfg.panelLeft + "px";
      root.style.top = cfg.panelTop + "px";
      root.style.bottom = "auto";
    }

    layer.appendChild(host);
    updatePanel();
  }

  function teardown() {
    if (!active) return;
    active.upscaler.destroy();
    active = null;
    panel = null;
    errorKey = "";
  }

  function attach(video) {
    const upscaler = new StreamUpscaler(video, {
      ...optionsFrom(cfg),
      onStats: () => updatePanel(),
      onError: () => {
        errorKey = "filterFailed";
        updatePanel();
      },
    });
    active = { video, upscaler };
    buildPanel(upscaler.layer);
    upscaler.setEnabled(cfg.enabled !== false);
    console.info("[Xbox Bild] Stream erkannt", video.videoWidth + "×" + video.videoHeight);
  }

  let queued = false;
  function scan() {
    const video = findStream();
    if (!video) {
      if (active && !active.video.isConnected) teardown();
      return;
    }
    if (active && active.video !== video) teardown();
    if (!active) attach(video);
  }

  function queueScan() {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      scan();
    }, 200);
  }

  function onStorage(changes, area) {
    if (area !== "local") return;
    Object.keys(changes).forEach((key) => {
      cfg[key] = changes[key].newValue;
    });
    if (active) {
      active.upscaler.setOptions(optionsFrom(cfg));
      if (Object.prototype.hasOwnProperty.call(changes, "enabled")) {
        active.upscaler.setEnabled(cfg.enabled !== false);
      }
    }
    publishStream();
    updatePanel();
  }

  try {
    chrome.storage.onChanged.addListener(onStorage);
    chrome.storage.local.get({ ...DEFAULTS, lang: "" }, (stored) => {
      if (chrome.runtime.lastError) return;
      cfg = { ...DEFAULTS, ...stored };
      cfg.lang = globalThis.XBU_I18N.resolveLang(stored.lang);
      globalThis.XBU_I18N.setLang(cfg.lang);
      publishStream();
      scan();
      setInterval(scan, 1000);
      new MutationObserver(queueScan).observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    });
  } catch (err) {
    console.warn("[Xbox Bild]", err);
  }
})();
