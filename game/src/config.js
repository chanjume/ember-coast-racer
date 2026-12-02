// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in one race. */
export const LAPS = 3;

/** Car physics, in pixels and seconds. Top speed is about 330 px/s, shown as ~180 km/h. */
export const CAR = {
  length: 34,
  width: 18,
  accel: 280,
  brake: 520,
  reverseMax: 120,
  maxSpeed: 330,
  /** Steering: radians per second at full lock, scaled by speed. */
  steerRate: 2.9,
  /** Lateral grip: how fast sideways slide dies. Low while drifting, so a car slides wide. */
  grip: 9,
  driftGrip: 2.4,
  /** Drift starts above this speed with the wheel hard over. */
  driftSpeed: 200,
  /** Off the asphalt the car is dragged down hard. */
  offTrackDrag: 1.6,
  offTrackMax: 150,
};

/** The four cars: the player (ember orange) and three rivals, each a different colour. */
export const CARS = [
  { name: 'YOU', color: '#ff5a2a', dark: '#c23a12', number: '7' },
  { name: 'MARO', color: '#19b8a6', dark: '#0d7d71', number: '12' },
  { name: 'JUNO', color: '#f2c94c', dark: '#b8931f', number: '23' },
  { name: 'VEX', color: '#9b6bff', dark: '#6a3fd4', number: '41' },
];

/** Rubber-banding: a rival more than this far behind the player (in track samples) gains speed. */
export const RUBBER = { window: 45, behindBoost: 1.13, aheadCut: 0.88 };

export const PALETTE = {
  backdrop: '#0d1a12',
  grass: '#2e6b34',
  grassDark: '#26592c',
  sand: '#d9c08a',
  sea: '#1d6f8e',
  seaDeep: '#155a75',
  asphalt: '#3a3d42',
  asphaltEdge: '#e8e8e8',
  centreLine: '#f5d76e',
  curbRed: '#d43d2a',
  curbWhite: '#f2f2f2',
  bridge: '#8a6b46',
  bridgePlank: '#6f5638',
  smoke: '#cfd2d6',
  dust: '#cbb98a',
  panel: '#141a16',
  panelEdge: '#2c3a30',
  text: '#f4f1e8',
  muted: '#a8b3a6',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'ember-coast-loop.best-lap-ms';
