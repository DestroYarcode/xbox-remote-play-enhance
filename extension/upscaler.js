// Zeichnet ein Stream-Video über FSR 1 (EASU + RCAS) in ein Canvas,
// das genau über dem Video liegt. Eingaben gehen durch das Canvas hindurch.

(function (root) {
  "use strict";

  const computeStreamLayout = root.computeStreamLayout;
  const SHADERS = root.XBU_SHADERS;

  function stopsFromPercent(percent) {
    const t = Math.min(100, Math.max(0, Number(percent) || 0)) / 100;
    return (1 - t) * 2;
  }

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) || "Shader";
      gl.deleteShader(shader);
      throw new Error(log);
    }
    return shader;
  }

  function link(gl, vsSource, fsSource, uniforms) {
    const program = gl.createProgram();
    const vs = compile(gl, gl.VERTEX_SHADER, vsSource);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fsSource);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) || "Programm";
      gl.deleteProgram(program);
      throw new Error(log);
    }
    const locations = {};
    uniforms.forEach((name) => {
      locations[name] = gl.getUniformLocation(program, name);
    });
    return { program, locations };
  }

  function texParams(gl, linear) {
    const filter = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  class StreamUpscaler {
    constructor(video, options) {
      this.video = video;
      this.options = {
        sharpness: 62,
        denoise: true,
        compare: false,
        quality: "full",
        look: "real",
        motion: true,
        lowLatency: true,
        preserveDrawingBuffer: false,
        onStats: null,
        onError: null,
      };
      if (options) this.setOptions(options);

      this.enabled = false;
      this.failed = false;
      this.disposed = false;
      this.presented = false;
      this.gl = null;
      this.raf = 0;
      this.vfc = 0;
      this.watch = 0;
      this.lastDraw = 0;
      this.vidW = 0;
      this.vidH = 0;
      this.fboW = 0;
      this.fboH = 0;
      this.ms = 0;
      this.fps = 0;
      this.frames = 0;
      this.fpsStamp = 0;
      this.lastStatsAt = 0;
      this.lastMode = "";
      this.checksLeft = 4;
      this.stats = { attached: true, enabled: false };

      this.layer = document.createElement("div");
      this.layer.setAttribute("data-xbu-layer", "");
      this.layer.style.cssText = [
        "position:fixed",
        "inset:0",
        "z-index:2147483646",
        "pointer-events:none",
        "background:transparent",
        "display:block",
      ].join(";");

      this.canvas = document.createElement("canvas");
      this.canvas.setAttribute("aria-hidden", "true");
      this.canvas.style.cssText = [
        "position:fixed",
        "left:0",
        "top:0",
        "visibility:hidden",
        "pointer-events:none",
        "background:#000",
      ].join(";");
      this.layer.appendChild(this.canvas);
      this.placeLayer();

      this._onFullscreen = () => {
        try {
          if (this.enabled && this.gl && this.video.videoWidth) this.tick();
          else this.placeLayer();
        } catch (err) {
          if (!(err && err.skip)) this.fail(err);
        }
      };
      this._onResize = () => this._onFullscreen();
      document.addEventListener("fullscreenchange", this._onFullscreen);
      document.addEventListener("webkitfullscreenchange", this._onFullscreen);
      window.addEventListener("resize", this._onResize);

      this.frame = () => {
        this.raf = 0;
        if (!this.enabled || this.disposed) return;
        try {
          if (!this.video.isConnected) {
            this.destroy();
            return;
          }
          this.tick();
          this.lastDraw = performance.now();
        } catch (err) {
          if (!(err && err.skip)) {
            this.fail(err);
            return;
          }
        }
        this.schedule();
      };
    }

    schedule() {
      if (!this.enabled || this.disposed || this.raf || this.vfc) return;
      const video = this.video;
      if (video.requestVideoFrameCallback) {
        this.vfc = video.requestVideoFrameCallback(() => {
          this.vfc = 0;
          this.frame();
        });
      } else {
        this.raf = requestAnimationFrame(() => this.frame());
      }
      clearTimeout(this.watch);
      this.watch = setTimeout(() => {
        this.watch = 0;
        if (!this.enabled || this.disposed) return;
        if (performance.now() - this.lastDraw < 400) return;
        this.cancelFrameWait();
        this.frame();
      }, 450);
    }

    cancelFrameWait() {
      clearTimeout(this.watch);
      this.watch = 0;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
      if (this.vfc && this.video.cancelVideoFrameCallback) {
        this.video.cancelVideoFrameCallback(this.vfc);
      }
      this.vfc = 0;
    }

    setOptions(options) {
      if (!options) return;
      ["sharpness", "denoise", "compare", "quality", "look", "motion", "tune", "lowLatency", "preserveDrawingBuffer", "onStats", "onError"]
        .forEach((key) => {
          if (options[key] !== undefined) this.options[key] = options[key];
        });
    }

    setEnabled(on) {
      if (this.disposed || this.failed) return;
      const next = !!on;
      if (next === this.enabled) return;
      if (!next) {
        this.enabled = false;
        this.cancelFrameWait();
        this.restoreVideo();
        this.stats = { ...this.stats, enabled: false };
        return;
      }
      if (!this.gl && !this.initGl()) return;
      if (this.failed || !this.gl) return;
      this.enabled = true;
      this.schedule();
    }

    getStats() {
      return this.stats;
    }

    destroy() {
      if (this.disposed) return;
      this.disposed = true;
      this.enabled = false;
      this.cancelFrameWait();
      this.restoreVideo();
      document.removeEventListener("fullscreenchange", this._onFullscreen);
      document.removeEventListener("webkitfullscreenchange", this._onFullscreen);
      window.removeEventListener("resize", this._onResize);
      if (this.gl) {
        const lose = this.gl.getExtension("WEBGL_lose_context");
        if (lose) lose.loseContext();
      }
      this.layer.remove();
    }

    placeLayer() {
      const fs = document.fullscreenElement || document.webkitFullscreenElement;
      let target = document.documentElement;
      if (fs && fs.contains(this.video)) target = fs;
      else if (fs === this.video && this.video.parentElement) target = this.video.parentElement;
      if (this.layer.parentNode !== target) target.appendChild(this.layer);
    }

    initGl() {
      const gl = this.canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        desynchronized: !!this.options.lowLatency,
        powerPreference: "high-performance",
        preserveDrawingBuffer: !!this.options.preserveDrawingBuffer,
        failIfMajorPerformanceCaveat: false,
      });
      if (!gl) {
        this.fail(new Error("WebGL2 fehlt"));
        return false;
      }
      this.gl = gl;
      this.vao = gl.createVertexArray();
      this.frameTex = [gl.createTexture(), gl.createTexture()];
      this.texSize = [null, null];
      this.frameSlot = 0;
      this.hasPrev = false;
      this.videoTex = this.frameTex[0];
      this.prevTex = this.frameTex[1];
      const black = new Uint8Array([0, 0, 0, 255]);
      this.frameTex.forEach((tex) => {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, black);
        texParams(gl, true);
      });
      this.fbo = gl.createFramebuffer();
      this.fboTex = gl.createTexture();
      this.aaFbo = gl.createFramebuffer();
      this.aaTex = gl.createTexture();
      this.aaW = 0;
      this.aaH = 0;
      this.cleanFbo = gl.createFramebuffer();
      this.cleanTex = gl.createTexture();
      this.cleanW = 0;
      this.cleanH = 0;
      try {
        const names = ["iResolution", "uInputSize", "uOrigin", "uCrop", "iChannel0"];
        this.easu = link(gl, SHADERS.VERT, SHADERS.EASU, names);
        this.blit = link(gl, SHADERS.VERT, SHADERS.BLIT, ["iResolution", "uOrigin", "uCrop", "iChannel0"]);
        this.rcas = link(gl, SHADERS.VERT, SHADERS.RCAS, [
          "iResolution", "uOrigin", "uCrop", "sharpness", "denoise", "compare",
          "uBrightness", "uContrast", "uGamma", "uSaturation", "uVibrance", "uTemperature", "uTint", "uHue",
          "uShadow", "uHighlight", "uBlack", "uWhite", "uClarity", "uVignette", "uMotion", "uHasPrev",
          "iChannel0", "uSource", "uPrev",
        ]);
        this.fxaa = link(gl, SHADERS.VERT, SHADERS.FXAA, ["iChannel0", "iResolution", "uOrigin", "compare"]);
      } catch (err) {
        this.fail(err);
        return false;
      }
      try {
        this.clean = link(gl, SHADERS.VERT, SHADERS.CLEAN, ["iChannel0", "iResolution"]);
      } catch (err) {
        this.clean = null;
        console.warn("[Xbox Bild] Extra-Filter aus", err && err.message ? err.message : err);
      }
      this.canvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault();
        this.fail(new Error("Grafikkarte hat den Kontext verworfen"));
      });
      return true;
    }

    fail(err) {
      if (this.failed) return;
      this.failed = true;
      this.enabled = false;
      this.cancelFrameWait();
      this.restoreVideo();
      console.warn("[Xbox Bild]", err && err.message ? err.message : err);
      if (this.options.onError) this.options.onError(err);
    }

    restoreVideo() {
      if (!this.presented) {
        this.canvas.style.visibility = "hidden";
        return;
      }
      this.presented = false;
      this.canvas.style.visibility = "hidden";
      if (this._prevOpacity) {
        this.video.style.setProperty("opacity", this._prevOpacity, this._prevPriority || "");
      } else {
        this.video.style.removeProperty("opacity");
      }
    }

    present() {
      if (this.presented) return;
      this._prevOpacity = this.video.style.getPropertyValue("opacity");
      this._prevPriority = this.video.style.getPropertyPriority("opacity");
      this.video.style.setProperty("opacity", "0", "important");
      this.canvas.style.visibility = "visible";
      this.presented = true;
    }

    tick() {
      if (this.video.readyState < 2 || !this.video.videoWidth) return;
      const stream = this.video.srcObject;
      if (stream && typeof stream.getVideoTracks === "function") {
        const tracks = stream.getVideoTracks();
        if (tracks.length && tracks.every((track) => track.readyState === "ended")) return;
      }
      this.placeLayer();
      const info = this.layout();
      if (!info) {
        this.restoreVideo();
        return;
      }
      const started = performance.now();
      this.draw(info);
      this.ms = performance.now() - started;
      if (!this.presented) this.present();
      this.note(info);
    }

    layout() {
      const rect = this.video.getBoundingClientRect();
      const style = getComputedStyle(this.video);
      const light = this.options.quality === "light";
      const info = computeStreamLayout({
        videoWidth: this.video.videoWidth,
        videoHeight: this.video.videoHeight,
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        objectFit: style.objectFit,
        objectPosition: style.objectPosition,
        dpr: light ? 1 : Math.min(window.devicePixelRatio || 1, 3),
        maxEdge: light ? 2560 : 3840,
      });
      if (!info) return null;
      const canvas = this.canvas;
      canvas.style.left = info.x + "px";
      canvas.style.top = info.y + "px";
      canvas.style.width = info.cssW + "px";
      canvas.style.height = info.cssH + "px";
      if (canvas.width !== info.canvasW || canvas.height !== info.canvasH) {
        canvas.width = info.canvasW;
        canvas.height = info.canvasH;
      }
      return info;
    }

    draw(info) {
      const gl = this.gl;
      gl.bindVertexArray(this.vao);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.CULL_FACE);
      this.upload();

      const crop = info.crop;
      const full = Math.abs(crop.u) < 1e-4 && Math.abs(crop.v) < 1e-4
        && Math.abs(crop.w - 1) < 1e-4 && Math.abs(crop.h - 1) < 1e-4;
      const same = Math.abs(info.viewW - crop.pw) < 1.5 && Math.abs(info.viewH - crop.ph) < 1.5;
      const bars = info.viewX !== 0 || info.viewY !== 0
        || info.viewW !== info.canvasW || info.viewH !== info.canvasH;

      if (bars) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, info.canvasW, info.canvasH);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }

      let base = this.videoTex;
      if (this.clean && this.options.quality !== "light" && this.vidW > 0 && this.vidH > 0) {
        this.ensureClean(this.vidW, this.vidH);
        this.drawClean();
        base = this.cleanTex;
      }

      let source = base;
      if (info.mode === "upscale" || !same || !full) {
        this.ensureFbo(info.viewW, info.viewH);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.viewport(0, 0, info.viewW, info.viewH);
        if (info.mode === "upscale") this.drawEasu(info, base);
        else this.drawBlit(info, base);
        source = this.fboTex;
      }

      const grade = this.lookGrade();
      if (grade.aa) {
        this.ensureAa(info.viewW, info.viewH);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.aaFbo);
        gl.viewport(0, 0, info.viewW, info.viewH);
        this.drawRcas(info, source, 0, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(info.viewX, info.viewY, info.viewW, info.viewH);
        this.drawFxaa(info);
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(info.viewX, info.viewY, info.viewW, info.viewH);
        this.drawRcas(info, source, info.viewX, info.viewY);
      }

      if (this.checksLeft > 0) {
        this.checksLeft -= 1;
        const error = gl.getError();
        if (error !== gl.NO_ERROR) throw new Error("WebGL " + error);
      }
    }

    lookGrade() {
      const lib = globalThis.XBU_LOOKS;
      const sliders = this.options.tune || (lib ? lib.resolve(this.options.look, null) : null);
      if (!lib || !sliders) {
        return {
          brightness: 0, contrast: 1.14, gamma: 1, saturation: 1, vibrance: 0.28,
          temperature: 0, tint: 0, hue: 0, shadow: 0.045, highlight: 0, black: 0, white: 0,
          clarity: 0, vignette: 0, aa: false, sharpBoost: 0,
        };
      }
      return lib.toGrade(sliders);
    }

    upload() {
      const gl = this.gl;
      const w = this.video.videoWidth;
      const h = this.video.videoHeight;
      const index = this.frameSlot;
      const tex = this.frameTex[index];
      gl.bindTexture(gl.TEXTURE_2D, tex);
      const known = this.texSize[index];
      try {
        if (!known || known.w !== w || known.h !== h) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.video);
          texParams(gl, true);
          this.texSize[index] = { w, h };
        } else {
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.video);
        }
      } catch (err) {
        if (err && (err.name === "SecurityError" || err.code === 18)) {
          throw new Error("Der Stream lässt sich nicht auslesen.");
        }
        const skip = new Error("Frame übersprungen");
        skip.skip = true;
        throw skip;
      }
      this.videoTex = tex;
      this.prevTex = this.frameTex[1 - index];
      const prev = this.texSize[1 - index];
      this.hasPrev = !!(prev && prev.w === w && prev.h === h);
      this.vidW = w;
      this.vidH = h;
      this.frameSlot = 1 - index;
    }

    ensureFbo(w, h) {
      if (w === this.fboW && h === this.fboH) return;
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.fboTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      texParams(gl, false);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fboTex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error("Framebuffer " + status);
      this.fboW = w;
      this.fboH = h;
    }

    ensureClean(w, h) {
      if (w === this.cleanW && h === this.cleanH) return;
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.cleanTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      texParams(gl, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.cleanFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.cleanTex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error("Framebuffer " + status);
      this.cleanW = w;
      this.cleanH = h;
    }

    ensureAa(w, h) {
      if (w === this.aaW && h === this.aaH) return;
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.aaTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      texParams(gl, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.aaFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.aaTex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error("Framebuffer " + status);
      this.aaW = w;
      this.aaH = h;
    }

    drawClean() {
      const gl = this.gl;
      const loc = this.clean.locations;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.cleanFbo);
      gl.viewport(0, 0, this.cleanW, this.cleanH);
      gl.useProgram(this.clean.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
      gl.uniform1i(loc.iChannel0, 0);
      gl.uniform2f(loc.iResolution, this.cleanW, this.cleanH);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    drawEasu(info, source) {
      const gl = this.gl;
      const loc = this.easu.locations;
      gl.useProgram(this.easu.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, source);
      gl.uniform1i(loc.iChannel0, 0);
      gl.uniform2f(loc.iResolution, info.viewW, info.viewH);
      gl.uniform2f(loc.uInputSize, info.crop.pw, info.crop.ph);
      gl.uniform2f(loc.uOrigin, 0, 0);
      gl.uniform4f(loc.uCrop, info.crop.u, info.crop.v, info.crop.w, info.crop.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    drawBlit(info, source) {
      const gl = this.gl;
      const loc = this.blit.locations;
      gl.useProgram(this.blit.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, source);
      gl.uniform1i(loc.iChannel0, 0);
      gl.uniform2f(loc.iResolution, info.viewW, info.viewH);
      gl.uniform2f(loc.uOrigin, 0, 0);
      gl.uniform4f(loc.uCrop, info.crop.u, info.crop.v, info.crop.w, info.crop.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    drawRcas(info, source, originX, originY) {
      const gl = this.gl;
      const loc = this.rcas.locations;
      gl.useProgram(this.rcas.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, source);
      gl.uniform1i(loc.iChannel0, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
      gl.uniform1i(loc.uSource, 1);
      gl.uniform2f(loc.iResolution, info.viewW, info.viewH);
      gl.uniform2f(loc.uOrigin, originX, originY);
      gl.uniform4f(loc.uCrop, info.crop.u, info.crop.v, info.crop.w, info.crop.h);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.prevTex);
      gl.uniform1i(loc.uPrev, 2);
      const grade = this.lookGrade();
      const sharp = Math.min(100, Number(this.options.sharpness) + (grade.sharpBoost || 0));
      gl.uniform1f(loc.sharpness, stopsFromPercent(sharp));
      gl.uniform1f(loc.denoise, this.options.denoise ? 1 : 0);
      gl.uniform1f(loc.compare, this.options.compare ? 1 : 0);
      gl.uniform1f(loc.uBrightness, grade.brightness || 0);
      gl.uniform1f(loc.uContrast, grade.contrast);
      gl.uniform1f(loc.uGamma, grade.gamma || 1);
      gl.uniform1f(loc.uSaturation, grade.saturation == null ? 1 : grade.saturation);
      gl.uniform1f(loc.uVibrance, grade.vibrance || 0);
      gl.uniform1f(loc.uTemperature, grade.temperature || 0);
      gl.uniform1f(loc.uTint, grade.tint || 0);
      gl.uniform1f(loc.uHue, grade.hue || 0);
      gl.uniform1f(loc.uShadow, grade.shadow || 0);
      gl.uniform1f(loc.uHighlight, grade.highlight || 0);
      gl.uniform1f(loc.uBlack, grade.black || 0);
      gl.uniform1f(loc.uWhite, grade.white || 0);
      gl.uniform1f(loc.uClarity, grade.clarity || 0);
      gl.uniform1f(loc.uVignette, grade.vignette || 0);
      gl.uniform1f(loc.uMotion, this.options.motion ? 1 : 0);
      gl.uniform1f(loc.uHasPrev, this.hasPrev ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    drawFxaa(info) {
      const gl = this.gl;
      const loc = this.fxaa.locations;
      gl.useProgram(this.fxaa.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.aaTex);
      gl.uniform1i(loc.iChannel0, 0);
      gl.uniform2f(loc.iResolution, info.viewW, info.viewH);
      gl.uniform2f(loc.uOrigin, info.viewX, info.viewY);
      gl.uniform1f(loc.compare, this.options.compare ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    note(info) {
      const now = performance.now();
      if (!this.fpsStamp) this.fpsStamp = now;
      this.frames += 1;
      if (now - this.fpsStamp >= 500) {
        this.fps = (this.frames * 1000) / (now - this.fpsStamp);
        this.frames = 0;
        this.fpsStamp = now;
      }
      this.stats = {
        attached: true,
        enabled: true,
        inW: this.video.videoWidth,
        inH: this.video.videoHeight,
        outW: info.viewW,
        outH: info.viewH,
        mode: info.mode,
        scale: info.scale,
        ms: this.ms,
        fps: this.fps,
      };
      if (now - this.lastStatsAt > 250 || info.mode !== this.lastMode) {
        this.lastStatsAt = now;
        this.lastMode = info.mode;
        if (this.options.onStats) this.options.onStats(this.stats);
      }
    }
  }

  root.StreamUpscaler = StreamUpscaler;
  root.xbuStopsFromPercent = stopsFromPercent;
})(typeof globalThis !== "undefined" ? globalThis : this);
