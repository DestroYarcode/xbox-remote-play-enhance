// Läuft in der Seite, bevor sie ihre Verbindung aufbaut.
// Fordert das höhere Remote-Play-Profil an, das Xbox schon an Fernseher liefert.
(function () {
  "use strict";

  if (window.__xbuStreamQuality) return;
  window.__xbuStreamQuality = true;

  const OS_NAME = { hq: "tizen", "1080p": "windows" };

  function selected() {
    try {
      return localStorage.getItem("xbu.streamQuality") || "auto";
    } catch (err) {
      return "hq";
    }
  }

  function isHomeStream(url) {
    return url.includes("/sessions/home") || url.includes("xhome.");
  }

  function withQuality(headers) {
    const osName = OS_NAME[selected()];
    if (!osName) return headers;
    const next = new Headers(headers);
    let info = {};
    try {
      info = JSON.parse(next.get("x-ms-device-info") || "{}");
    } catch (err) {
      info = {};
    }
    if (!info || typeof info !== "object") info = {};
    info.dev = info.dev || {};
    info.dev.os = Object.assign({ platform: "desktop" }, info.dev.os, { name: osName });
    next.set("x-ms-device-info", JSON.stringify(info));
    return next;
  }

  const nativeFetch = window.fetch;
  if (typeof nativeFetch === "function") {
    window.fetch = function (input, init) {
      try {
        const request = new Request(input, init);
        if (isHomeStream(request.url) && OS_NAME[selected()]) {
          return nativeFetch.call(this, new Request(request, { headers: withQuality(request.headers) }));
        }
        return nativeFetch.call(this, request);
      } catch (err) {
        return nativeFetch.apply(this, arguments);
      }
    };
  }

  const nativeOpen = XMLHttpRequest.prototype.open;
  const nativeSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__xbuUrl = String(url || "");
    return nativeOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    if (String(name).toLowerCase() === "x-ms-device-info" && isHomeStream(this.__xbuUrl || "") && OS_NAME[selected()]) {
      try {
        const info = JSON.parse(value);
        info.dev = info.dev || {};
        info.dev.os = Object.assign({ platform: "desktop" }, info.dev.os, { name: OS_NAME[selected()] });
        value = JSON.stringify(info);
      } catch (err) {
        /* Originalwert behalten */
      }
    }
    return nativeSetHeader.call(this, name, value);
  };

  const NativePeer = window.RTCPeerConnection;
  if (typeof NativePeer === "function") {
    function WrappedPeer(config) {
      const peer = Reflect.construct(NativePeer, arguments, new.target || WrappedPeer);
      window.__xbuPeer = peer;
      return peer;
    }
    Object.setPrototypeOf(WrappedPeer, NativePeer);
    WrappedPeer.prototype = NativePeer.prototype;
    window.RTCPeerConnection = WrappedPeer;
  }

  let lastBytes = 0;
  let lastTime = 0;
  setInterval(async () => {
    const peer = window.__xbuPeer;
    if (!peer || peer.connectionState === "closed") return;
    try {
      const report = await peer.getStats();
      let video = null;
      report.forEach((row) => {
        if (row.type === "inbound-rtp" && row.kind === "video" && !row.ssrc) return;
        if (row.type === "inbound-rtp" && row.kind === "video") video = row;
      });
      if (!video) return;
      const now = performance.now();
      let mbps = null;
      if (lastTime && video.bytesReceived >= lastBytes) {
        mbps = ((video.bytesReceived - lastBytes) * 8) / (now - lastTime) / 1000;
      }
      lastBytes = video.bytesReceived || 0;
      lastTime = now;
      document.documentElement.dataset.xbuNet = JSON.stringify({
        w: video.frameWidth || 0,
        h: video.frameHeight || 0,
        fps: video.framesPerSecond || 0,
        mbps: mbps === null ? null : Math.round(mbps * 10) / 10,
      });
    } catch (err) {
      /* Statistik ist optional */
    }
  }, 1000);
})();
