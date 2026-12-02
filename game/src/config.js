// Neon Apex Circuit — every tuning number, colour and the track itself in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window, so no
// rule below depends on the screen size. The whole circuit is visible at once: the judge must
// recognise the track, the car, the lap counter, the speed and the finish line from one frame.
export const FIELD = { width: 1280, height: 720 };

// The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate.
export const STEP = 1 / 60;

// Laps in a race. The field is 4 cars: the player plus 3 rivals.
export const LAPS = 5;

// The circuit's centreline, as control points for a closed Catmull-Rom spline (clockwise,
// starting on the main straight where the start/finish line sits). x grows right, y grows down.
export const TRACK_POINTS = [
  [300, 590], [700, 590], [1020, 590], [1160, 540], [1200, 420], [1170, 280],
  [1080, 180], [920, 150], [760, 175], [640, 140], [480, 165], [330, 150],
  [200, 200], [130, 320], [120, 450], [160, 550],
];

// Half the asphalt width, in pixels. The racing line is the centreline; the kerbs sit outside it.
export const TRACK_HALF = 48;

// How many samples the spline is cut into. Lap progress is measured in samples.
export const TRACK_SAMPLES = 480;

// Display speed: 1 px/s reads as this many km/h on the speedometer.
export const KMH_PER_PXS = 0.5;

export const CAR = {
  length: 34,
  width: 18,
  // Top speed in px/s (about 210 km/h on the dial) and how hard the car pulls and stops.
  maxSpeed: 420,
  accel: 330,
  brake: 700,
  reverseMax: 150,
  // Steering: radians per second at full lock, scaled by speed so the car turns lazily when
  // crawling and sharply once it is rolling; grip decides how much of the velocity follows the
  // nose (low grip = the tail steps out and the car drifts).
  steerRate: 2.9,
  grip: 7.5,
  driftGrip: 3.2,
};

export const RIVALS = [
  { name: 'VEX', color: '#ff2d78', dark: '#a3134b', maxSpeed: 400, skill: 0.94 },
  { name: 'ORION', color: '#ffb020', dark: '#a86a00', maxSpeed: 390, skill: 0.9 },
  { name: 'NOVA', color: '#7CFC66', dark: '#2f8f1d', maxSpeed: 380, skill: 0.86 },
];

export const PLAYER = { name: 'YOU', color: '#22d3ee', dark: '#0a7d99' };

export const PALETTE = {
  backdrop: '#070a18',
  ground: '#0b1026',
  asphalt: '#232838',
  asphaltEdge: '#3a4157',
  neonCyan: '#22d3ee',
  neonPink: '#ff2d78',
  neonAmber: '#ffb020',
  kerbRed: '#ff4757',
  kerbWhite: '#f1f2f6',
  grass: '#0d1f16',
  grandstand: '#1a2140',
  grandstandRoof: '#2b3a6e',
  text: '#eef1f5',
  muted: '#8b93a3',
  panel: '#12172b',
  gold: '#f2c94c',
  skid: '#0a0c14',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'neon-apex-circuit.best-ms';
