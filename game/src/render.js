// Drawing only: the world's state in, pixels out. The 1280x662 playfield is
// scaled to fit the window and centred. Materials get their own treatment —
// wood with grain, metal with rivets, wheels with spokes that turn as they
// roll — and a body under strain tints toward red, so force reads on screen.
import { FIELD, FLAG_X, FONT, GAP, PALETTE } from './config.js';

const CLOUDS = [
  { x: 120, y: 80, s: 1.0, v: 6 },
  { x: 480, y: 130, s: 0.7, v: 9 },
  { x: 850, y: 70, s: 1.2, v: 5 },
  { x: 1120, y: 150, s: 0.8, v: 8 },
];

function lerpColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const mix = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${mix[0]},${mix[1]},${mix[2]})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let time = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || FIELD.width;
    const cssH = canvas.clientHeight || FIELD.height;
    const w = Math.round(cssW * ratio);
    const h = Math.round(cssH * ratio);
    // Assigning width/height wipes the canvas even when the value is the
    // same, so only assign when it actually changed.
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
    view.cssScale = view.scale / ratio;
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = `${weight ? weight + ' ' : ''}${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawSky() {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.75, PALETTE.skyBottom);
    grad.addColorStop(1, '#cfe8d8');
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(1150, 90, 38, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,217,77,0.25)';
    context.beginPath();
    context.arc(1150, 90, 58, 0, Math.PI * 2);
    context.fill();
    // Drifting clouds.
    context.fillStyle = PALETTE.cloud;
    for (const c of CLOUDS) {
      const cx = ((c.x + time * c.v) % (FIELD.width + 240)) - 120;
      context.beginPath();
      context.ellipse(cx, c.y, 52 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
      context.ellipse(cx + 34 * c.s, c.y + 6, 36 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      context.ellipse(cx - 36 * c.s, c.y + 8, 30 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawGround(gap) {
    // Dirt.
    context.fillStyle = PALETTE.groundDirt;
    if (gap) {
      context.fillRect(0, FIELD.groundY, gap.x0, FIELD.height - FIELD.groundY);
      context.fillRect(gap.x1, FIELD.groundY, FIELD.width - gap.x1, FIELD.height - FIELD.groundY);
      // The pit: a dark chasm between the ledges.
      context.fillStyle = PALETTE.pit;
      context.fillRect(gap.x0, FIELD.groundY, gap.x1 - gap.x0, FIELD.height - FIELD.groundY);
      context.fillStyle = PALETTE.groundDark;
      context.fillRect(gap.x0 - 6, FIELD.groundY, 6, FIELD.height - FIELD.groundY);
      context.fillRect(gap.x1, FIELD.groundY, 6, FIELD.height - FIELD.groundY);
    } else {
      context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    }
    // Grass strip on top.
    context.fillStyle = PALETTE.groundTop;
    if (gap) {
      context.fillRect(0, FIELD.groundY - 8, gap.x0, 12);
      context.fillRect(gap.x1, FIELD.groundY - 8, FIELD.width - gap.x1, 12);
    } else {
      context.fillRect(0, FIELD.groundY - 8, FIELD.width, 12);
    }
    // Dirt speckles.
    context.fillStyle = PALETTE.groundDark;
    for (let x = 24; x < FIELD.width; x += 72) {
      if (gap && x > gap.x0 - 20 && x < gap.x1 + 20) continue;
      context.fillRect(x, FIELD.groundY + 22, 10, 5);
      context.fillRect(x + 30, FIELD.groundY + 40, 8, 4);
    }
  }

  function drawGrid() {
    context.strokeStyle = 'rgba(20,40,70,0.07)';
    context.lineWidth = 1;
    context.beginPath();
    for (let x = 0; x <= FIELD.width; x += 20) {
      context.moveTo(x, 0);
      context.lineTo(x, FIELD.groundY);
    }
    for (let y = 0; y <= FIELD.groundY; y += 20) {
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
    }
    context.stroke();
  }

  function bodyStrain(engine, body) {
    let max = 0;
    for (const i of body.constraints) {
      const c = engine.constraints[i];
      if (c && !c.dead) max = Math.max(max, c.strain || 0);
    }
    return max;
  }

  function drawBox(engine, body) {
    const pts = (body.corners || body.particles).map((i) => engine.particles[i]);
    const strain = bodyStrain(engine, body);
    const isMetal = body.material === 'metal';
    let fill = isMetal ? PALETTE.metal : PALETTE.wood;
    let edge = isMetal ? PALETTE.metalDark : PALETTE.woodDark;
    if (strain > 0.05) {
      const t = Math.min(1, (strain - 0.05) / 0.12);
      fill = lerpColor(fill, '#e5534b', t * 0.65);
    }
    context.beginPath();
    context.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) context.lineTo(pts[i].x, pts[i].y);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = edge;
    context.stroke();
    // Material detail: wood grain along the long axis, rivets on metal.
    const cx = (pts[0].x + pts[2].x) / 2;
    const cy = (pts[0].y + pts[2].y) / 2;
    const w = body.w;
    const h = body.h;
    const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
    context.save();
    context.translate(cx, cy);
    context.rotate(angle);
    if (isMetal) {
      context.fillStyle = PALETTE.metalDark;
      const rx = w / 2 - 9;
      const ry = h / 2 - 9;
      for (const [sx, sy] of [[-rx, -ry], [rx, -ry], [-rx, ry], [rx, ry]]) {
        context.beginPath();
        context.arc(sx, sy, 3.5, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = PALETTE.metalLight;
      context.fillRect(-w / 2 + 8, -2, w - 16, 3);
    } else {
      context.strokeStyle = 'rgba(138,90,38,0.55)';
      context.lineWidth = 1.5;
      context.beginPath();
      const inset = h > 40 ? 12 : 5;
      context.moveTo(-w / 2 + 8, -inset);
      context.lineTo(w / 2 - 8, -inset);
      context.moveTo(-w / 2 + 8, inset);
      context.lineTo(w / 2 - 8, inset);
      context.stroke();
      context.fillStyle = PALETTE.woodLight;
      context.fillRect(-w / 2 + 6, -h / 2 + 4, w - 12, 3);
    }
    context.restore();
  }

  function drawBall(engine, body) {
    const p = engine.particles[body.particles[0]];
    const r = body.r;
    const isSteel = body.material === 'steel';
    const isBomb = body.material === 'bomb';
    const base = isSteel ? '#5b6672' : isBomb ? '#22252b' : PALETTE.ball;
    const light = isSteel ? '#9aa5b1' : isBomb ? '#4a4f58' : PALETTE.ballLight;
    context.beginPath();
    context.arc(p.x, p.y, r, 0, Math.PI * 2);
    context.fillStyle = base;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = 'rgba(0,0,0,0.25)';
    context.stroke();
    context.beginPath();
    context.arc(p.x - r * 0.3, p.y - r * 0.35, r * 0.42, 0, Math.PI * 2);
    context.fillStyle = light;
    context.fill();
    if (isBomb) {
      // A sparking fuse.
      const flick = 0.6 + Math.random() * 0.4;
      context.strokeStyle = '#8a6d3b';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(p.x, p.y - r);
      context.quadraticCurveTo(p.x + 6, p.y - r - 10, p.x + 2, p.y - r - 14);
      context.stroke();
      context.fillStyle = `rgba(255,214,80,${flick})`;
      context.beginPath();
      context.arc(p.x + 2, p.y - r - 15, 4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawWheel(engine, body) {
    const p = engine.particles[body.particles[0]];
    const r = body.r;
    const angle = (p.travelled || 0) / r;
    context.beginPath();
    context.arc(p.x, p.y, r, 0, Math.PI * 2);
    context.fillStyle = PALETTE.wheelTire;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = '#17191d';
    context.stroke();
    // Spokes turn as the wheel rolls.
    context.strokeStyle = PALETTE.wheelHub;
    context.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      const a = angle + (i * Math.PI) / 3;
      context.beginPath();
      context.moveTo(p.x, p.y);
      context.lineTo(p.x + Math.cos(a) * (r - 5), p.y + Math.sin(a) * (r - 5));
      context.stroke();
    }
    context.beginPath();
    context.arc(p.x, p.y, 7, 0, Math.PI * 2);
    context.fillStyle = PALETTE.wheelHub;
    context.fill();
    context.beginPath();
    context.arc(p.x, p.y, 3, 0, Math.PI * 2);
    context.fillStyle = '#17191d';
    context.fill();
  }

  function drawRope(engine, body) {
    const pts = body.particles.map((i) => engine.particles[i]);
    context.strokeStyle = PALETTE.rope;
    context.lineWidth = 4;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) context.lineTo(pts[i].x, pts[i].y);
    context.stroke();
    // Anchor dots where an end is pinned.
    for (const i of [0, pts.length - 1]) {
      if (pts[i].invMass === 0) {
        context.fillStyle = '#8a6d3b';
        context.beginPath();
        context.arc(pts[i].x, pts[i].y, 5, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawBodies(engine) {
    for (const body of engine.bodies) {
      if (body.dead) continue;
      if (body.kind === 'box') drawBox(engine, body);
      else if (body.kind === 'rope') drawRope(engine, body);
      else if (body.kind === 'wheel') drawWheel(engine, body);
      else drawBall(engine, body);
    }
  }

  function drawDust(engine) {
    for (const d of engine.dust) {
      context.globalAlpha = Math.max(0, d.life / d.maxLife);
      context.fillStyle = d.color;
      context.beginPath();
      context.arc(d.x, d.y, d.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawFlag() {
    const wave = Math.sin(time * 3) * 4;
    context.strokeStyle = '#5b4636';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(FLAG_X, FIELD.groundY);
    context.lineTo(FLAG_X, FIELD.groundY - 120);
    context.stroke();
    context.fillStyle = '#22c55e';
    context.beginPath();
    context.moveTo(FLAG_X, FIELD.groundY - 120);
    context.lineTo(FLAG_X + 44, FIELD.groundY - 106 + wave);
    context.lineTo(FLAG_X, FIELD.groundY - 90);
    context.closePath();
    context.fill();
    text('旗', FLAG_X + 52, FIELD.groundY - 100, 20, '#166534', 'left', 'bold');
  }

  function drawDropGhost(world) {
    if (world.state.mode !== 'bridge' || world.state.testDropped) return;
    const x = (GAP.x0 + GAP.x1) / 2;
    const y = 300;
    context.setLineDash([8, 6]);
    context.strokeStyle = 'rgba(90,100,115,0.9)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y, 26, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    text('铁球落点', x, y - 38, 16, '#4b5563', 'center', 'bold');
    context.strokeStyle = 'rgba(90,100,115,0.7)';
    context.beginPath();
    context.moveTo(x, y + 34);
    context.lineTo(x, y + 58);
    context.moveTo(x - 7, y + 50);
    context.lineTo(x, y + 58);
    context.lineTo(x + 7, y + 50);
    context.stroke();
  }

  function drawRopePreview(drag) {
    if (!drag || !drag.from || !drag.to) return;
    context.setLineDash([6, 6]);
    context.strokeStyle = 'rgba(216,192,138,0.9)';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(drag.from.x, drag.from.y);
    context.lineTo(drag.to.x, drag.to.y);
    context.stroke();
    context.setLineDash([]);
  }

  function drawBanner(world) {
    const { status, message } = world.state;
    if (status === 'playing' || !message) return;
    const won = status === 'won';
    const w = 560;
    const h = 92;
    const x = (FIELD.width - w) / 2;
    const y = 120;
    context.fillStyle = won ? 'rgba(20,60,35,0.92)' : 'rgba(70,25,20,0.92)';
    context.strokeStyle = won ? PALETTE.good : PALETTE.bad;
    context.lineWidth = 3;
    context.beginPath();
    context.roundRect(x, y, w, h, 14);
    context.fill();
    context.stroke();
    text(won ? '✓ 过关！' : '✕ 没过', FIELD.width / 2, y + 42, 30, won ? PALETTE.good : PALETTE.bad, 'center', 'bold');
    text(message, FIELD.width / 2, y + 72, 19, PALETTE.text, 'center');
  }

  function draw(world, ui) {
    time += 1 / 60;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky();
    drawGround(world.gap);
    drawGrid();
    if (world.state.mode === 'vehicle') drawFlag();
    drawDropGhost(world);
    drawBodies(world.engine);
    drawDust(world.engine);
    drawRopePreview(ui.ropeDrag);
    drawBanner(world);
  }

  // Canvas CSS pixels (relative to the canvas) back to playfield coordinates.
  function toField(cssX, cssY) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (cssX * ratio - view.x) / view.scale,
      y: (cssY * ratio - view.y) / view.scale,
    };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, resize, toField };
}
