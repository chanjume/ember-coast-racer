// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. The whole
// circuit is always in view, so the track is recognisable in a single screenshot: grass and sand,
// the lagoon under the narrow bridge, asphalt with edge lines and a dashed centre, red-and-white
// curbs on the corners, and the chequered start/finish line. Flat canvas shapes and text only.
import { FIELD, FONT, LAPS, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, line: 34, bottom: 76 };
const PLACES = ['1st', '2nd', '3rd', '4th'];

export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let edges = null;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight ? '700 ' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  /** Static track geometry, computed once: asphalt edges, curb blocks and the bridge planks. */
  function buildEdges(track) {
    const { points, count } = track;
    const left = [];
    const right = [];
    const curbs = [];
    const planks = [];
    for (let i = 0; i < count; i += 1) {
      const p = points[i];
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const half = p.width / 2;
      left.push([p.x + nx * half, p.y + ny * half]);
      right.push([p.x - nx * half, p.y - ny * half]);
      if (p.curve > 0.3 && i % 14 < 7) {
        curbs.push({ x: p.x + nx * (half + 2), y: p.y + ny * (half + 2), angle: p.angle, red: i % 28 < 14 });
        curbs.push({ x: p.x - nx * (half + 2), y: p.y - ny * (half + 2), angle: p.angle, red: i % 28 >= 14 });
      }
      if (p.width < 80 && i % 6 === 0) planks.push({ x: p.x, y: p.y, angle: p.angle });
    }
    return { left, right, curbs, planks };
  }

  function trace(points, close) {
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i][0], points[i][1]);
    if (close) context.closePath();
  }

  function drawGround(state) {
    const track = state.track;
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mowing stripes, for a sense of scale.
    context.fillStyle = PALETTE.grassDark;
    for (let x = 0; x < FIELD.width; x += 160) context.fillRect(x, 0, 80, FIELD.height);
    // Sand fringe around the whole field, and the lagoon the bridge crosses.
    context.fillStyle = PALETTE.sand;
    context.fillRect(0, 0, FIELD.width, 14);
    context.fillRect(0, FIELD.height - 14, FIELD.width, 14);
    const lagoon = track.lagoon;
    context.fillStyle = PALETTE.seaDeep;
    roundRect(lagoon.x - 8, lagoon.y - 8, lagoon.width + 16, lagoon.height + 16, 36);
    context.fill();
    context.fillStyle = PALETTE.sea;
    roundRect(lagoon.x, lagoon.y, lagoon.width, lagoon.height, 30);
    context.fill();
    context.fillStyle = PALETTE.sand;
    context.fillRect(lagoon.x - 8, lagoon.y - 8, lagoon.width + 16, 10);
    context.fillRect(lagoon.x - 8, lagoon.y + lagoon.height - 2, lagoon.width + 16, 10);
  }

  function drawTrack(state) {
    const track = state.track;
    const { points, count } = track;
    if (edges === null) edges = buildEdges(track);
    // Asphalt: one filled ribbon between the two edges.
    context.fillStyle = PALETTE.asphalt;
    context.beginPath();
    context.moveTo(edges.left[0][0], edges.left[0][1]);
    for (let i = 1; i < count; i += 1) context.lineTo(edges.left[i][0], edges.left[i][1]);
    for (let i = count - 1; i >= 0; i -= 1) context.lineTo(edges.right[i][0], edges.right[i][1]);
    context.closePath();
    context.fill();
    // White edge lines.
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 3;
    trace(edges.left, true);
    context.stroke();
    trace(edges.right, true);
    context.stroke();
    // Dashed centre line.
    context.strokeStyle = PALETTE.centreLine;
    context.lineWidth = 3;
    context.setLineDash([18, 22]);
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < count; i += 1) context.lineTo(points[i].x, points[i].y);
    context.closePath();
    context.stroke();
    context.setLineDash([]);
    // Red-and-white curbs on the sharp corners.
    for (const curb of edges.curbs) {
      context.save();
      context.translate(curb.x, curb.y);
      context.rotate(curb.angle);
      context.fillStyle = curb.red ? PALETTE.curbRed : PALETTE.curbWhite;
      context.fillRect(-7, -5, 14, 10);
      context.restore();
    }
    // Wooden planks across the narrow bridge.
    context.strokeStyle = PALETTE.bridgePlank;
    context.lineWidth = 2;
    for (const plank of edges.planks) {
      const nx = -Math.sin(plank.angle);
      const ny = Math.cos(plank.angle);
      context.beginPath();
      context.moveTo(plank.x - nx * 30, plank.y - ny * 30);
      context.lineTo(plank.x + nx * 30, plank.y + ny * 30);
      context.stroke();
    }
    // Chequered start/finish line at sample 0.
    const p0 = points[0];
    const nx = -Math.sin(p0.angle);
    const ny = Math.cos(p0.angle);
    const half = p0.width / 2;
    const rows = 2;
    const cols = 8;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const along = (r - 0.5) * 7;
        const across = -half + (c + 0.5) * (p0.width / cols);
        context.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f2f2f2';
        context.fillRect(
          p0.x + Math.cos(p0.angle) * along + nx * across - 4,
          p0.y + Math.sin(p0.angle) * along + ny * across - 4,
          8, 8,
        );
      }
    }
  }

  function drawSmoke(state) {
    for (const p of state.smoke) {
      if (!p.active) continue;
      const alpha = 1 - p.life / p.maxLife;
      context.globalAlpha = alpha * (p.kind === 0 ? 0.55 : 0.45);
      context.fillStyle = p.kind === 0 ? PALETTE.smoke : PALETTE.dust;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawCar(car) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Player marker: a small white chevron above the player's car.
    if (car.isPlayer) {
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(0, -26);
      context.lineTo(-7, -36);
      context.lineTo(7, -36);
      context.closePath();
      context.fill();
    }
    context.fillStyle = '#101214';
    roundRect(-19, -11, 38, 22, 6);
    context.fill();
    context.fillStyle = car.spec.color;
    roundRect(-17, -9, 34, 18, 5);
    context.fill();
    context.fillStyle = car.spec.dark;
    roundRect(2, -8, 10, 16, 3);
    context.fill();
    context.fillStyle = '#bfe3f2';
    context.fillRect(-2, -7, 8, 14);
    context.fillStyle = '#101214';
    context.fillRect(12, -8, 3, 5);
    context.fillRect(12, 3, 3, 5);
    context.fillStyle = '#fff8c9';
    context.fillRect(16, -7, 2, 4);
    context.fillRect(16, 3, 2, 4);
    context.fillStyle = '#ffffff';
    context.font = `700 11px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(car.spec.number, -8, 4);
    context.restore();
  }

  function drawHud(state, best) {
    const player = state.cars[0];
    const kmh = Math.round(Math.abs(player.speed) * 0.55);
    context.textBaseline = 'top';
    // Lap, top left.
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 24, 16, 30, PALETTE.text, 'left', true);
    const lapLines = player.lapTimes.map((t, i) => `Lap ${i + 1}  ${formatTime(t * 1000)}`);
    for (let i = 0; i < lapLines.length; i += 1) {
      text(lapLines[i], 24, 54 + i * 22, 16, PALETTE.muted, 'left');
    }
    text(`Best lap  ${formatTime(best)}`, 24, 54 + lapLines.length * 22, 16, PALETTE.gold, 'left');
    // Speed, top centre.
    text(`${kmh}`, FIELD.width / 2 - 34, 8, 44, PALETTE.text, 'right', true);
    text('km/h', FIELD.width / 2 - 26, 22, 18, PALETTE.muted, 'left');
    // Brake warning: the hairpin is coming and the car is too fast for it.
    const ahead = state.track.points[(player.sample + 26) % state.track.count];
    if (!player.finished && player.speed > 240 && ahead.curve > 0.3) {
      text('BRAKE!', FIELD.width / 2, 62, 24, '#ff7a5c', 'center', true);
    }
    // Position, top right.
    const place = player.place ?? 4;
    text(PLACES[place - 1], FIELD.width - 24, 16, 30, player.place === 1 ? PALETTE.gold : PALETTE.text, 'right', true);
    text(`of 4  •  ${formatTime(state.elapsed * 1000)}`, FIELD.width - 24, 52, 16, PALETTE.muted, 'right');
    drawMinimap(state);
  }

  function drawMinimap(state) {
    const track = state.track;
    const b = track.bounds;
    const mw = 216;
    const mh = 132;
    const mx = FIELD.width - mw - 20;
    const my = FIELD.height - mh - 20;
    const scale = Math.min(mw / (b.maxX - b.minX), mh / (b.maxY - b.minY)) * 0.92;
    const ox = mx + (mw - (b.maxX - b.minX) * scale) / 2;
    const oy = my + (mh - (b.maxY - b.minY) * scale) / 2;
    context.globalAlpha = 0.82;
    context.fillStyle = PALETTE.panel;
    roundRect(mx - 8, my - 8, mw + 16, mh + 16, 10);
    context.fill();
    context.globalAlpha = 1;
    const px = (x) => ox + (x - b.minX) * scale;
    const py = (y) => oy + (y - b.minY) * scale;
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(px(track.points[0].x), py(track.points[0].y));
    for (let i = 1; i < track.count; i += 1) context.lineTo(px(track.points[i].x), py(track.points[i].y));
    context.closePath();
    context.stroke();
    for (const car of state.cars) {
      context.fillStyle = car.spec.color;
      context.beginPath();
      context.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      context.fill();
      if (car.isPlayer) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
  }

  function drawCountdown(state) {
    if (state.phase !== 'countdown') return;
    const elapsed = 3.6 - state.countdown;
    const lights = [0, 1, 2].map((i) => elapsed >= (i + 1) * 0.9);
    const go = elapsed >= 2.7;
    const cx = FIELD.width / 2;
    const cy = 128;
    context.fillStyle = 'rgba(10, 14, 11, 0.72)';
    roundRect(cx - 150, cy - 46, 300, 92, 14);
    context.fill();
    for (let i = 0; i < 3; i += 1) {
      context.fillStyle = lights[i] ? '#ff3b30' : '#3a2a28';
      context.beginPath();
      context.arc(cx - 90 + i * 90, cy, 26, 0, Math.PI * 2);
      context.fill();
    }
    if (go) text('GO!', cx, cy + 62, 40, '#7dff6a', 'center', true);
    else {
      const n = Math.max(1, 3 - Math.floor(elapsed / 0.9));
      text(String(n), cx, cy + 62, 40, PALETTE.text, 'center', true);
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = 96 + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL.width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 44, PALETTE.text, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 118 + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 22, PALETTE.gold, 'center');
  }

  function drawTitle(state, best) {
    const lines = [
      'A 3-lap race around the Ember Coast: hairpin, S-curves, narrow bridge.',
      'Arrows or WASD to drive — brake early for the corners, drift through them.',
      'Beat Maro, Juno and Vex to the chequered flag.',
      '',
      `Best lap  ${formatTime(best)}`,
    ];
    drawPanel('EMBER COAST LOOP', lines, 'Click or press Space to race');
  }

  function drawResults(state, best) {
    const order = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishPlace - b.finishPlace;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    const lines = order.map((car, i) => {
      const total = car.finished ? formatTime(car.totalTime * 1000) : `Lap ${car.lap}/${LAPS}`;
      const bestLap = car.lapTimes.length > 0 ? formatTime(Math.min(...car.lapTimes) * 1000) : '--:--.---';
      return `${i + 1}.  ${car.spec.name}  ${total}   best ${bestLap}`;
    });
    lines.push('');
    lines.push(`Your best lap  ${formatTime(best)}`);
    const title = state.cars[0].finishPlace === 1 ? 'YOU WIN THE COAST!' : 'RACE OVER';
    drawPanel(title, lines, 'Space or click to race again');
  }

  /** Paint one frame: the circuit, the cars, the smoke, then the HUD or a panel. */
  function draw(state, screen, best) {
    resize();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawGround(state);
    drawTrack(state);
    drawSmoke(state);
    const order = [...state.cars].sort((a, b) => a.y - b.y);
    for (const car of order) drawCar(car);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawHud(state, best);
    drawCountdown(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The pack is waiting for you.'], 'P or Space to keep racing');
    } else if (screen === SCREEN_OVER) {
      drawResults(state, best);
    }
  }

  return { draw, resize };
}
