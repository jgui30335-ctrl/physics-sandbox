// The game's rules and state, with no drawing and no browser in it: the modes,
// the goals, placing and erasing parts, the test actions, and win/lose. step()
// advances one fixed step and the caller reads `state` to draw and to show the
// result. Nothing here allocates after createWorld returns.
import {
  BOMBS_PER_RUN, BRIDGE_HOLD_SECONDS, FIELD, FLAG_X, GAP, GRID, MODES,
  PARTS, STEEL_BALL, VEHICLE_TIME_LIMIT, WRECKING_BALL,
} from './config.js';
import { createEngine } from './physics.js';

export const STATUS_PLAYING = 'playing';
export const STATUS_WON = 'won';
export const STATUS_LOST = 'lost';

function snap(value) {
  return Math.round(value / GRID) * GRID;
}

function nearestParticle(engine, x, y, maxDist) {
  let best = -1;
  let bestDist = maxDist;
  for (let i = 0; i < engine.particles.length; i += 1) {
    const p = engine.particles[i];
    if (p.dead || p.invMass === 0) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

function bodyAt(engine, x, y) {
  let best = null;
  let bestDist = 48;
  for (const body of engine.bodies) {
    if (body.dead) continue;
    for (const i of body.particles) {
      const p = engine.particles[i];
      if (p.dead) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = body;
      }
    }
  }
  return best;
}

export function createWorld(random) {
  const engine = createEngine();
  const state = {
    mode: 'free',
    status: STATUS_PLAYING,
    message: '',
    timer: 0,
    holdTimer: 0,
    elapsed: 0,
    partsPlaced: 0,
    bombsLeft: BOMBS_PER_RUN,
    vehicleRunning: false,
    testDropped: false,
    steelBall: null,
    wreckingBall: null,
  };
  let bombs = [];

  function goalText() {
    const mode = MODES.find((m) => m.id === state.mode);
    return mode ? mode.goal : '';
  }

  function setStatus(status, message) {
    state.status = status;
    state.message = message;
  }

  function buildTower() {
    // A tower of wood and metal blocks on the right, for demolition.
    const baseX = 980;
    for (let row = 0; row < 6; row += 1) {
      const y = FIELD.groundY - 30 - row * 60;
      const count = row < 2 ? 3 : row < 4 ? 2 : 1;
      for (let col = 0; col < count; col += 1) {
        const x = baseX + (col - (count - 1) / 2) * 62;
        const def = row % 2 === 0 ? PARTS.woodBlock : PARTS.metalBlock;
        const body = engine.addBox(x, y, def.w, def.h, def.invMass, def.breakAt, def.material, def.material === 'metal' ? '#b9c2cc' : '#c9a06a');
        body.player = false;
        body.isTower = true;
      }
    }
  }

  function setMode(modeId) {
    // Wipe the engine and rebuild the mode's fixed setup.
    for (const body of engine.liveBodies()) engine.removeBody(body);
    engine.dust.length = 0;
    bombs = [];
    state.mode = modeId;
    state.status = STATUS_PLAYING;
    state.message = '';
    state.timer = 0;
    state.holdTimer = 0;
    state.elapsed = 0;
    state.partsPlaced = 0;
    state.bombsLeft = BOMBS_PER_RUN;
    state.vehicleRunning = false;
    state.testDropped = false;
    state.steelBall = null;
    state.wreckingBall = null;
    if (modeId === 'demolition') buildTower();
  }

  function placePart(partId, x, y) {
    const def = PARTS[partId];
    if (!def) return null;
    const sx = snap(x);
    // Start a hair above the snapped spot so the part settles onto what is
    // below it instead of spawning already overlapped with it (an overlap
    // at spawn squeezes the box and the diagonals shove it sideways).
    const sy = snap(y) - 3;
    let body = null;
    if (def.kind === 'box') {
      body = engine.addBox(sx, sy, def.w, def.h, def.invMass, def.breakAt, def.material, def.material === 'metal' ? '#b9c2cc' : '#c9a06a');
    } else if (def.kind === 'ball' || def.kind === 'wheel') {
      body = engine.addBall(sx, sy, def.r, def.invMass, def.material, def.material === 'wheel' ? '#8f8f8f' : '#e5534b');
    } else {
      return null;
    }
    body.player = true;
    body.partId = partId;
    state.partsPlaced += 1;
    return body;
  }

  function placeBomb(x, y) {
    if (state.bombsLeft <= 0) return null;
    const body = engine.addBall(snap(x), snap(y), 14, 0.5, 'bomb', '#8f8f8f');
    body.player = true;
    body.partId = 'bomb';
    body.fuse = 1.2;
    bombs.push(body);
    state.bombsLeft -= 1;
    state.partsPlaced += 1;
    return body;
  }

  function placeRope(x1, y1, x2, y2) {
    const def = PARTS.rope;
    const body = engine.addRope(x1, y1, x2, y2, def.invMass, def.breakAt);
    body.player = true;
    body.partId = 'rope';
    // Tie each end to the nearest body, or pin it in the air as an anchor.
    const ends = [0, body.particles.length - 1];
    const points = [[x1, y1], [x2, y2]];
    for (let e = 0; e < 2; e += 1) {
      const target = nearestParticle(engine, points[e][0], points[e][1], 55);
      if (target >= 0 && engine.particles[target].body !== body) {
        engine.attachRopeEnd(body, ends[e], target);
      } else {
        engine.pinParticle(body.particles[ends[e]]);
      }
    }
    state.partsPlaced += 1;
    return body;
  }

  function eraseAt(x, y) {
    const body = bodyAt(engine, x, y);
    if (!body || !body.player) return false;
    if (body.partId === 'bomb') {
      bombs = bombs.filter((b) => b !== body);
      state.bombsLeft += 1;
    }
    engine.removeBody(body);
    return true;
  }

  function clearAll() {
    for (const body of engine.liveBodies()) {
      if (body.player) engine.removeBody(body);
    }
    bombs = [];
    state.bombsLeft = BOMBS_PER_RUN;
    state.status = STATUS_PLAYING;
    state.message = '';
    state.timer = 0;
    state.holdTimer = 0;
    state.vehicleRunning = false;
    state.testDropped = false;
    if (state.steelBall) {
      engine.removeBody(state.steelBall);
      state.steelBall = null;
    }
    if (state.wreckingBall) {
      engine.removeBody(state.wreckingBall);
      state.wreckingBall = null;
    }
  }

  function dropWreckingBall() {
    if (state.wreckingBall) engine.removeBody(state.wreckingBall);
    // Drop it over the middle of what the player built, or the field centre.
    let cx = FIELD.width / 2;
    const live = engine.liveBodies().filter((b) => b.player);
    if (live.length > 0) {
      let sum = 0;
      let count = 0;
      for (const b of live) {
        for (const i of b.particles) {
          sum += engine.particles[i].x;
          count += 1;
        }
      }
      if (count > 0) cx = sum / count;
    }
    const body = engine.addBall(cx, 80, WRECKING_BALL.r, WRECKING_BALL.invMass, 'steel', '#8f8f8f');
    body.player = false;
    body.partId = 'wrecking';
    state.wreckingBall = body;
    state.testDropped = true;
  }

  function dropSteelBall() {
    if (state.steelBall) engine.removeBody(state.steelBall);
    const body = engine.addBall((GAP.x0 + GAP.x1) / 2, 300, STEEL_BALL.r, STEEL_BALL.invMass, 'steel', '#8f8f8f');
    body.player = false;
    body.partId = 'steel';
    state.steelBall = body;
    state.testDropped = true;
    state.holdTimer = 0;
  }

  function primaryAction() {
    if (state.status !== STATUS_PLAYING) {
      // After a win or a loss, the same button resets the attempt.
      if (state.mode === 'bridge' || state.mode === 'vehicle') setMode(state.mode);
      else clearAll();
      return;
    }
    if (state.mode === 'free') dropWreckingBall();
    else if (state.mode === 'bridge') dropSteelBall();
    else if (state.mode === 'vehicle') state.vehicleRunning = true;
  }

  function attachWheels() {
    // Each wheel is bolted to the chassis with two axle links, so a vehicle
    // holds together and the motor can drag the body along.
    const boxes = engine.liveBodies().filter((b) => b.kind === 'box' && b.player);
    const wheels = engine.liveBodies().filter((b) => b.kind === 'wheel' && b.player);
    for (const wheel of wheels) {
      if (wheel.axled) continue;
      const wp = engine.particles[wheel.particles[0]];
      let bestBox = null;
      let bestDist = 130;
      for (const box of boxes) {
        for (const i of box.particles) {
          const p = engine.particles[i];
          const d = Math.hypot(p.x - wp.x, p.y - wp.y);
          if (d < bestDist) {
            bestDist = d;
            bestBox = box;
          }
        }
      }
      if (!bestBox) continue;
      // The two lowest corners of the chassis become the axle mounts.
      const corners = (bestBox.corners || bestBox.particles)
        .map((i) => engine.particles[i])
        .sort((a, b) => b.y - a.y)
        .slice(0, 2);
      const wheelIndex = wheel.particles[0];
      for (const corner of corners) {
        const ci = engine.particles.indexOf(corner);
        wheel.constraints.push(engine.addConstraint(wheelIndex, ci, 1, 0.4, wheel));
      }
      wheel.axled = true;
    }
  }

  function step(dt) {
    state.elapsed += dt;
    if (state.mode === 'vehicle' && state.vehicleRunning) {
      attachWheels();
      // The motor drives every wheel forward; the axles drag the chassis.
      for (const body of engine.liveBodies()) {
        if (body.kind !== 'wheel') continue;
        const p = engine.particles[body.particles[0]];
        if (p.invMass === 0) continue;
        p.ax += 1200;
      }
      state.timer += dt;
      // Win when a chassis box crosses the flag.
      for (const body of engine.liveBodies()) {
        if (body.kind !== 'box') continue;
        for (const i of body.particles) {
          if (engine.particles[i].x > FLAG_X) {
            setStatus(STATUS_WON, '到旗子了！这辆车能跑。');
            return;
          }
        }
      }
      if (state.timer > VEHICLE_TIME_LIMIT) {
        setStatus(STATUS_LOST, '时间到，没到旗子。再搭一辆试试。');
      }
    }
    if (state.mode === 'bridge' && state.testDropped && state.steelBall && !state.steelBall.dead) {
      const p = engine.particles[state.steelBall.particles[0]];
      if (p.y > FIELD.groundY + 25) {
        setStatus(STATUS_LOST, '桥塌了，铁球掉进断口了。再加固一下。');
        return;
      }
      // The ball is on the bridge once it has fallen to near the deck.
      if (p.y > 480 && p.y < FIELD.groundY) {
        state.holdTimer += dt;
        if (state.holdTimer >= BRIDGE_HOLD_SECONDS) {
          setStatus(STATUS_WON, '桥撑住了 3 秒！过关。');
          return;
        }
      }
    }
    if (state.mode === 'demolition') {
      // Fuse down every live bomb; a spent one blows up where it sits.
      for (let i = bombs.length - 1; i >= 0; i -= 1) {
        const bomb = bombs[i];
        if (bomb.dead) {
          bombs.splice(i, 1);
          continue;
        }
        bomb.fuse -= dt;
        if (bomb.fuse <= 0) {
          const p = engine.particles[bomb.particles[0]];
          engine.explode(p.x, p.y, 190, 900);
          engine.removeBody(bomb);
          bombs.splice(i, 1);
        }
      }
      // The tower is down when no tower block is left standing tall.
      const tower = engine.liveBodies().filter((b) => b.isTower);
      if (tower.length > 0) {
        let top = FIELD.groundY;
        for (const b of tower) {
          for (const i of b.particles) top = Math.min(top, engine.particles[i].y);
        }
        if (top > FIELD.groundY - 140) {
          setStatus(STATUS_WON, '塔倒了！拆得漂亮。');
          return;
        }
      }
      if (state.bombsLeft === 0 && bombs.length === 0 && state.status === STATUS_PLAYING) {
        // No bombs left: give the rubble a moment to settle, then judge.
        state.timer += dt;
        if (state.timer > 2) {
          const towerNow = engine.liveBodies().filter((b) => b.isTower);
          let top = FIELD.groundY;
          for (const b of towerNow) {
            for (const i of b.particles) top = Math.min(top, engine.particles[i].y);
          }
          if (top <= FIELD.groundY - 140) setStatus(STATUS_WON, '塔倒了！拆得漂亮。');
          else setStatus(STATUS_LOST, '炸弹用完了，塔还站着。再来一次。');
        }
      }
    }
    const gap = state.mode === 'bridge' ? GAP : null;
    engine.step(dt, FIELD.groundY, gap);
  }

  function reset() {
    setMode(state.mode);
  }

  setMode('free');

  return {
    state, engine,
    goalText, setMode, placePart, placeBomb, placeRope, eraseAt, clearAll,
    primaryAction, reset, step,
    get gap() { return state.mode === 'bridge' ? GAP : null; },
  };
}
