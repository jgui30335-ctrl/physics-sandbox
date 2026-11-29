// A custom Verlet physics engine: particles, distance constraints, circle
// collision and ground friction. No library, no network, just this file.
// A body is a box (4 corner particles + edges + diagonals), a ball or wheel
// (one particle), or a rope (a chain of particles). Constraints snap when they
// are stretched past their break ratio, which is how structures collapse.
import { FIELD, GRAVITY, ITERATIONS, SUBSTEPS } from './config.js';

const CORNER_RADIUS = 1;
const AIR_DAMPING = 0.9995;
const CELL = 48;

export function createEngine() {
  const particles = [];
  const constraints = [];
  const bodies = [];
  const dust = [];
  let brokenCount = 0;

  function addParticle(x, y, invMass, radius, material) {
    const p = {
      x, y, px: x, py: y,
      ax: 0, ay: 0,
      invMass, radius, material,
      friction: 0.25, restitution: 0.05,
      dead: false, body: null, travelled: 0,
    };
    particles.push(p);
    return particles.length - 1;
  }

  function addConstraint(a, b, stiff, breakAt, body) {
    const pa = particles[a];
    const pb = particles[b];
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const c = {
      a, b, rest: Math.hypot(dx, dy), stiff, breakAt,
      body: body ?? null, dead: false, strain: 0,
    };
    constraints.push(c);
    return constraints.length - 1;
  }

  function spawnDust(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const v = (0.3 + Math.random() * 0.7) * speed;
      dust.push({
        x, y,
        vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - speed * 0.4,
        life: 0.5 + Math.random() * 0.5, maxLife: 1,
        size: 2 + Math.random() * 3, color,
      });
    }
    for (const d of dust) d.maxLife = Math.max(d.maxLife, d.life);
  }

  function breakConstraint(index) {
    const c = constraints[index];
    if (c.dead) return;
    c.dead = true;
    brokenCount += 1;
    const pa = particles[c.a];
    const pb = particles[c.b];
    const mx = (pa.x + pb.x) / 2;
    const my = (pa.y + pb.y) / 2;
    const color = c.body && c.body.dustColor ? c.body.dustColor : '#c9a06a';
    spawnDust(mx, my, color, 6, 90);
    if (c.body) {
      c.body.strain = 1;
      c.body.brokenLinks += 1;
    }
  }

  function satisfyConstraint(c) {
    const pa = particles[c.a];
    const pb = particles[c.b];
    if (pa.dead || pb.dead) return;
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return;
    const diff = (dist - c.rest) / dist;
    const wSum = pa.invMass + pb.invMass;
    if (wSum === 0) return;
    const scale = diff * c.stiff;
    const offX = dx * scale;
    const offY = dy * scale;
    pa.x += offX * (pa.invMass / wSum);
    pa.y += offY * (pa.invMass / wSum);
    pb.x -= offX * (pb.invMass / wSum);
    pb.y -= offY * (pb.invMass / wSum);
  }

  function collideGround(p, groundY, gap) {
    if (p.y + p.radius > groundY) {
      // Inside the bridge gap there is no ground: the particle falls into the pit.
      if (gap && p.x > gap.x0 && p.x < gap.x1) {
        if (p.y + p.radius > FIELD.height) {
          p.y = FIELD.height - p.radius;
          p.py = p.y;
          dampHorizontal(p, 0.6);
        }
        return;
      }
      const vy = p.y - p.py;
      p.y = groundY - p.radius;
      if (vy > 0) p.py = p.y + vy * p.restitution;
      dampHorizontal(p, p.friction);
    }
    if (p.x - p.radius < 0) {
      p.x = p.radius;
    } else if (p.x + p.radius > FIELD.width) {
      p.x = FIELD.width - p.radius;
    }
    if (p.y - p.radius < 0) {
      p.y = p.radius;
      p.py = p.y;
    }
  }

  function dampHorizontal(p, friction) {
    const vx = (p.x - p.px) * (1 - friction);
    p.px = p.x - vx;
  }

  function collideParticles() {
    // Broad phase: a uniform grid so only neighbours are tested.
    const grid = new Map();
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.dead) continue;
      const cx = Math.floor(p.x / CELL);
      const cy = Math.floor(p.y / CELL);
      const key = cx + ',' + cy;
      let cell = grid.get(key);
      if (!cell) {
        cell = [];
        grid.set(key, cell);
      }
      cell.push(i);
    }
    for (const [key, cell] of grid) {
      const [cx, cy] = key.split(',').map(Number);
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          const other = grid.get((cx + dx) + ',' + (cy + dy));
          if (!other) continue;
          for (const i of cell) {
            for (const j of other) {
              if (j <= i) continue;
              resolvePair(particles[i], particles[j]);
            }
          }
        }
      }
    }
  }

  function resolvePair(a, b) {
    if (a.dead || b.dead) return;
    if (a.body === b.body && a.body !== null) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const minDist = a.radius + b.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq >= minDist * minDist || distSq === 0) return;
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = minDist - dist;
    const wSum = a.invMass + b.invMass;
    if (wSum === 0) return;
    const pushA = overlap * (a.invMass / wSum);
    const pushB = overlap * (b.invMass / wSum);
    a.x -= nx * pushA;
    a.y -= ny * pushA;
    b.x += nx * pushB;
    b.y += ny * pushB;
    // Friction: bleed off the relative sliding velocity along the contact
    // tangent, so stacked boxes grip instead of sliding off each other.
    const rvx = (b.x - b.px) - (a.x - a.px);
    const rvy = (b.y - b.py) - (a.y - a.py);
    const tx = -ny;
    const ty = nx;
    const relTan = rvx * tx + rvy * ty;
    const mu = 0.9;
    const j = (relTan * mu) / wSum;
    a.px -= tx * j * a.invMass;
    a.py -= ty * j * a.invMass;
    b.px += tx * j * b.invMass;
    b.py += ty * j * b.invMass;
    // A hard hit throws a little dust, so impacts read on screen.
    const impact = Math.abs((b.x - b.px) - (a.x - a.px)) + Math.abs((b.y - b.py) - (a.y - a.py));
    if (impact > 6 && Math.random() < 0.3) {
      spawnDust((a.x + b.x) / 2, (a.y + b.y) / 2, '#d8cdb8', 2, 50);
    }
  }

  // A particle against one edge of a box: the flat contact that makes
  // stacking stable. Corner circles alone are ball bearings; a corner
  // resting on a full edge cannot roll off it. The push runs along the
  // edge's OUTWARD normal (away from the box interior), so a particle
  // that starts exactly on the edge and dips a hair inside is pushed
  // back out instead of through the box. A corner sits at the junction
  // of two edges, so the endpoint is handled once only (the "a" end),
  // as a circle against that corner — otherwise two edges shove it
  // diagonally and the stack explodes.
  function collideEdge(p, a, b, nx, ny) {
    if (p.dead || a.dead || b.dead) return;
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const apx = p.x - a.x;
    const apy = p.y - a.y;
    const lenSq = abx * abx + aby * aby;
    if (lenSq === 0) return;
    let t = (apx * abx + apy * aby) / lenSq;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    if (t > 0.95) return;
    if (t < 0.05) {
      // At the "a" corner: a circle against that corner point.
      const dx = p.x - a.x;
      const dy = p.y - a.y;
      const minDist = p.radius + a.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist) return;
      const wSum = p.invMass + a.invMass;
      if (wSum === 0) return;
      if (distSq === 0) {
        p.x += nx * minDist * (p.invMass / wSum);
        p.y += ny * minDist * (p.invMass / wSum);
        a.x -= nx * minDist * (a.invMass / wSum);
        a.y -= ny * minDist * (a.invMass / wSum);
        return;
      }
      const dist = Math.sqrt(distSq);
      const ux = dx / dist;
      const uy = dy / dist;
      const overlap = minDist - dist;
      p.x += ux * overlap * (p.invMass / wSum);
      p.y += uy * overlap * (p.invMass / wSum);
      a.x -= ux * overlap * (a.invMass / wSum);
      a.y -= uy * overlap * (a.invMass / wSum);
      return;
    }
    const qx = a.x + abx * t;
    const qy = a.y + aby * t;
    // Signed distance from the edge along the outward normal: positive is
    // outside the box, negative is inside (penetrating).
    const signedDist = (p.x - qx) * nx + (p.y - qy) * ny;
    const minDist = p.radius;
    if (signedDist >= minDist) return;
    const overlap = minDist - signedDist;
    const wP = p.invMass;
    const wA = a.invMass * (1 - t);
    const wB = b.invMass * t;
    const wSum = wP + wA + wB;
    if (wSum === 0) return;
    p.x += nx * overlap * (wP / wSum);
    p.y += ny * overlap * (wP / wSum);
    a.x -= nx * overlap * (wA / wSum);
    a.y -= ny * overlap * (wA / wSum);
    b.x -= nx * overlap * (wB / wSum);
    b.y -= ny * overlap * (wB / wSum);
    // Friction along the edge: bleed off the sliding velocity so a block
    // resting on another block's edge stays put instead of sliding off.
    // Particle-only: it damps the particle's slide without pushing the edge,
    // which keeps the sign trivially correct (it can only slow the slide).
    const edgeLen = Math.sqrt(lenSq);
    const tx = abx / edgeLen;
    const ty = aby / edgeLen;
    const evx = (a.x - a.px) * (1 - t) + (b.x - b.px) * t;
    const evy = (a.y - a.py) * (1 - t) + (b.y - b.py) * t;
    const relTan = ((p.x - p.px) - evx) * tx + ((p.y - p.py) - evy) * ty;
    const mu = 0.5;
    p.px += tx * mu * relTan;
    p.py += ty * mu * relTan;
  }

  function collideEdges() {
    const grid = new Map();
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.dead) continue;
      const cx = Math.floor(p.x / CELL);
      const cy = Math.floor(p.y / CELL);
      const key = cx + ',' + cy;
      let cell = grid.get(key);
      if (!cell) {
        cell = [];
        grid.set(key, cell);
      }
      cell.push(i);
    }
    for (const body of bodies) {
      if (body.dead || body.kind !== 'box' || !body.edges) continue;
      // The box centroid: the outward normal of an edge is the perpendicular
      // that points away from it.
      let ccx = 0;
      let ccy = 0;
      for (const i of body.particles) {
        ccx += particles[i].x;
        ccy += particles[i].y;
      }
      ccx /= body.particles.length;
      ccy /= body.particles.length;
      for (const [ia, ib] of body.edges) {
        const a = particles[ia];
        const b = particles[ib];
        if (a.dead || b.dead) continue;
        const ex = b.x - a.x;
        const ey = b.y - a.y;
        const eLen = Math.hypot(ex, ey);
        if (eLen === 0) continue;
        // Two unit normals; pick the one pointing away from the centroid.
        let nx = -ey / eLen;
        let ny = ex / eLen;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        if ((ccx - mx) * nx + (ccy - my) * ny > 0) {
          nx = -nx;
          ny = -ny;
        }
        const minX = Math.min(a.x, b.x) - 32;
        const maxX = Math.max(a.x, b.x) + 32;
        const minY = Math.min(a.y, b.y) - 32;
        const maxY = Math.max(a.y, b.y) + 32;
        const c0x = Math.floor(minX / CELL);
        const c1x = Math.floor(maxX / CELL);
        const c0y = Math.floor(minY / CELL);
        const c1y = Math.floor(maxY / CELL);
        const seen = new Set();
        for (let cx = c0x; cx <= c1x; cx += 1) {
          for (let cy = c0y; cy <= c1y; cy += 1) {
            const cell = grid.get(cx + ',' + cy);
            if (!cell) continue;
            for (const j of cell) {
              if (seen.has(j)) continue;
              seen.add(j);
              const p = particles[j];
              if (p.body === body) continue;
              collideEdge(p, a, b, nx, ny);
            }
          }
        }
      }
    }
  }

  // Boxes tip because a point contact cannot resist torque. Damp most of
  // each box's spin every substep: a box keeps its heading, still falls,
  // slides and can be shoved apart, but it does not roll off a stack from
  // a nudge. A hard hit still topples it (the damping is per-substep, so
  // a large impulse wins for a moment).
  function dampBoxRotation() {
    for (const body of bodies) {
      if (body.dead || body.kind !== 'box' || !body.particles) continue;
      const pts = body.particles.map((i) => particles[i]);
      let ccx = 0;
      let ccy = 0;
      let cvx = 0;
      let cvy = 0;
      for (const p of pts) {
        ccx += p.x;
        ccy += p.y;
        cvx += p.x - p.px;
        cvy += p.y - p.py;
      }
      const n = pts.length;
      ccx /= n;
      ccy /= n;
      cvx /= n;
      cvy /= n;
      let omega = 0;
      for (const p of pts) {
        const rx = p.x - ccx;
        const ry = p.y - ccy;
        const vx = (p.x - p.px) - cvx;
        const vy = (p.y - p.py) - cvy;
        const rSq = rx * rx + ry * ry;
        if (rSq === 0) continue;
        omega += (rx * vy - ry * vx) / rSq;
      }
      omega /= n;
      const f = 0.8;
      for (const p of pts) {
        const rx = p.x - ccx;
        const ry = p.y - ccy;
        const vrx = -omega * ry;
        const vry = omega * rx;
        p.px += f * vrx;
        p.py += f * vry;
      }
    }
  }

  function integrate(dt) {
    const dtSq = dt * dt;
    for (const p of particles) {
      if (p.dead || p.invMass === 0) continue;
      const vx = (p.x - p.px) * AIR_DAMPING;
      const vy = (p.y - p.py) * AIR_DAMPING;
      const nx = p.x + vx + p.ax * dtSq;
      const ny = p.y + vy + (p.ay + GRAVITY) * dtSq;
      p.travelled += Math.abs(nx - p.x);
      p.px = p.x;
      p.py = p.y;
      p.x = nx;
      p.y = ny;
      p.ax = 0;
      p.ay = 0;
    }
  }

  function step(dt, groundY, gap) {
    const sub = dt / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s += 1) {
      integrate(sub);
      for (let iter = 0; iter < ITERATIONS; iter += 1) {
        for (const c of constraints) {
          if (!c.dead) satisfyConstraint(c);
        }
      }
      // Break anything stretched past its limit, after the solver has run.
      for (let i = 0; i < constraints.length; i += 1) {
        const c = constraints[i];
        if (c.dead) continue;
        const pa = particles[c.a];
        const pb = particles[c.b];
        if (pa.dead || pb.dead) continue;
        const dist = Math.hypot(pb.x - pa.x, pb.y - pa.y);
        const strain = c.rest > 0 ? Math.abs(dist - c.rest) / c.rest : 0;
        c.strain = strain;
        if (strain > c.breakAt) breakConstraint(i);
      }
      for (const p of particles) {
        if (!p.dead) collideGround(p, groundY, gap);
      }
      collideParticles();
      dampBoxRotation();
    }
    for (let i = dust.length - 1; i >= 0; i -= 1) {
      const d = dust[i];
      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 500 * dt;
      if (d.life <= 0) dust.splice(i, 1);
    }
  }

  /** A radial blast: shove particles away and snap constraints inside the radius. */
  function explode(x, y, radius, power) {
    let hit = 0;
    for (const p of particles) {
      if (p.dead || p.invMass === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > radius || dist === 0) continue;
      const falloff = 1 - dist / radius;
      const kick = power * falloff;
      p.px = p.x - (dx / dist) * kick * 0.016;
      p.py = p.y - (dy / dist) * kick * 0.016 - kick * 0.008;
      hit += 1;
    }
    for (let i = 0; i < constraints.length; i += 1) {
      const c = constraints[i];
      if (c.dead) continue;
      const pa = particles[c.a];
      const pb = particles[c.b];
      const mx = (pa.x + pb.x) / 2;
      const my = (pa.y + pb.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius * 0.8) breakConstraint(i);
    }
    spawnDust(x, y, '#f5d76e', 26, 320);
    spawnDust(x, y, '#8f8f8f', 18, 200);
    return hit;
  }

  // A box is 8 particles: 4 corners + 4 edge midpoints. The midpoints give
  // each edge three contact points instead of two, so a box resting on
  // another box has a flat, stable footing (a tripod, not a ball bearing)
  // and does not roll off. The renderer still draws the box from the four
  // corners (body.corners); the midpoints are physics only.
  function addBox(cx, cy, w, h, invMass, breakAt, material, dustColor) {
    const hw = w / 2;
    const hh = h / 2;
    const body = { kind: 'box', material, dustColor, strain: 0, brokenLinks: 0, dead: false, w, h };
    const c = [
      addParticle(cx - hw, cy - hh, invMass, CORNER_RADIUS, material),
      addParticle(cx + hw, cy - hh, invMass, CORNER_RADIUS, material),
      addParticle(cx + hw, cy + hh, invMass, CORNER_RADIUS, material),
      addParticle(cx - hw, cy + hh, invMass, CORNER_RADIUS, material),
    ];
    const m = [
      addParticle(cx, cy - hh, invMass, CORNER_RADIUS, material),
      addParticle(cx + hw, cy, invMass, CORNER_RADIUS, material),
      addParticle(cx, cy + hh, invMass, CORNER_RADIUS, material),
      addParticle(cx - hw, cy, invMass, CORNER_RADIUS, material),
    ];
    for (const i of [...c, ...m]) particles[i].body = body;
    body.corners = c;
    body.particles = [...c, ...m];
    body.constraints = [
      addConstraint(c[0], m[0], 1, breakAt, body),
      addConstraint(m[0], c[1], 1, breakAt, body),
      addConstraint(c[1], m[1], 1, breakAt, body),
      addConstraint(m[1], c[2], 1, breakAt, body),
      addConstraint(c[2], m[2], 1, breakAt, body),
      addConstraint(m[2], c[3], 1, breakAt, body),
      addConstraint(c[3], m[3], 1, breakAt, body),
      addConstraint(m[3], c[0], 1, breakAt, body),
      addConstraint(c[0], c[2], 1, breakAt, body),
      addConstraint(c[1], c[3], 1, breakAt, body),
      addConstraint(m[0], m[2], 1, breakAt, body),
      addConstraint(m[1], m[3], 1, breakAt, body),
    ];
    bodies.push(body);
    return body;
  }

  function addBall(cx, cy, r, invMass, material, dustColor) {
    const body = { kind: material === 'wheel' ? 'wheel' : 'ball', material, dustColor, strain: 0, brokenLinks: 0, dead: false, r };
    const idx = addParticle(cx, cy, invMass, r, material);
    particles[idx].body = body;
    particles[idx].friction = material === 'wheel' ? 0.02 : 0.08;
    particles[idx].restitution = material === 'wheel' ? 0.1 : 0.35;
    body.particles = [idx];
    body.constraints = [];
    bodies.push(body);
    return body;
  }

  function addRope(x1, y1, x2, y2, invMass, breakAt) {
    const body = { kind: 'rope', material: 'rope', dustColor: '#d8c08a', strain: 0, brokenLinks: 0, dead: false };
    const length = Math.hypot(x2 - x1, y2 - y1);
    const segments = Math.max(2, Math.round(length / 14));
    const idx = [];
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      // A little sag so a fresh rope hangs instead of lying dead straight.
      const sag = Math.sin(t * Math.PI) * 10;
      idx.push(addParticle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + sag, invMass, 3, 'rope'));
    }
    for (const i of idx) particles[i].body = body;
    body.particles = idx;
    body.constraints = [];
    for (let i = 0; i < segments; i += 1) {
      body.constraints.push(addConstraint(idx[i], idx[i + 1], 1, breakAt, body));
    }
    bodies.push(body);
    return body;
  }

  function attachRopeEnd(ropeBody, endIndex, targetParticle) {
    const end = ropeBody.particles[endIndex];
    ropeBody.constraints.push(addConstraint(end, targetParticle, 1, 0.28, ropeBody));
  }

  function pinParticle(index) {
    particles[index].invMass = 0;
  }

  function removeBody(body) {
    if (body.dead) return;
    body.dead = true;
    for (const i of body.particles) particles[i].dead = true;
    for (const i of body.constraints) constraints[i].dead = true;
    const cx = body.particles.length > 0 ? particles[body.particles[0]].x : 0;
    const cy = body.particles.length > 0 ? particles[body.particles[0]].y : 0;
    spawnDust(cx, cy, body.dustColor || '#c9a06a', 8, 120);
  }

  function liveBodies() {
    return bodies.filter((b) => !b.dead);
  }

  return {
    particles, constraints, bodies, dust,
    addParticle, addConstraint, addBox, addBall, addRope,
    attachRopeEnd, pinParticle, removeBody, liveBodies,
    step, explode, spawnDust,
    get brokenCount() { return brokenCount; },
  };
}
