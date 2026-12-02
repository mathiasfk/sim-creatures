import { TERRAIN, dist, DT, HEARING, RADIUS } from "./engine.mjs";
const TILE = 32;
const variety = (x, y, s = 0) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 87.9) * 43758.545;
  return n - Math.floor(n);
};
function line(g, color, x, y, dx, dy) {
  g.strokeStyle = color;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + dx, y + dy);
  g.stroke();
}
// Um atlas pode substituir esta função usando o código do tile e seus quatro vizinhos.
function terrainArt(g, code, x, y, neighbors) {
  const rule = TERRAIN[code],
    v = variety(x, y),
    grass = rule.grows,
    water = rule.water;
  g.fillStyle = rule.color;
  g.fillRect(0, 0, TILE, TILE);
  g.fillStyle = v > 0.55 ? "rgba(255,255,210,.075)" : "rgba(68,90,43,.035)";
  g.fillRect(0, 0, TILE, TILE);
  if (water) {
    for (const [i, neighbor] of neighbors.entries()) {
      if (neighbor && !TERRAIN[neighbor].water) {
        g.save();
        g.translate(16, 16);
        g.rotate((i * Math.PI) / 2);
        g.fillStyle = "#c2c59b";
        g.fillRect(-16, -16, 32, 3);
        g.fillStyle = "#a0c9bc";
        g.fillRect(-16, -13, 32, 3);
        g.restore();
      }
    }
    if (v > 0.55) {
      const xx = 5 + v * 10,
        yy = 9 + variety(x, y, 5) * 17;
      line(g, "#afcfc1", xx, yy, 8, 0);
      line(g, "#97c3ba", xx + 8, yy - 2, 4, 0);
    }
    return;
  }
  for (let i = 0; i < 3; i++) {
    const xx = 3 + variety(x, y, i + 1) * 25,
      yy = 4 + variety(x, y, i + 6) * 23;
    if (grass && variety(x, y, i + 10) > 0.5) {
      g.lineWidth = 1.2;
      line(g, "#8da566", xx, yy, -1.6, -2.5);
      line(g, "#8da566", xx, yy, 1.2, -3.5);
    } else {
      g.fillStyle = grass ? "#b8c98c" : "#b7a579";
      g.fillRect(xx, yy, 1.7, 1.4);
    }
  }
  if (grass && v > 0.84) {
    const xx = 5 + variety(x, y, 20) * 21,
      yy = 6 + variety(x, y, 22) * 19;
    for (let k = 0; k < 4; k++) {
      g.fillStyle = k % 2 ? "#7f9b5f" : "#90a86a";
      g.beginPath();
      g.ellipse(
        xx + (k - 1.5) * 2.3,
        yy - Math.sin(k) * 1.2,
        1.6,
        3.4,
        (k - 1.5) * 0.45,
        0,
        7,
      );
      g.fill();
    }
  }
  if (grass && v < 0.033) {
    for (let i = 0; i < 3; i++) {
      const xx = 5 + i * 6,
        yy = 16 + Math.sin(i * 2) * 5;
      line(g, "#7f995c", xx, yy, 0, 3);
      g.fillStyle = "#e5dfa4";
      g.fillRect(xx - 1.4, yy - 1, 3, 2);
    }
  }
  if (!grass && v > 0.88) {
    g.fillStyle = "#a89d7c";
    g.beginPath();
    g.ellipse(12, 20, 3.5, 2, -0.2, 0, 7);
    g.fill();
    g.fillStyle = "#d5cba5";
    g.fillRect(10, 18, 3, 1);
  }
}
function landscape(w) {
  const sheet = document.createElement("canvas");
  sheet.width = w.width * TILE;
  sheet.height = w.height * TILE;
  const g = sheet.getContext("2d");
  for (let y = 0; y < w.height; y++)
    for (let x = 0; x < w.width; x++) {
      const neighbors = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ].map(([dx, dy]) => w.map[y + dy]?.[x + dx]);
      g.save();
      g.translate(x * TILE, y * TILE);
      terrainArt(g, w.map[y][x], x, y, neighbors);
      g.restore();
    }
  return sheet;
}
export function drawCreature(g, c, x, y, r, angle = c.angle) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = "#40523645";
  g.beginPath();
  g.ellipse(-0.11 * r, 0.14 * r, 1.05 * r, 0.96 * r, 0, 0, 7);
  g.fill();
  g.fillStyle = c.color;
  g.strokeStyle = "#485440";
  g.lineWidth = r * 0.11;
  g.beginPath();
  g.arc(0, 0, r, 0, 7);
  g.fill();
  g.stroke();
  for (const side of [-1, 1]) {
    g.fillStyle = "#f8f4dc";
    g.beginPath();
    g.ellipse(r * 0.43, side * r * 0.4, r * 0.37, r * 0.32, 0, 0, 7);
    g.fill();
    g.fillStyle = "#2c3d32";
    g.beginPath();
    g.arc(r * 0.59, side * r * 0.4, r * 0.15, 0, 7);
    g.fill();
  }
  g.restore();
}
export class WorldView {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.zoom = 1;
    this.follow = false;
    this.drag = null;
  }
  reset(w) {
    this.sheet = landscape(w);
    this.fit(w);
    this.fillViewport = true;
    this.initialFocus = { x: w.creatures[0].x, y: w.creatures[0].y };
  }
  fit(w) {
    this.cx = w.width / 2;
    this.cy = w.height / 2;
    this.zoom = 1;
    this.follow = false;
    this.fillViewport = false;
    this.initialFocus = null;
  }
  coords(px, py) {
    return {
      x: this.cx + (px - this.width / 2) / this.scale,
      y: this.cy + (py - this.height / 2) / this.scale,
    };
  }
  zoomBy(f, px = this.width / 2, py = this.height / 2) {
    const before = this.coords(px, py);
    const previous = this.zoom;
    this.zoom = Math.max(0.65, Math.min(6, this.zoom * f));
    this.scale *= this.zoom / previous;
    const after = this.coords(px, py);
    this.cx += before.x - after.x;
    this.cy += before.y - after.y;
  }
  draw(w, c, options) {
    const el = this.canvas,
      g = this.g;
    const rect = el.getBoundingClientRect();
    this.width = rect.width;
    this.height = rect.height;
    const dpr = window.devicePixelRatio || 1;
    const pw = Math.round(this.width * dpr),
      ph = Math.round(this.height * dpr);
    if (!pw || !ph) return;
    if (el.width !== pw || el.height !== ph) {
      el.width = pw;
      el.height = ph;
    }
    const scaleX = this.width / w.width;
    const scaleY = this.height / w.height;
    this.fitScale = Math.min(scaleX, scaleY);
    this.scale =
      (this.fillViewport ? Math.max(scaleX, scaleY) : this.fitScale) * this.zoom;
    if (this.initialFocus) {
      const frame = (position, span, pixels) => {
        const half = pixels / (2 * this.scale);
        return Math.min(span - half, Math.max(half, position));
      };
      this.cx = frame(this.initialFocus.x, w.width, this.width);
      this.cy = frame(this.initialFocus.y, w.height, this.height);
      this.initialFocus = null;
    }
    if (this.follow) {
      this.cx = c.x;
      this.cy = c.y;
    }
    const s = this.scale;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#d6ddc3";
    g.fillRect(0, 0, this.width, this.height);
    g.translate(this.width / 2 - this.cx * s, this.height / 2 - this.cy * s);
    g.scale(s, s);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.sheet, 0, 0, w.width, w.height);
    if (options.trails) {
      for (const [key, owners] of w.trails) {
        const x = key % w.width,
          y = Math.floor(key / w.width);
        for (const [owner, tick] of owners) {
          g.globalAlpha = 0.48 * Math.max(0, 1 - ((w.tick - tick) * DT) / 18);
          g.fillStyle = w.creatures[owner].color;
          g.fillRect(x + 0.08, y + 0.08, 0.84, 0.84);
        }
        g.globalAlpha = 1;
      }
    }
    for (const f of w.food) {
      if (!f.ready) continue;
      g.strokeStyle = "#526944";
      g.lineWidth = 0.07;
      line(g, "#526944", f.x, f.y, 0.13, -0.33);
      for (const [dx, dy] of [
        [-0.14, 0],
        [0.12, 0.06],
        [0, -0.13],
      ]) {
        g.fillStyle = "#86637d";
        g.beginPath();
        g.arc(f.x + dx, f.y + dy, 0.135, 0, 7);
        g.fill();
        g.stroke();
      }
    }
    if (options.sensors) {
      const a = c.last.sensors,
        o = a.origin;
      g.save();
      g.fillStyle = "#fff7ce25";
      g.strokeStyle = "#476e515e";
      g.lineWidth = 1 / s;
      g.setLineDash([3 / s, 4 / s]);
      g.beginPath();
      g.arc(o.x, o.y, HEARING, 0, 7);
      g.stroke();
      g.setLineDash([]);
      g.beginPath();
      g.moveTo(o.x, o.y);
      for (const ray of a.rays) g.lineTo(ray.end.x, ray.end.y);
      g.closePath();
      g.fill();
      for (const ray of a.rays) {
        line(g, "#46694dc9", o.x, o.y, ray.end.x - o.x, ray.end.y - o.y);
        g.fillStyle = "#eef3d0";
        g.beginPath();
        g.arc(ray.end.x, ray.end.y, 0.09, 0, 7);
        g.fill();
      }
      for (const p of a.probes) {
        g.fillStyle = "#8a6684";
        g.beginPath();
        g.arc(p.x, p.y, 0.085, 0, 7);
        g.fill();
      }
      g.restore();
    }
    for (const a of w.creatures) {
      const selected = a.id === c.id;
      if (selected) {
        g.lineWidth = 1.8 / s;
        g.strokeStyle = "#fffde9";
        g.beginPath();
        g.arc(a.x, a.y, 0.66, 0, 7);
        g.stroke();
        g.lineWidth = 1 / s;
        g.strokeStyle = "#445e43";
        g.beginPath();
        g.arc(a.x, a.y, 0.73, 0, 7);
        g.stroke();
      }
      drawCreature(g, a, a.x, a.y, RADIUS);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  hit(w, px, py) {
    const p = this.coords(px, py);
    const near = w.creatures.toSorted
      ? w.creatures.toSorted((a, b) => dist(a, p) - dist(b, p))
      : [...w.creatures].sort((a, b) => dist(a, p) - dist(b, p));
    return near[0] && dist(near[0], p) < Math.max(0.7, 11 / this.scale)
      ? near[0]
      : null;
  }
}
