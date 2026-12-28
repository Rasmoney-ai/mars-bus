// All tunable constants live here, so the ride can be matched to the
// classroom and the comfort limits can be adjusted in one place.
// Units: metres, seconds, degrees (where noted).

// --- Comfort limits (non-negotiable, see CLAUDE.md) ----------------------
export const COMFORT = {
  maxSpeed: 4.0,            // m/s (about 15 km/h)
  maxAccel: 0.3,            // m/s^2, 0 -> 4 m/s takes ~13 s
  maxDecel: 0.3,            // m/s^2
  maxTurnRateDeg: 10,       // degrees per second
  maxLateralAccel: 0.6,     // m/s^2, extra limit in curves
  planningMargin: 0.9,      // plan below the limits to leave headroom
  smoothingSeconds: 2.5,    // speed-profile smoothing (removes jerks)
  // Comfort mode: the bus waits at the stop, then fades to black and in
  // again at the next stop, arriving at the same moment as everyone else.
  fadeOutSeconds: 1.5,
  blackSeconds: 1.0,
  fadeInSeconds: 1.5,
};

// --- Seats: 10 seats, 5 rows of 2 with a centre aisle ---------------------
// The seat positions (0.9 m between rows, 1.5 m across the aisle) are fixed
// by the bus model in src/marsBus.js.
export const SEATS = {
  count: 10,
  seatHeight: 0.42,         // top of the cushion above the bus floor (from the model)
  // Where the head sits relative to the seat centre (forward is -z).
  headOffsetZ: 0.02,
  // Eye height above the bus floor, seated. In VR your head is moved to this
  // height when you enter and when you recenter with the Meta button, since
  // the headset's own floor height is often off by 10-30 cm when seated.
  eyeHeight: 1.18,
  autoEyeHeight: true,
  // One helmet colour per seat (seat 1 first).
  colors: [
    '#ee4035', '#ff8a3d', '#ffd166', '#8fce5a', '#2fc7a4',
    '#7cc8f5', '#5876ea', '#b9a3ff', '#ff8fb8', '#f7ede5',
  ],
  colorNames: [
    'rød', 'orange', 'gul', 'grøn', 'turkis',
    'lyseblå', 'blå', 'lilla', 'lyserød', 'hvid',
  ],
};

// --- Passengers' suits ------------------------------------------------------
// The other passengers wear a suit with a body (src/suits/). Choose one of
// the styles in src/suits/index.js; ?suit=<id> in the address overrides it.
export const SUIT = {
  style: 'eva',
  // Pelvis point in seat space and the length of the torso up to the neck
  // (see src/suits/README.md).
  pelvis: [0, 0.5, 0.1],
  torsoLength: 0.56,
  // The torso turns with this share of the head's turn.
  torsoYaw: 0.5,
  // The middle of the elbow stays at least this high above the bus floor, so
  // the arms go over the armrests (top at 0.6, see src/marsBus.js).
  elbowMinHeight: 0.70,
};

// --- The end of the ride ---------------------------------------------------
// 'materials': an empty building site with piles of materials, where the
// pupils' own base is to be built (src/buildingSite.js).
// 'base': the earlier version with the base modules (src/marsBaseSite.js).
// ?site=base or ?site=materials in the address overrides it.
export const SITE = {
  style: 'materials',
  names: {
    materials: { name: 'Byggepladsen', text: 'Her skal jeres base bygges' },
    base: { name: 'Marsbasen', text: 'Velkommen til Marsbasen!' },
  },
};
export function siteStyle() {
  const wanted = new URLSearchParams(globalThis.location ? globalThis.location.search : '').get('site');
  return SITE.names[wanted] ? wanted : SITE.style;
}

// --- Bus -------------------------------------------------------------------
export const BUS = {
  // Seat backs lowered to this share of the model's height, so pupils can
  // see out ahead over the seat in front.
  seatBackScale: 0.72,
};

// --- Timeline --------------------------------------------------------------
// --- Arrival (before the bus ride) ------------------------------------------
// The pupils sit in a landing craft that approaches Mars, enters the
// atmosphere and lands next to the bus. Times in seconds from the start of
// the arrival. Set to match the speak (Rasmus' recording) when it is there.
export const ARRIVAL = {
  seconds: 73,              // the whole arrival, until the bus ride starts
  entryAt: 35,              // the craft enters the atmosphere (glow, dust)
  landAt: 51,               // touchdown, just before "Forestil jer ..." (0:52 in the recording)
  fadeOutSeconds: 2,        // fade to black at the end, from the closing bang (1:11) ...
  fadeInSeconds: 2,         // ... and in again in the bus
  // In the landing craft the ten seats stand in a ring, facing out, each at
  // its own window. Every pupil sits in the same place (the one facing Mars);
  // the others are placed around the ring from there, by seat number.
  ringRadius: 2.0,          // from the centre of the craft to each passenger's head (m)
  deckHeight: 1.4,          // the craft's deck above the ground after landing (m)
  // The speak for the arrival (Rasmus' recording with music), the same
  // whatever guide voice is chosen. Played as it is, without the bus
  // loudspeaker sound.
  speak: { folder: 'audio/intro/', name: '00-traeningsprogrammet', delay: 0, clean: true },
};

// --- Start screen in VR (src/splash.js) --------------------------------------
export const SPLASH = {
  distance: 2.6,            // from your head to the text and the planet (m)
  followSpeed: 3.5,         // higher = follows the head faster
  spinPerSecond: 0.06,      // the planet turns (radians per second)
  atLeastSeconds: 1,        // before the Start button appears
  atMostSeconds: 12,        // ... even if the sound is still not loaded
  fadeOutSeconds: 0.8,      // to black when Start is pressed ...
  fadeInSeconds: 1.2,       // ... and in again in the landing craft
  // On Start the ride is turned to face the way you sit, if the headset was
  // started somewhere else (by the teacher, before it was handed out).
  alignYawDeg: 30,
  alignDistance: 0.4,       // m
  // When the ride is over and the headset has been off this long, the start
  // screen comes back for the next pupil.
  offSecondsBeforeReset: 20,
};

export const TIMELINE = {
  introSeconds: 14,         // welcome (speak) before the countdown
  countdownSeconds: 5,      // 5-4-3-2-1, then departure
  defaultStopSeconds: 25,
  finalStopSeconds: 25,     // hold at the base before "Turen er slut"
  tableStep: 0.02,          // resolution of the precomputed motion table
};

// --- Sound effects -----------------------------------------------------------
// Motor hum, countdown, chimes and the landing bump (src/audio.js).
export const EFFECTS = {
  db: -5,                   // level of them all together (dB); 0 = as first made
};

// --- Narration (speak) -----------------------------------------------------
// One sound file per part of the ride, named in src/route.js. Missing files
// are simply skipped, so the ride also works without them.
export const NARRATION = {
  // 'mix' is used: Rasmus' speak and music for the whole bus ride as one
  // finished track (see audio/ride/README.md), played as it is, without the
  // bus loudspeaker sound. The two earlier recordings, one file per part of
  // the ride, are kept and can be chosen with ?voice=ai (ElevenLabs) or
  // ?voice=rasmus in the address (or by changing defaultVoice). Only the
  // chosen one is downloaded.
  voices: {
    mix: { folder: 'audio/ride/', name: 'Rasmus med musik', track: 'speak-og-musik' },
    ai: { folder: 'audio/speak/', name: 'ElevenLabs' },
    rasmus: { folder: 'audio/speak-rasmus/', name: 'Rasmus' },
  },
  defaultVoice: 'mix',
  // Seconds from the start of a part until its speak begins, so it does not
  // talk over the signal at departure and the chime at each stop.
  delay: { start: 0.5, drive: 1.5, stop: 2.5 },
  volume: 0.45,
  // The earlier recordings sound like a small loudspeaker in the ceiling of
  // the bus, above and a little ahead of your seat.
  speaker: {
    height: 2.05,           // above the bus floor (m)
    ahead: 0.45,            // in front of your head (m)
    highpass: 480,          // small speaker: no deep bass (Hz)
    lowpass: 3900,          // ... and no bright top (Hz)
    presence: { freq: 1900, gain: 7 }, // a nasal "tannoy" colour (Hz, dB)
    drive: 0.35,            // slight crackle of a small speaker (0 = clean)
    reverb: 0.3,            // share of cabin echo
  },
  // Re-align the speak with the ride time if it drifts more than this (s).
  resyncSeconds: 0.3,
  // The same for one long track. Starting it can lag a little, and a jump in
  // the music is easier to hear than a small delay.
  trackResyncSeconds: 0.5,
};

// --- Shared ride (several headsets in the same bus) ------------------------
// Used only when the address has ?room=<name>. Everyone with the same room
// name rides the same bus on one shared clock and sees each other's helmet
// and gloves. See relay/PROTOCOL.md.
export const NETWORK = {
  // Address of the relay (wss://...). Empty = the shared ride is not set up.
  relayUrl: '',
  sendHz: 15,               // own head and hands sent this often
  delayMs: 130,             // others are drawn this far behind, so their movement is smooth
  staleMs: 4000,            // a passenger who has sent nothing for this long is not drawn
  pingSeconds: 2,           // clock sync while riding
  idlePingSeconds: 10,      // ... and on the start page
  connectSeconds: 8,        // a connection attempt that takes longer is given up and tried again
  maxSlew: 0.05,            // the shared clock is nudged at most 5 % fast or slow, never jumped
};

// --- World -----------------------------------------------------------------
export const WORLD = {
  seed: 1976,               // fixed seed: the landscape is the same every time
  skyTop: '#b98760',
  skyHorizon: '#dcb68e',
  fogNear: 40,
  fogFar: 1500,
  sunElevationDeg: 38,
  sunAzimuthDeg: 215,       // compass-style, 0 = north (-z), 90 = east (+x)
  terrainSpacing: 5.5,      // grid spacing near the route (m)
  terrainOuterHalf: 2400,   // terrain reaches past the fog everywhere
  roadWidth: 5.0,
};

// --- Render / performance --------------------------------------------------
export const RENDER = {
  foveation: 1.0,           // 0 = none, 1 = maximum fixed foveated rendering
  near: 0.08,
  far: 3200,
  maxPixelRatio: 2,         // desktop only
};
