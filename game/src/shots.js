// The screenshot scenes behind ?shot=cover|collapse|bridge|vehicle. Each one
// builds a real scene with the same place calls a player uses, then plays the
// real rules forward for a fixed number of steps, so the frame is what the
// game really looks like and the same seed always gives the same frame.
import { FIELD, GAP, STEP } from './config.js';

function buildTower(world, baseX, rows, width) {
  for (let row = 0; row < rows; row += 1) {
    const y = FIELD.groundY - 30 - row * 60;
    const count = row < 2 ? width : Math.max(1, width - 1);
    for (let col = 0; col < count; col += 1) {
      const x = baseX + (col - (count - 1) / 2) * 62;
      world.placePart(row % 2 === 0 ? 'woodBlock' : 'metalBlock', x, y);
    }
  }
}

function buildVehicle(world, x) {
  // Chassis up on two wheels; attachWheels bolts the axles when it drives.
  world.placePart('woodBlock', x, FIELD.groundY - 90);
  world.placePart('wheel', x - 30, FIELD.groundY - 24);
  world.placePart('wheel', x + 30, FIELD.groundY - 24);
}

function runSteps(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP);
}

export function stageShot(name, world) {
  if (name === 'collapse') {
    world.setMode('free');
    buildTower(world, 640, 7, 2);
    // Pull the bottom-left block out and let the tower start to topple.
    world.eraseAt(640 - 31, FIELD.groundY - 30);
    runSteps(world, 0.85);
    return;
  }
  if (name === 'bridge') {
    world.setMode('bridge');
    // Four planks over the gap (540-740): two on the deck with ends on the
    // ledges, two more layered over the joints, then the steel ball.
    world.placePart('woodPlank', 600, FIELD.groundY - 10);
    world.placePart('woodPlank', 680, FIELD.groundY - 10);
    world.placePart('woodPlank', 640, FIELD.groundY - 32);
    world.placePart('woodPlank', 600, FIELD.groundY - 54);
    runSteps(world, 1.0);
    world.primaryAction();
    // Step until the ball settles on the bridge (or the run ends, or 6 s
    // pass): the shot should show the weight resting on the bridge with
    // the hold timer running, not the first bounce off it.
    let waited = 0;
    while (waited < 6) {
      runSteps(world, 0.1);
      waited += 0.1;
      const st = world.state;
      if (st.status !== 'playing') break;
      const ball = st.steelBall;
      if (ball) {
        const p = world.engine.particles[ball.particles[0]];
        const speed = Math.hypot((p.x - p.px) / STEP, (p.y - p.py) / STEP);
        if (p.y > 480 && p.y < FIELD.groundY && speed < 60 && st.holdTimer >= 1.2) break;
      }
    }
    return;
  }
  if (name === 'vehicle') {
    world.setMode('vehicle');
    buildVehicle(world, 500);
    runSteps(world, 0.5);
    world.primaryAction();
    runSteps(world, 1.6);
    return;
  }
  // Cover: a busy free-play scene, all of it standing on the ground — a
  // vehicle, a wall of blocks, a ball, a metal block and a sagging rope.
  world.setMode('free');
  buildVehicle(world, 250);
  world.placePart('woodBlock', 450, FIELD.groundY - 30);
  world.placePart('woodBlock', 510, FIELD.groundY - 30);
  world.placePart('woodBlock', 570, FIELD.groundY - 30);
  world.placePart('metalBlock', 630, FIELD.groundY - 30);
  world.placePart('ball', 720, FIELD.groundY - 18);
  world.placePart('woodBlock', 880, FIELD.groundY - 30);
  world.placePart('woodBlock', 1020, FIELD.groundY - 30);
  world.placeRope(880, FIELD.groundY - 120, 1020, FIELD.groundY - 120);
  runSteps(world, 2.0);
}
