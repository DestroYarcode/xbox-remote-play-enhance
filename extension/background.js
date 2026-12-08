"use strict";

importScripts("i18n.js");

async function syncBadge() {
  const cur = await chrome.storage.local.get({ enabled: true, lang: "" });
  const on = cur.enabled !== false;
  XBU_I18N.setLang(cur.lang);
  await chrome.action.setBadgeText({ text: on ? XBU_I18N.t("badgeOn") : XBU_I18N.t("badgeOff") });
  await chrome.action.setBadgeBackgroundColor({ color: on ? "#107C10" : "#4a5560" });
  await chrome.action.setTitle({
    title: on ? XBU_I18N.t("titleOn") : XBU_I18N.t("titleOff"),
  });
}

chrome.runtime.onInstalled.addListener(() => {
  syncBadge();
});

chrome.runtime.onStartup.addListener(() => {
  syncBadge();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.enabled || changes.lang)) syncBadge();
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle") return;
  const cur = await chrome.storage.local.get({ enabled: true });
  const on = cur.enabled !== false;
  await chrome.storage.local.set({ enabled: !on });
});
