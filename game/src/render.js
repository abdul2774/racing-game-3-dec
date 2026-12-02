// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. The whole
// circuit is on screen at once, so the cover reads as a race at a glance: the track, the cars,
// the lap counter, the speed and the finish line are all in the frame together.
import { CAR, FIELD, FONT, LAPS, PALETTE, TRACK_HALF } from './config.js';
import { sampleAt, SAMPLE_COUNT } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const HUD_H = 64;
const POS_WORDS = ['1st', '2nd', '3rd', '4th'];

function fmtTime(ms) {
  const total = Math.max(0, Math.round(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  return `${m}:${String(s).padStart(2, '0')}.${tenths}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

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
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function pathSamples(offset) {
    context.beginPath();
    for (let i = 0; i <= SAMPLE_COUNT; i += 1) {
      const s = sampleAt(i);
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      const x = s.x + nx * offset;
      const y = s.y + ny * offset;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
  }

  function drawCity() {
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // City blocks in the dark beyond the circuit: a few lit windows, nothing that fights the track.
    context.fillStyle = '#101736';
    const blocks = [
      [60, 90, 90, 46], [1050, 90, 110, 40], [560, 250, 120, 70], [700, 250, 90, 60],
      [880, 300, 110, 80], [300, 300, 100, 60], [560, 420, 130, 80], [880, 430, 100, 70],
    ];
    for (const [x, y, w, h] of blocks) context.fillRect(x, y, w, h);
    context.fillStyle = '#ffd166';
    for (let i = 0; i < 26; i += 1) {
      const b = blocks[i % blocks.length];
      const wx = b[0] + 8 + ((i * 37) % Math.max(10, b[2] - 16));
      const wy = b[1] + 8 + ((i * 23) % Math.max(10, b[3] - 16));
      context.globalAlpha = 0.5;
      context.fillRect(wx, wy, 4, 5);
    }
    context.globalAlpha = 1;
    // Grandstands along the main straight, below the track.
    context.fillStyle = PALETTE.grandstand;
    context.fillRect(240, 648, 820, 44);
    context.fillStyle = PALETTE.grandstandRoof;
    context.fillRect(240, 644, 820, 8);
    context.fillStyle = '#c8d2e8';
    for (let x = 252; x < 1040; x += 14) {
      context.globalAlpha = 0.55 + ((x * 7) % 10) / 28;
      context.fillRect(x, 660, 5, 6);
    }
    context.globalAlpha = 1;
    // Floodlight glows at the corners.
    for (const [x, y] of [[180, 200], [1120, 180], [1160, 470], [170, 480]]) {
      const g = context.createRadialGradient(x, y, 4, x, y, 90);
      g.addColorStop(0, 'rgba(180,220,255,0.20)');
      g.addColorStop(1, 'rgba(180,220,255,0)');
      context.fillStyle = g;
      context.fillRect(x - 90, y - 90, 180, 180);
    }
  }

  function drawTrack(time) {
    // Asphalt band.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    pathSamples(0);
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = TRACK_HALF * 2;
    context.stroke();
    // Centre dashes, faint, so the racing line reads.
    context.setLineDash([26, 34]);
    pathSamples(0);
    context.strokeStyle = 'rgba(238,241,245,0.14)';
    context.lineWidth = 3;
    context.stroke();
    context.setLineDash([]);
    // Neon edge lines, gently pulsing.
    const pulse = 0.65 + 0.35 * Math.sin(time * 2.2);
    for (const offset of [-TRACK_HALF + 3, TRACK_HALF - 3]) {
      pathSamples(offset);
      context.strokeStyle = offset < 0 ? PALETTE.neonCyan : PALETTE.neonPink;
      context.globalAlpha = pulse;
      context.lineWidth = 3;
      context.stroke();
    }
    context.globalAlpha = 1;
    // Kerbs on the outside of the corners: red/white blocks where the road bends.
    for (let i = 0; i < SAMPLE_COUNT; i += 6) {
      const a = sampleAt(i).angle;
      const b = sampleAt(i + 8).angle;
      let d = b - a;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (Math.abs(d) < 0.12) continue;
      const s = sampleAt(i);
      const side = d > 0 ? 1 : -1;
      const nx = -Math.sin(s.angle) * side;
      const ny = Math.cos(s.angle) * side;
      const cx = s.x + nx * (TRACK_HALF - 6);
      const cy = s.y + ny * (TRACK_HALF - 6);
      context.save();
      context.translate(cx, cy);
      context.rotate(s.angle);
      context.fillStyle = (Math.floor(i / 6) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
      context.fillRect(-7, -7, 14, 14);
      context.restore();
    }
    drawFinishLine();
  }

  function drawFinishLine() {
    const s = sampleAt(0);
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const tx = Math.cos(s.angle);
    const ty = Math.sin(s.angle);
    // Checkered band across the asphalt.
    const cols = 12;
    const rows = 2;
    const w = (TRACK_HALF * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const cx = s.x + nx * (-TRACK_HALF + c * w) + tx * (r * 7 - 7);
        const cy = s.y + ny * (-TRACK_HALF + c * w) + ty * (r * 7 - 7);
        context.fillStyle = (r + c) % 2 === 0 ? '#f1f2f6' : '#11141b';
        context.fillRect(cx, cy, w + 0.5, 7);
      }
    }
    // Gantry over the line: two posts and a banner that says what the line is.
    context.fillStyle = '#39415c';
    context.fillRect(s.x + nx * (-TRACK_HALF - 8) - 4, s.y + ny * (-TRACK_HALF - 8) - 52, 8, 52);
    context.fillRect(s.x + nx * (TRACK_HALF + 8) - 4, s.y + ny * (TRACK_HALF + 8) - 52, 8, 52);
    context.fillStyle = '#141a30';
    context.fillRect(s.x - TRACK_HALF - 12, s.y - 62, TRACK_HALF * 2 + 24, 24);
    context.strokeStyle = PALETTE.neonCyan;
    context.lineWidth = 2;
    context.strokeRect(s.x - TRACK_HALF - 12, s.y - 62, TRACK_HALF * 2 + 24, 24);
    text('FINISH', s.x, s.y - 45, 15, PALETTE.neonCyan, 'center', '700');
  }

  function drawSkids(state) {
    context.strokeStyle = PALETTE.skid;
    context.globalAlpha = 0.55;
    context.lineWidth = 4;
    context.beginPath();
    for (const m of state.skids) {
      context.moveTo(m.x1, m.y1);
      context.lineTo(m.x2, m.y2);
    }
    context.stroke();
    context.globalAlpha = 1;
  }

  function drawSparks(state) {
    for (const p of state.sparks) {
      context.globalAlpha = Math.max(0, p.life / 0.4);
      context.fillStyle = p.color;
      context.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    context.globalAlpha = 1;
  }

  function drawCar(car, time) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Headlight wash ahead of the car.
    const beam = context.createLinearGradient(CAR.length / 2, 0, CAR.length / 2 + 90, 0);
    beam.addColorStop(0, 'rgba(255,244,190,0.20)');
    beam.addColorStop(1, 'rgba(255,244,190,0)');
    context.fillStyle = beam;
    context.beginPath();
    context.moveTo(CAR.length / 2, -6);
    context.lineTo(CAR.length / 2 + 90, -26);
    context.lineTo(CAR.length / 2 + 90, 26);
    context.lineTo(CAR.length / 2, 6);
    context.closePath();
    context.fill();
    // Body: rounded nose, spoiler, cabin.
    context.fillStyle = car.isPlayer ? '#9be8ff' : car.color;
    if (car.isPlayer) {
      context.shadowColor = car.color;
      context.shadowBlur = 14;
    }
    roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = car.dark;
    roundRect(-CAR.length / 2 - 2, -CAR.width / 2 - 2, 8, CAR.width + 4, 3);
    context.fill();
    context.fillStyle = '#10182e';
    roundRect(-4, -CAR.width / 2 + 3, 12, CAR.width - 6, 3);
    context.fill();
    context.fillStyle = car.color;
    context.fillRect(CAR.length / 2 - 5, -CAR.width / 2 + 2, 3, CAR.width - 4);
    // Wheels.
    context.fillStyle = '#0b0d12';
    for (const [wx, wy] of [[-10, -CAR.width / 2 - 1], [10, -CAR.width / 2 - 1], [-10, CAR.width / 2 - 3], [10, CAR.width / 2 - 3]]) {
      context.fillRect(wx, wy, 9, 4);
    }
    // Number on the roof.
    context.fillStyle = '#ffffff';
    context.font = `700 11px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(car.isPlayer ? '1' : String(car.position || '?'), 2, 4);
    context.restore();
    // Name tag above the car.
    context.font = `700 12px ${FONT}`;
    context.textAlign = 'center';
    context.fillStyle = car.isPlayer ? '#ffffff' : car.color;
    context.fillText(car.name, car.x, car.y - CAR.width / 2 - 8);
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

  function drawHud(state, screen, best) {
    const player = state.cars[0];
    context.fillStyle = 'rgba(7,10,24,0.82)';
    context.fillRect(0, 0, FIELD.width, HUD_H);
    context.fillStyle = PALETTE.neonCyan;
    context.fillRect(0, HUD_H, FIELD.width, 2);
    // Left: lap counter.
    text('LAP', 20, 24, 15, PALETTE.muted, 'left', '700');
    text(`${Math.min(player.lap, LAPS)} / ${LAPS}`, 20, 58, 30, PALETTE.text, 'left', '800');
    text(POS_WORDS[(player.position || 1) - 1] || '4th', 150, 58, 30, player.color, 'left', '800');
    text('POS', 150, 24, 15, PALETTE.muted, 'left', '700');
    // Centre: race time + lap progress bar.
    text(fmtTime(state.raceTime * 1000), FIELD.width / 2, 30, 24, PALETTE.text, 'center', '700');
    const barW = 300;
    const barX = FIELD.width / 2 - barW / 2;
    context.fillStyle = '#2a3040';
    context.fillRect(barX, 42, barW, 8);
    const lapFrac = ((player.progress % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT / SAMPLE_COUNT;
    context.fillStyle = PALETTE.neonCyan;
    context.fillRect(barX, 42, barW * lapFrac, 8);
    text(player.finished ? 'FINISHED' : `LAP ${Math.min(player.lap, LAPS)} OF ${LAPS}`, FIELD.width / 2, 62, 12, PALETTE.muted, 'center', '700');
    // Right: speed readout.
    text(`${state.playerSpeedKmh}`, FIELD.width - 96, 58, 44, PALETTE.text, 'right', '800');
    text('km/h', FIELD.width - 88, 58, 16, PALETTE.muted, 'left', '700');
    text('SPEED', FIELD.width - 96, 24, 15, PALETTE.muted, 'right', '700');
    // Position tower, right edge below the HUD.
    const order = [...state.cars].sort((a, b) => (a.position || 9) - (b.position || 9));
    for (let i = 0; i < order.length; i += 1) {
      const car = order[i];
      const y = 92 + i * 30;
      context.fillStyle = 'rgba(7,10,24,0.72)';
      context.fillRect(FIELD.width - 118, y, 106, 24);
      text(`${i + 1}`, FIELD.width - 108, y + 17, 14, car.color, 'left', '800');
      text(car.name, FIELD.width - 88, y + 17, 14, PALETTE.text, 'left', '700');
      if (car.isPlayer) {
        context.strokeStyle = PALETTE.neonCyan;
        context.lineWidth = 1.5;
        context.strokeRect(FIELD.width - 118, y, 106, 24);
      }
    }
    // Warnings and flashes.
    if (player.offTrack && screen === SCREEN_PLAY) {
      text('OFF TRACK — SLOWING', FIELD.width / 2, 108, 18, PALETTE.neonAmber, 'center', '800');
    }
    if (state.message) {
      const a = Math.min(1, state.messageTime / 0.3);
      context.globalAlpha = a;
      text(state.message, FIELD.width / 2, 300, state.message === 'GO!' ? 84 : 54, state.message === 'GO!' ? PALETTE.gold : PALETTE.text, 'center', '800');
      context.globalAlpha = 1;
    }
    // Best time, bottom-left.
    if (best > 0) text(`BEST ${fmtTime(best)}`, 20, FIELD.height - 16, 14, PALETTE.muted, 'left', '700');
    text('↑ accelerate · ↓ brake · ← → steer · P pause · M sound', FIELD.width - 20, FIELD.height - 16, 13, PALETTE.muted, 'right');
  }

  function drawCountdown(state) {
    const left = state.countdown;
    const label = left > 2.6 ? '3' : left > 1.6 ? '2' : left > 0.6 ? '1' : 'GO!';
    // Lights over the start line.
    for (let i = 0; i < 3; i += 1) {
      const on = left <= 3.6 - i * 1.0 && left > 0.6;
      context.beginPath();
      context.arc(FIELD.width / 2 - 44 + i * 44, 150, 20, 0, Math.PI * 2);
      context.fillStyle = on ? '#ff4757' : '#3a2030';
      context.fill();
      context.strokeStyle = '#8b93a3';
      context.lineWidth = 2;
      context.stroke();
    }
    text(label, FIELD.width / 2, 330, 110, label === 'GO!' ? PALETTE.gold : PALETTE.text, 'center', '800');
    text('GET READY', FIELD.width / 2, 380, 22, PALETTE.muted, 'center', '700');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(7,10,24,0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.neonCyan;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 74, 46, PALETTE.text, 'center', '800');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 122 + i * 34, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 22, PALETTE.gold, 'center', '700');
  }

  /** Paint one frame: the city, the track, the cars, then the HUD or a panel for the screen. */
  function draw(state, screen, best, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawCity();
    drawTrack(time);
    drawSkids(state);
    for (const car of state.cars) drawCar(car, time);
    drawSparks(state);
    if (screen === SCREEN_TITLE) {
      drawHud(state, screen, best);
      const bestLine = best > 0 ? `Best race ${fmtTime(best)}` : 'First race on the night circuit';
      drawPanel('NEON APEX CIRCUIT', ['5 laps · 4 cars · night street circuit', 'Brake early, cut the corners, mind the barriers.', bestLine], 'Press Space or click to race');
      return;
    }
    drawHud(state, screen, best);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(state);
    else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The field waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const player = state.cars[0];
      const pos = POS_WORDS[(player.position || 1) - 1] || '4th';
      const lines = [
        `You finished ${pos} — ${fmtTime(state.raceTime * 1000)}`,
        player.bestLap ? `Best lap ${fmtTime(player.bestLap * 1000)}` : '',
        best > 0 ? `Best race ${fmtTime(best)}` : '',
      ].filter(Boolean);
      drawPanel(`RACE OVER — ${pos.toUpperCase()}`, lines, 'Press Space to race again', player.position === 1 ? PALETTE.gold : PALETTE.neonCyan);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
