/**
 * ASCII Portrait Renderer
 * Maps pixel luminance to brightness-ordered characters on HTML5 Canvas
 * with subtle late-night shimmer and gentle cursor illumination.
 */
(function (global) {
  class AsciiRenderer {
    constructor(config) {
      this.config = config;
      this.cells = [];
      this.width = 0;
      this.height = 0;
      this.cellSize = Math.max(4, config.asciiResolution || 6);
      // Reverse charset so index 0 = darkest (' ') and last = brightest ('@')
      const raw = config.asciiCharset || "@#$%*+=-:. ";
      this.ramp = raw.split("").reverse().join("");
    }

    build(imageData, width, height) {
      this.width = width;
      this.height = height;
      this.cells = [];

      const step = this.cellSize;
      const data = imageData.data;
      const rampLen = this.ramp.length;

      for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
          const idx = (Math.floor(y) * width + Math.floor(x)) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];

          if (a < 20) continue;

          // Perceived luminance (Rec. 709)
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          if (lum < 10) continue;

          const charIdx = Math.min(
            rampLen - 1,
            Math.floor((lum / 255) * rampLen)
          );
          const ch = this.ramp[charIdx];
          if (ch === " ") continue;

          this.cells.push({
            x: x + step * 0.5,
            y: y + step * 0.5,
            char: ch,
            r,
            g,
            b,
            lum,
            phase: (x * 0.017 + y * 0.023) % (Math.PI * 2),
          });
        }
      }
    }

    render(ctx, time, mouse, alpha = 1) {
      if (!this.cells.length || alpha <= 0.01) return;

      ctx.save();
      ctx.globalAlpha = alpha;
      const fontSize = Math.max(6, Math.round(this.cellSize * 1.15));
      ctx.font = `400 ${fontSize}px "JetBrains Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const speed = this.config.animationSpeed || 1;
      const radius = this.config.mouseRadius || 95;
      const radiusSq = radius * radius;
      const hasMouse = mouse && mouse.active;

      for (let i = 0; i < this.cells.length; i++) {
        const c = this.cells[i];
        let drawX = c.x;
        let drawY = c.y;
        let boost = 1 + Math.sin(time * 1.4 * speed + c.phase) * 0.08;

        if (hasMouse) {
          const dx = c.x - mouse.x;
          const dy = c.y - mouse.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < radiusSq && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const falloff = 1 - dist / radius;
            const push = falloff * 5.5;
            drawX += (dx / dist) * push;
            drawY += (dy / dist) * push;
            boost += falloff * 0.45;
          }
        }

        const r = Math.min(255, Math.round(c.r * boost));
        const g = Math.min(255, Math.round(c.g * boost));
        const b = Math.min(255, Math.round(c.b * boost));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillText(c.char, drawX, drawY);
      }

      ctx.restore();
    }
  }

  global.AsciiRenderer = AsciiRenderer;
})(window);
