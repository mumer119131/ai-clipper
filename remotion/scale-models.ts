import type { Model } from "../src/lib/true-scale";
import borders from "./map-borders.json";

type C = CanvasRenderingContext2D;
type Point = [number, number, number];
const tau = 2 * Math.PI;
function random(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
const textures = new Map<Model, Uint8ClampedArray>();
// Equirectangular texture maps, sampled through a rotating unit sphere below.
function texture(model: Model) {
  const cached = textures.get(model);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const g = c.getContext("2d")!,
    rand = random(243);
  const earth = model === "earth",
    sun = model === "sun",
    moon = model === "moon",
    gas = model === "jupiter";
  g.fillStyle = earth ? "#175dab" : sun ? "#ff9f16" : moon ? "#aaaeb6" : gas ? "#e1bd97" : "#4cccb9";
  g.fillRect(0, 0, 1024, 512);
  if (earth) {
    for (const shape of Object.values(borders)) {
      const polygons = shape.type === "Polygon" ? [shape.coordinates] : shape.coordinates;
      for (const poly of polygons as number[][][][]) {
        g.beginPath();
        for (const ring of poly)
          for (const [lon, lat] of ring) g.lineTo(512 + (lon * 1024) / 360, 256 - (lat * 512) / 180);
        g.fillStyle = "#72aa79";
        g.strokeStyle = "#72aa79";
        g.stroke();
        g.fill("evenodd");
      }
    }
  }
  if (gas) {
    const colors = ["#baa58d", "#faebd5", "#ecd1a4", "#ae7149", "#efb67f", "#f0dfc5", "#b08161"];
    for (let y = 0; y < 512; y += 1) {
      g.fillStyle = colors[Math.floor(y / 21) % colors.length];
      g.globalAlpha = 0.65 + rand() * 0.34;
      g.beginPath();
      for (let x = 0; x <= 1024; x += 4)
        g.lineTo(x, y + 3 * Math.sin((x * tau) / 128 + y / 13) + Math.sin((x * tau) / 32 + y * 0.26));
      g.lineTo(1024, y + 10);
      g.lineTo(0, y + 10);
      g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 16; i++) {
      g.beginPath();
      g.ellipse(492, 316, 45 - i * 2, 18 - i, 0.05, 0, tau);
      g.fillStyle = i < 4 ? "#fff0cf" : i % 2 ? "#c36c45" : "#b2593b";
      g.fill();
    }
  }
  if (moon || sun || earth) {
    for (let i = 0; i < 13000; i++) {
      const x = rand() * 1024,
        y = rand() * 512,
        r = 0.5 + Math.pow(rand(), 10) * (moon ? 15 : sun ? 12 : 23);
      if (earth && Math.sin(x / 61 + y / 24) + Math.sin(y / 9 - x / 73) < 0.05) continue;
      g.beginPath();
      g.ellipse(x, y, r * (earth ? 2 : 1), r * (earth ? 0.23 : 1), earth ? Math.sin(x / 89 + y / 65) * 0.5 : 0, 0, tau);
      g.fillStyle = earth ? "#ffffff" : sun ? (i % 2 ? "#ffef53" : "#e14405") : i % 3 ? "#53525a" : "#fff";
      g.globalAlpha = earth ? 0.19 : moon ? 0.23 : 0.32;
      g.fill();
      if (moon) {
        g.strokeStyle = "#eee";
        g.stroke();
      }
    }
  }
  const pixels = g.getImageData(0, 0, 1024, 512).data;
  for (let i = 0; i < pixels.length; i += 4) {
    const delta = (rand() - 0.5) * (sun ? 74 : moon ? 46 : 19);
    for (let j = 0; j < 3; j++) pixels[i + j] += delta;
  }
  textures.set(model, pixels);
  return pixels;
}

const maps = new Map<number, { canvas: HTMLCanvasElement; image: ImageData; uv: Int32Array; light: Float32Array }>();
function sphereMap(n: number) {
  const cached = maps.get(n);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const image = new ImageData(n, n),
    uv = new Int32Array(n * n).fill(-1),
    light = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const x = (2 * ((i % n) + 0.5)) / n - 1,
      y = (2 * (Math.floor(i / n) + 0.5)) / n - 1;
    const z = Math.sqrt(1 - x * x - y * y);
    if (!Number.isFinite(z)) continue;
    uv[i] = Math.floor(256 + (Math.asin(y) * 512) / Math.PI) * 1024 + Math.floor(512 + (Math.atan2(x, z) * 1024) / tau);
    light[i] = 0.19 + 0.97 * Math.max(0, -0.62 * x - 0.56 * y + 0.55 * z) + 0.36 * (1 - z) ** 4;
    image.data[i * 4 + 3] = 255;
  }
  const map = { canvas, image, uv, light };
  maps.set(n, map);
  return map;
}
function globe(g: C, model: Model, h: number, angle: number) {
  const tex = texture(model),
    n = h > 28 ? 768 : h > 8 ? 320 : 96;
  const { canvas, image, uv, light } = sphereMap(n);
  const offset = Math.floor((angle * 1024) / tau);
  const sun = model === "sun";
  for (let i = 0; i < uv.length; i++) {
    const u = uv[i];
    if (u < 0) continue;
    const j = 4 * ((u & ~1023) + ((u + offset) & 1023));
    const gain = sun ? 1 : light[i];
    image.data[i * 4] = tex[j] * gain;
    image.data[i * 4 + 1] = tex[j + 1] * gain;
    image.data[i * 4 + 2] = tex[j + 2] * gain;
  }
  canvas.getContext("2d")!.putImageData(image, 0, 0);
  if (sun || model === "earth") {
    const halo = g.createRadialGradient(0, -0.5, 0.48, 0, -0.5, sun ? 0.84 : 0.59);
    halo.addColorStop(0, sun ? "#ff9e19" : "#92ddff");
    halo.addColorStop(0.25, sun ? "#ff520559" : "#268dff77");
    halo.addColorStop(1, "transparent");
    g.fillStyle = halo;
    g.fillRect(-1, -1.5, 2, 2);
  }
  g.drawImage(canvas, -0.5, -1, 1, 1);
}

// Vertical orthographic projection. One local unit always occupies exactly h screen units.
export function drawModel(g: C, model: Model, x: number, h: number, angle: number) {
  if (h < 0.08) return;
  g.save();
  g.translate(x, 124);
  g.scale(h, h);
  const yaw = 0.42 + 0.18 * Math.sin(angle * 2),
    cs = Math.cos(yaw),
    sn = Math.sin(yaw);
  function poly(points: Point[], color: string) {
    g.beginPath();
    for (const [x, y, z] of points) g.lineTo(x * cs - z * sn, -y);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }
  function box(cx: number, b: number, w: number, height: number, d: number, front: string, side: string) {
    const l = cx - w / 2,
      r = cx + w / 2,
      t = b + height,
      z = d / 2;
    poly(
      [
        [l, b, z],
        [l, t, z],
        [r, t, z],
        [r, b, z],
      ],
      front,
    );
    poly(
      [
        [r, b, z],
        [r, t, z],
        [r, t, -z],
        [r, b, -z],
      ],
      side,
    );
  }
  function rounded(x: number, y: number, w: number, h: number, color: string, r = w * 0.22) {
    g.beginPath();
    g.roundRect(x - w / 2, -y - h, w, h, r);
    g.fillStyle = color;
    g.fill();
  }
  function cylinder(y: number, w: number, h: number, color: string) {
    const light = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    light.addColorStop(0, "#7690a7");
    light.addColorStop(0.27, color);
    light.addColorStop(0.8, "#657489");
    light.addColorStop(1, "#293849");
    g.fillStyle = light;
    g.fillRect(-w / 2, -y - h, w, h);
  }
  if (model === "cube") box(0, 0, 1, 1, 0.6, "#68e2c5", "#178e86");
  else if (model === "house") {
    box(0, 0, 1, 0.72, 0.8, "#f2e6cc", "#978c83");
    poly(
      [
        [-0.55, 0.71, 0.42],
        [0, 1, 0.42],
        [0.55, 0.71, 0.42],
      ],
      "#ffeed2",
    );
    poly(
      [
        [0, 1, 0.42],
        [0, 1, -0.42],
        [0.55, 0.71, -0.42],
        [0.55, 0.71, 0.42],
      ],
      "#a34e39",
    );
    for (const px of [-0.34, 0, 0.34])
      for (const py of [0.1, 0.45]) {
        const b = px === 0 && py === 0.1 ? 0 : py;
        poly(
          [
            [px - 0.09, b, 0.401],
            [px + 0.09, b, 0.401],
            [px + 0.09, py + 0.17, 0.401],
            [px - 0.09, py + 0.17, 0.401],
          ],
          b ? "#335166" : "#993c26",
        );
      }
  } else if (model === "tower") {
    const rand = random(51);
    for (let i = 0; i < 5; i++) {
      const w = 0.26 - i * 0.044,
        b = i * 0.18;
      box(0, b, w, 0.18, w, "#729cb7", "#284666");
      if (h > 5)
        for (let j = 0; j < 12; j++)
          box(0, b + j * 0.015, w, 0.009, w, rand() > 0.81 ? "#ffd380" : "#334f6c", "#172d4c");
    }
    cylinder(0.9, 0.009, 0.1, "#fff");
  } else if (model === "mountain") {
    // Triangulate a fixed ring mesh, then shade the exposed rock and snow by face.
    const rand = random(73);
    const count = 56;
    const rings = Array.from({ length: 13 }, (_, j) =>
      Array.from({ length: count }, (_, k): Point => {
        const t = j / 12,
          a = (k * tau) / count;
        const radius = t * (0.66 + 0.09 * Math.sin(a * 9) + 0.07 * Math.cos(a * 17) + rand() * 0.04);
        const level = j === 12 ? 0 : 1 - t + (rand() - 0.5) * 0.11 * Math.sin(t * Math.PI);
        return [radius * Math.cos(a) - 0.065 * (1 - t), level, radius * Math.sin(a)];
      }),
    );
    const faces: { points: Point[]; depth: number; color: string }[] = [];
    for (let j = 0; j < 12; j++)
      for (let k = 0; k < count; k++) {
        const n = (k + 1) % count;
        const a = rings[j][k],
          b = rings[j][n],
          c = rings[j + 1][n],
          d = rings[j + 1][k];
        for (const points of [
          [a, b, c],
          [a, c, d],
        ]) {
          const depth = points.reduce((v, p) => v + sn * p[0] + cs * p[2], 0);
          const brightness = Math.round(
            26 + rand() * 18 + 18 * Math.sin(k * 1.38 + yaw) + 8 * Math.cos((k * tau) / count + yaw),
          );
          const snow = j < 2 + rand() * 3;
          faces.push({
            points,
            depth,
            color: "hsl(207 32% " + (snow ? Math.min(99, brightness + 48) : brightness) + "%)",
          });
        }
      }
    for (const face of faces.sort((a, b) => a.depth - b.depth)) poly(face.points, face.color);
  } else if (model === "rocket") {
    cylinder(0.04, 0.156, 0.72, "#f6f7fa");
    cylinder(0.14, 0.16, 0.12, "#182a38");
    cylinder(0.68, 0.17, 0.07, "#375262");
    g.beginPath();
    g.moveTo(-0.078, -0.75);
    g.quadraticCurveTo(-0.08, -0.92, 0, -1);
    g.quadraticCurveTo(0.08, -0.92, 0.078, -0.75);
    g.fillStyle = "#e6eff8";
    g.fill();
    for (const sign of [-1, 1])
      poly(
        [
          [0.07 * sign, 0.25, 0],
          [0.18 * sign, 0.02, 0],
          [0.07 * sign, 0.07, 0],
        ],
        "#ff7640",
      );
    cylinder(0, 0.11, 0.05, "#777");
    for (const y of [0.31, 0.34, 0.62, 0.65]) cylinder(y, 0.158, 0.007, "#263346");
    for (const y of [0.38, 0.422, 0.464, 0.506])
      rounded(0.038 * Math.sin(angle * 2), y, 0.024, 0.023, "#13273b", 0.012);
    rounded(0.038 * Math.sin(angle * 2), 0.565, 0.066, 0.017, "#ff7245", 0.003);
  } else if (model === "car") {
    box(0, 0.16, 2.88, 0.44, 0.5, "#ff6844", "#ac3819");
    poly(
      [
        [-1, 0.6, 0.25],
        [-0.58, 1, 0.25],
        [0.5, 1, 0.25],
        [1, 0.6, 0.25],
      ],
      "#99cbe6",
    );
    for (const v of [-0.98, 0.94]) {
      const cx = v * cs - 0.25 * sn;
      rounded(cx, 0, 0.48, 0.48, "#17232f", 0.24);
      rounded(cx, 0.1, 0.28, 0.28, "#8499aa", 0.14);
    }
  } else if (model === "person") {
    // Suited figure with articulated limbs and a reflective, turning visor.
    function shell(x: number, y: number, w: number, length: number, tilt = 0, dark = false) {
      g.save();
      g.translate(x, -y);
      g.rotate(tilt);
      const light = g.createLinearGradient(-w / 2, 0, w / 2, 0);
      const colors = dark ? ["#394862", "#536983", "#1c2940", "#0b1529"] : ["#92aaba", "#ffffff", "#d2dae1", "#607189"];
      colors.forEach((color, j) => light.addColorStop([0, 0.22, 0.65, 1][j], color));
      g.fillStyle = light;
      g.beginPath();
      g.roundRect(-w / 2, -length / 2, w, length, w * 0.44);
      g.fill();
      g.restore();
    }
    const turn = Math.sin(angle * 3);
    shell(-turn * 0.035, 0.646, 0.245, 0.3, 0, true);
    for (const sign of [-1, 1]) {
      const foot = sign * 0.074;
      shell(foot, 0.06, 0.093, 0.112, 0, true);
      rounded(foot + 0.008 * turn, 0, 0.111, 0.056, "#283548", 0.019);
      shell(foot, 0.166, 0.097, 0.215, sign * 0.05);
      shell(foot, 0.233, 0.1, 0.084, 0, true);
      shell(sign * 0.062, 0.377, 0.117, 0.277, sign * 0.066);
      rounded(foot, 0.111, 0.092, 0.019, "#f0642b", 0.003);
      for (let j = 0; j < 4; j++) rounded(foot, 0.254 + j * 0.012, 0.087, 0.004, "#8699ad", 0.001);
      rounded(sign * 0.066, 0.332, 0.067, 0.075, "#a4b5be", 0.012);
    }
    shell(0, 0.49, 0.213, 0.116, 0, true);
    shell(0, 0.639, 0.225, 0.29);
    for (const sign of [-1, 1]) {
      shell(sign * 0.125, 0.692, 0.083, 0.176, sign * 0.19);
      shell(sign * 0.144, 0.601, 0.077, 0.082, 0, true);
      shell(sign * 0.154, 0.536, 0.076, 0.142, sign * 0.1);
      rounded(sign * 0.157, 0.485, 0.074, 0.023, "#f26820", 0.006);
      shell(sign * 0.158, 0.432, 0.066, 0.103, sign * 0.1, true);
      rounded(sign * 0.132, 0.417, 0.026, 0.053, "#73899b");
      rounded(sign * 0.124, 0.709, 0.078, 0.028, "#f26820", 0.006);
    }
    const shift = turn * 0.032;
    rounded(shift, 0.609, 0.141, 0.104, "#6c7c8e", 0.016);
    rounded(shift, 0.626, 0.121, 0.076, "#24364e", 0.009);
    rounded(shift, 0.669, 0.097, 0.018, "#78ead6", 0.002);
    for (let j = 0; j < 4; j++)
      rounded(shift - 0.039 + j * 0.026, 0.642, 0.014, 0.014, j === 0 ? "#f87b36" : "#ced8df");
    shell(0, 0.789, 0.193, 0.067, 0, true);
    shell(0, 0.895, 0.211, 0.21);
    g.beginPath();
    g.ellipse(shift * 0.73, -0.896, 0.088, 0.078, 0, 0, tau);
    const visor = g.createLinearGradient(0, -0.97, 0, -0.82);
    visor.addColorStop(0, "#312630");
    visor.addColorStop(0.47, "#ae5414");
    visor.addColorStop(0.57, "#ffb83e");
    visor.addColorStop(0.59, "#49220f");
    visor.addColorStop(1, "#130d19");
    g.fillStyle = visor;
    g.fill();
    g.strokeStyle = "#263140";
    g.lineWidth = 0.009;
    g.stroke();
    g.beginPath();
    g.ellipse(shift * 0.73, -0.896, 0.076, 0.065, 0, 3.55, 4.72);
    g.strokeStyle = "#ffeca9";
    g.lineWidth = 0.006;
    g.stroke();
  } else globe(g, model, h, angle);
  g.restore();
}
