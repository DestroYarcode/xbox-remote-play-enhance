// Reine Geometrie: wohin das Stream-Bild im Video-Element gezeichnet wird.
// Kein DOM, damit sich die Fälle (contain, cover, fill) testen lassen.

(function (root) {
  "use strict";

  function parseAxis(token, axis) {
    const keywords = axis === "x"
      ? { left: 0, center: 0.5, right: 1 }
      : { top: 0, center: 0.5, bottom: 1 };
    if (!token) return 0.5;
    if (Object.prototype.hasOwnProperty.call(keywords, token)) return keywords[token];
    if (token.endsWith("%")) {
      const value = parseFloat(token);
      return Number.isFinite(value) ? value / 100 : 0.5;
    }
    return 0.5;
  }

  function parseObjectPosition(value) {
    const parts = String(value || "50% 50%").trim().split(/\s+/);
    return [parseAxis(parts[0], "x"), parseAxis(parts[1] || parts[0], "y")];
  }

  function containBox(elW, elH, videoAspect, posX, posY) {
    const elAspect = elW / elH;
    let w;
    let h;
    if (videoAspect > elAspect) {
      w = elW;
      h = elW / videoAspect;
    } else {
      h = elH;
      w = elH * videoAspect;
    }
    return {
      x: (elW - w) * posX,
      y: (elH - h) * posY,
      w,
      h,
    };
  }

  function fullCrop(videoWidth, videoHeight) {
    return { u: 0, v: 0, w: 1, h: 1, pw: videoWidth, ph: videoHeight };
  }

  // CSS schneidet von oben. Die Textur liegt im GL mit y=0 unten.
  function glCrop(fx, fy, fw, fh, videoWidth, videoHeight) {
    return {
      u: fx,
      v: 1 - fy - fh,
      w: fw,
      h: fh,
      pw: videoWidth * fw,
      ph: videoHeight * fh,
    };
  }

  function coverCrop(elW, elH, videoWidth, videoHeight, posX, posY) {
    const scale = Math.max(elW / videoWidth, elH / videoHeight);
    const drawnW = videoWidth * scale;
    const drawnH = videoHeight * scale;
    const cropX = (drawnW - elW) * posX;
    const cropY = (drawnH - elH) * posY;
    return glCrop(
      cropX / drawnW,
      cropY / drawnH,
      elW / drawnW,
      elH / drawnH,
      videoWidth,
      videoHeight,
    );
  }

  function nonePlacement(elW, elH, videoWidth, videoHeight, posX, posY) {
    const x = (elW - videoWidth) * posX;
    const y = (elH - videoHeight) * posY;
    const left = Math.max(0, x);
    const top = Math.max(0, y);
    const right = Math.min(elW, x + videoWidth);
    const bottom = Math.min(elH, y + videoHeight);
    const visW = Math.max(1, right - left);
    const visH = Math.max(1, bottom - top);
    return {
      box: { x: left, y: top, w: visW, h: visH },
      crop: glCrop(
        (left - x) / videoWidth,
        (top - y) / videoHeight,
        visW / videoWidth,
        visH / videoHeight,
        videoWidth,
        videoHeight,
      ),
    };
  }

  function computeStreamLayout(spec) {
    const videoWidth = spec.videoWidth;
    const videoHeight = spec.videoHeight;
    const rect = spec.rect;
    if (!videoWidth || !videoHeight || !rect || rect.width < 2 || rect.height < 2) return null;

    const elW = rect.width;
    const elH = rect.height;
    const [posX, posY] = parseObjectPosition(spec.objectPosition);
    const fit = spec.objectFit || "fill";
    const videoAspect = videoWidth / videoHeight;

    let picture;
    let crop;

    if (fit === "cover") {
      picture = { x: 0, y: 0, w: elW, h: elH };
      crop = coverCrop(elW, elH, videoWidth, videoHeight, posX, posY);
    } else if (fit === "fill") {
      picture = { x: 0, y: 0, w: elW, h: elH };
      crop = fullCrop(videoWidth, videoHeight);
    } else if (fit === "none") {
      const placed = nonePlacement(elW, elH, videoWidth, videoHeight, posX, posY);
      picture = placed.box;
      crop = placed.crop;
    } else if (fit === "scale-down") {
      const contained = containBox(elW, elH, videoAspect, posX, posY);
      if (videoWidth <= contained.w + 0.5 && videoHeight <= contained.h + 0.5) {
        const placed = nonePlacement(elW, elH, videoWidth, videoHeight, posX, posY);
        picture = placed.box;
        crop = placed.crop;
      } else {
        picture = contained;
        crop = fullCrop(videoWidth, videoHeight);
      }
    } else {
      picture = containBox(elW, elH, videoAspect, posX, posY);
      crop = fullCrop(videoWidth, videoHeight);
    }

    if (picture.w < 1 || picture.h < 1) return null;

    const maxEdge = spec.maxEdge || 3840;
    let dpr = spec.dpr > 0 ? spec.dpr : 1;
    const longest = Math.max(elW, elH) * dpr;
    if (longest > maxEdge) dpr = maxEdge / Math.max(elW, elH);

    const canvasW = Math.max(1, Math.round(elW * dpr));
    const canvasH = Math.max(1, Math.round(elH * dpr));

    let viewX = Math.round(picture.x * dpr);
    let viewW = Math.max(1, Math.round(picture.w * dpr));
    let top = Math.round(picture.y * dpr);
    let viewH = Math.max(1, Math.round(picture.h * dpr));
    if (viewX < 0) viewX = 0;
    if (top < 0) top = 0;
    if (viewX + viewW > canvasW) viewW = Math.max(1, canvasW - viewX);
    if (top + viewH > canvasH) viewH = Math.max(1, canvasH - top);
    const viewY = canvasH - top - viewH;

    const scale = viewW / crop.pw;
    let mode = "sharpen";
    if (scale > 1.03) mode = "upscale";
    else if (scale < 0.97) mode = "downscale";

    return {
      x: rect.left,
      y: rect.top,
      cssW: elW,
      cssH: elH,
      canvasW,
      canvasH,
      viewX,
      viewY,
      viewW,
      viewH,
      crop,
      scale,
      mode,
      dpr,
    };
  }

  root.computeStreamLayout = computeStreamLayout;
})(typeof globalThis !== "undefined" ? globalThis : this);
