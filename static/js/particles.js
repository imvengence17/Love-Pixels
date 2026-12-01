/**
 * Particle Portrait Renderer
 * Samples portrait pixels into animated particles that coalesce during the
 * initial reveal, drift gently, and react smoothly to cursor movement.
 */
(function (global) {
  class ParticleRenderer {
    constructor(config) {
      this.config = config;
      this.particles = [];
      this.anchors = [];
      this.ambientDust = [];
      this.width = 0;
      this.height = 0;
    }

    _hexToRgb(hex) {
      const clean = (hex || "#f9a8d4").replace("#", "");
      const num = parseInt(clean, 16);
      return {
        r: (num >> 16) & 255,
        g: (num >> 8) & 255,
        b: num & 255,
      };
    }

    build(imageData, width, height) {
      this.width = width;
      this.height = height;
      this.particles = [];
      this.anchors = [];
      this.ambientDust = [];

      const step = Math.max(2, this.config.particleDensity || 4);
      const baseSize = this.config.particleSize || 2.1;
      const colorMode = this.config.particleColorMode || "image";
      const accent = this._hexToRgb(this.config.particleAccentColor);
      const data = imageData.data;

      const cx = width * 0.5;
      const cy = height * 0.5;

      for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
          const idx = (Math.floor(y) * width + Math.floor(x)) * 4;
          let r = data[idx];
          let g = data[idx + 1];
          let b = data[idx + 2];
          const a = data[idx + 3];

          if (a < 25) continue;

          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          if (lum < 12) continue;

          if (colorMode === "monochrome") {
            const v = Math.round(lum);
            r = v;
            g = v;
            b = v;
          } else if (colorMode === "rose") {
            const t = lum / 255;
            r = Math.round(40 + t * accent.r);
            g = Math.round(25 + t * accent.g);
            b = Math.round(45 + t * accent.b);
          }

          // Start scattered outward for the cinematic reveal
          const angle = Math.atan2(y - cy, x - cx) + (Math.random() - 0.5) * 1.4;
          const spread = 60 + Math.random() * 140;

          this.particles.push({
            homeX: x,
            homeY: y,
            x: x + Math.cos(angle) * spread,
            y: y + Math.sin(angle) * spread,
            vx: 0,
            vy: 0,
            lum,
            color: `rgb(${r},${g},${b})`,
            size: Math.max(1.1, baseSize * (0.65 + (lum / 255) * 0.55)),
            phase: Math.random() * Math.PI * 2,
          });
        }
      }

      // Select up to ~240 bright anchor nodes for Constellation mode
      const bright = this.particles.filter((p) => p.lum > 95);
      const stride = Math.max(1, Math.floor(bright.length / 240));
      for (let i = 0; i < bright.length; i += stride) {
        if (this.anchors.length < 240) {
          this.anchors.push(bright[i]);
        }
      }

      // Subtle floating ambient particles around the portrait
      const dustCount = 28;
      for (let i = 0; i < dustCount; i++) {
        this.ambientDust.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: 1 + Math.random() * 1.8,
          vx: (Math.random() - 0.5) * 0.22,
          vy: -0.12 - Math.random() * 0.2,
          alpha: 0.12 + Math.random() * 0.25,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    update(dt, time, mouse, revealProgress) {
      const speed = this.config.animationSpeed || 1;
      const radius = this.config.mouseRadius || 95;
      const radiusSq = radius * radius;
      const strength = this.config.mouseStrength || 18;
      const hasMouse = mouse && mouse.active;

      // Spring stiffness ramps up smoothly during reveal
      const spring = (0.045 + revealProgress * 0.045) * speed;
      const damping = 0.82;
      const driftAmp = 0.75 * revealProgress;

      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const targetX = p.homeX + Math.sin(time * 0.9 * speed + p.phase) * driftAmp;
        const targetY = p.homeY + Math.cos(time * 0.8 * speed + p.phase) * driftAmp;

        p.vx += (targetX - p.x) * spring;
        p.vy += (targetY - p.y) * spring;

        if (hasMouse) {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < radiusSq && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / radius) * (strength * 0.16);
            p.vx += (dx / dist) * force;
            p.vy += (dy / dist) * force;
          }
        }

        p.vx *= damping;
        p.vy *= damping;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      for (let i = 0; i < this.ambientDust.length; i++) {
        const d = this.ambientDust[i];
        d.x += d.vx * speed * dt;
        d.y += d.vy * speed * dt;
        if (d.y < -10) d.y = this.height + 10;
        if (d.x < -10) d.x = this.width + 10;
        if (d.x > this.width + 10) d.x = -10;
      }
    }

    render(ctx, time, alpha = 1, audioEnergy = 0) {
      if (!this.particles.length || alpha <= 0.01) return;

      ctx.save();
      ctx.globalAlpha = alpha;
      const pulseScale = 1 + audioEnergy * 0.35;

      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const sz = p.size * pulseScale;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - sz * 0.5, p.y - sz * 0.5, sz, sz);
      }

      // Render subtle ambient dust
      for (let i = 0; i < this.ambientDust.length; i++) {
        const d = this.ambientDust[i];
        const flicker = 0.65 + 0.35 * Math.sin(time * 1.5 + d.phase);
        ctx.fillStyle = `rgba(249, 168, 212, ${(d.alpha * flicker).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    renderConstellation(ctx, time, alpha = 1, audioEnergy = 0) {
      if (!this.particles.length || alpha <= 0.01) return;

      ctx.save();
      ctx.globalAlpha = alpha;
      const maxDist = 30 + audioEnergy * 10;
      const maxDistSq = maxDist * maxDist;

      // Connect nearby bright anchor stars with delicate rose-violet threads
      ctx.lineWidth = 0.65;
      for (let i = 0; i < this.anchors.length; i++) {
        const a = this.anchors[i];
        for (let j = i + 1; j < this.anchors.length; j++) {
          const b = this.anchors[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < maxDistSq) {
            const strength = 1 - Math.sqrt(dSq) / maxDist;
            ctx.strokeStyle = `rgba(249, 168, 212, ${(strength * (0.28 + audioEnergy * 0.25)).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Draw faint base particles + bright anchor stars
      const pulse = 1 + audioEnergy * 0.4;
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 0.7, p.y - 0.7, 1.4, 1.4);
      }
      for (let i = 0; i < this.anchors.length; i++) {
        const a = this.anchors[i];
        const r = (1.3 + 0.5 * Math.sin(time * 2 + a.phase)) * pulse;
        ctx.fillStyle = "rgba(255, 240, 246, 0.9)";
        ctx.beginPath();
        ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    scatterImpulse(amount = 14) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const angle = Math.random() * Math.PI * 2;
        p.vx += Math.cos(angle) * amount * (0.4 + Math.random() * 0.6);
        p.vy += Math.sin(angle) * amount * (0.4 + Math.random() * 0.6);
      }
    }
  }

  global.ParticleRenderer = ParticleRenderer;
})(window);
