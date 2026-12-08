"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const context = { console };
context.globalThis = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, "extension", "i18n.js"), "utf8"), context);
vm.runInContext(fs.readFileSync(path.join(root, "extension", "looks.js"), "utf8"), context);

const i18n = context.XBU_I18N;
let failed = 0;

function assert(cond, message) {
  if (!cond) {
    failed += 1;
    console.error("FAIL", message);
  }
}

const deKeys = Object.keys(i18n.STRINGS.de).sort();
const enKeys = Object.keys(i18n.STRINGS.en).sort();
assert(deKeys.join("|") === enKeys.join("|"), "de and en keys differ");
deKeys.forEach((key) => {
  assert(i18n.STRINGS.de[key].length > 0, "empty de " + key);
  assert(i18n.STRINGS.en[key].length > 0, "empty en " + key);
});

i18n.setLang("en");
assert(i18n.t("powerOn") === "On", "english power");
assert(i18n.t("sharpness") === "Sharpness", "english sharpness");
i18n.setLang("de");
assert(i18n.t("powerOn") === "An", "german power");
assert(i18n.resolveLang("nope") === i18n.browserLang(), "unknown falls back");
assert(i18n.resolveLang("en") === "en", "keep english");

context.XBU_LOOKS.FIELDS.forEach((field) => {
  assert(i18n.STRINGS.de[field.id], "missing field " + field.id);
});

const markup = i18n.tuneMarkup(context.XBU_LOOKS.FIELDS);
context.XBU_LOOKS.FIELDS.forEach((field) => {
  assert(markup.includes(`data-i18n="${field.id}"`), "markup " + field.id);
});

function usedKeys(file) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  const found = new Set();
  for (const match of text.matchAll(/data-i18n="([^"]+)"/g)) found.add(match[1]);
  for (const match of text.matchAll(/\bt\("([^"]+)"\)/g)) found.add(match[1]);
  return found;
}

["extension/popup.html", "extension/popup.js", "extension/content.js", "extension/background.js"].forEach((file) => {
  usedKeys(file).forEach((key) => {
    assert(i18n.STRINGS.en[key], file + " missing key " + key);
  });
});

["en", "de"].forEach((lang) => {
  [path.join(root, "_locales", lang, "messages.json"), path.join(root, "extension", "_locales", lang, "messages.json")].forEach((file) => {
    const messages = JSON.parse(fs.readFileSync(file, "utf8"));
    ["extName", "extDescription", "toggleCommand"].forEach((key) => {
      assert(messages[key] && messages[key].message, file + " " + key);
    });
  });
});

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("i18n ok", deKeys.length, "keys");
