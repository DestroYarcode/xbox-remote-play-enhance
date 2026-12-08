// Texte für Deutsch und Englisch. Die gewählte Sprache liegt in chrome.storage unter "lang".
// Ohne gespeicherte Wahl folgt die Oberfläche der Browsersprache.
(function (root) {
  "use strict";

  const STRINGS = {
    de: {
      extTitle: "Xbox Bildverbesserung",
      extShort: "Xbox Bild",
      language: "Sprache",
      powerOn: "An",
      powerOff: "Aus",
      sharpness: "Schärfe",
      denoise: "Kompression glätten",
      look: "Look",
      lookReal: "Realistischer",
      lookVivid: "Kräftig, mit Kantenglättung",
      lookUltra: "Test: ultra real",
      lookCustom: "Eigen",
      lookNeutral: "Nur scharf",
      reset: "Diesen Look zurücksetzen",
      motion: "Bewegung weicher",
      stream: "Stream von der Konsole",
      streamAuto: "Automatisch, Seite entscheidet",
      streamHq: "1080p HQ, nur wenn es bei 1080p hängen bleibt",
      stream1080: "1080p",
      compare: "Vergleich, links Original",
      quality: "Leistung",
      qualityFull: "Voll, extra Filter",
      qualityLight: "Leicht, weniger Last",
      note: "Automatisch lässt die Seite die höchste Stufe schicken. 1080p HQ nur wählen, wenn der Stream unter 1440p hängen bleibt. Danach neu verbinden. Strg+Umschalt+Y schaltet den Filter um.",
      panelName: "Bild",
      openPanel: "Bildverbesserung öffnen",
      minimizePanel: "Panel einklappen",
      close: "Schließen",
      panelLookReal: "Look: realistischer",
      panelLookVivid: "Look: kräftig, Kanten glatt",
      panelLookUltra: "Test: ultra real",
      panelLookCustom: "Look: eigen",
      panelLookNeutral: "Look: nur scharf",
      panelStreamAuto: "Stream: automatisch",
      panelStreamHq: "Stream: 1080p HQ",
      panelStream1080: "Stream: 1080p",
      panelQualityFull: "Leistung: voll, extra Filter",
      panelQualityLight: "Leistung: leicht",
      hint: "Die Streamstufe gilt erst nach erneutem Verbinden. Strg+Umschalt+Y schaltet den Filter um.",
      modeUpscale: "Hochskalieren",
      modeSharpen: "Nur Schärfe",
      modeFit: "Anpassen",
      offVisible: "Aus. Das Originalbild ist sichtbar.",
      waiting: "Warte auf das erste Bild…",
      heavy: "wird schwer, stell auf Leicht",
      filterFailed: "Filter startet nicht. Das Originalbild bleibt.",
      badgeOn: "AN",
      badgeOff: "AUS",
      titleOn: "Xbox Bildverbesserung ist an",
      titleOff: "Xbox Bildverbesserung ist aus",
      brightness: "Helligkeit",
      contrast: "Kontrast",
      gamma: "Gamma",
      saturation: "Sättigung",
      vibrance: "Lebendigkeit",
      temperature: "Wärme",
      tint: "Tönung",
      hue: "Farbton",
      shadow: "Schatten",
      highlight: "Lichter",
      black: "Tiefen",
      white: "Weiß",
      clarity: "Klarheit",
      sharpBoost: "Extra-Schärfe",
      vignette: "Vignette",
      aa: "Kanten glätten",
    },
    en: {
      extTitle: "Xbox Picture Enhance",
      extShort: "Xbox Picture",
      language: "Language",
      powerOn: "On",
      powerOff: "Off",
      sharpness: "Sharpness",
      denoise: "Smooth compression",
      look: "Look",
      lookReal: "More realistic",
      lookVivid: "Vivid, with edge smoothing",
      lookUltra: "Test: ultra real",
      lookCustom: "Custom",
      lookNeutral: "Sharp only",
      reset: "Reset this look",
      motion: "Softer motion",
      stream: "Console stream",
      streamAuto: "Automatic, page decides",
      streamHq: "1080p HQ, only if it stays stuck at 1080p",
      stream1080: "1080p",
      compare: "Compare, original on the left",
      quality: "Performance",
      qualityFull: "Full, extra filters",
      qualityLight: "Light, less load",
      note: "Automatic lets the page send the highest tier. Choose 1080p HQ only if the stream stays below 1440p. Reconnect afterwards. Ctrl+Shift+Y toggles the filter.",
      panelName: "Picture",
      openPanel: "Open picture enhancement",
      minimizePanel: "Collapse the panel",
      close: "Close",
      panelLookReal: "Look: more realistic",
      panelLookVivid: "Look: vivid, smooth edges",
      panelLookUltra: "Test: ultra real",
      panelLookCustom: "Look: custom",
      panelLookNeutral: "Look: sharp only",
      panelStreamAuto: "Stream: automatic",
      panelStreamHq: "Stream: 1080p HQ",
      panelStream1080: "Stream: 1080p",
      panelQualityFull: "Performance: full, extra filters",
      panelQualityLight: "Performance: light",
      hint: "The stream tier applies after you reconnect. Ctrl+Shift+Y toggles the filter.",
      modeUpscale: "Upscale",
      modeSharpen: "Sharpness only",
      modeFit: "Fit",
      offVisible: "Off. The original picture is visible.",
      waiting: "Waiting for the first frame…",
      heavy: "getting heavy, switch to Light",
      filterFailed: "Filter failed to start. The original picture stays.",
      badgeOn: "ON",
      badgeOff: "OFF",
      titleOn: "Xbox picture enhancement is on",
      titleOff: "Xbox picture enhancement is off",
      brightness: "Brightness",
      contrast: "Contrast",
      gamma: "Gamma",
      saturation: "Saturation",
      vibrance: "Vibrance",
      temperature: "Warmth",
      tint: "Tint",
      hue: "Hue",
      shadow: "Shadows",
      highlight: "Highlights",
      black: "Blacks",
      white: "Whites",
      clarity: "Clarity",
      sharpBoost: "Extra sharpness",
      vignette: "Vignette",
      aa: "Smooth edges",
    },
  };

  let current = browserLang();

  function browserLang() {
    try {
      const lang = (navigator.language || "en").toLowerCase();
      return lang.startsWith("de") ? "de" : "en";
    } catch (err) {
      return "en";
    }
  }

  function resolveLang(value) {
    return value === "de" || value === "en" ? value : browserLang();
  }

  function setLang(lang) {
    current = resolveLang(lang);
    return current;
  }

  function getLang() {
    return current;
  }

  function t(key) {
    const pack = STRINGS[current] || STRINGS.en;
    if (pack[key]) return pack[key];
    return STRINGS.en[key] || key;
  }

  function apply(rootNode) {
    if (!rootNode || !rootNode.querySelectorAll) return;
    rootNode.querySelectorAll("[data-i18n]").forEach((el) => {
      const value = t(el.getAttribute("data-i18n"));
      const attr = el.getAttribute("data-i18n-attr");
      if (attr) el.setAttribute(attr, value);
      else el.textContent = value;
    });
  }

  function tuneMarkup(fields) {
    return fields.map((field) => {
      if (field.type === "check") {
        return `<label class="check"><input data-tune="${field.id}" type="checkbox" /> <span data-i18n="${field.id}"></span></label>`;
      }
      return `<label class="row"><span data-i18n="${field.id}"></span> <span data-out="${field.id}">0</span></label><input data-tune="${field.id}" type="range" min="0" max="100" value="0" />`;
    }).join("");
  }

  root.XBU_I18N = {
    STRINGS,
    browserLang,
    resolveLang,
    setLang,
    getLang,
    t,
    apply,
    tuneMarkup,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
