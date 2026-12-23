// Who can do what. Slots: primary (pinch / click), charged (Comet Cup), stream (Palm Blast), beam (Beam Finger), special (signature move or Ground Slam).
// Everybody can also grab and throw, punch, flick and raise the shield; `strength` (1..5) sets how heavy and how hard.
export const LOADOUTS = {
  ribbon:    { primary: 'shot',   charged: 'shot',   stream: 'bounce', beam: 'shot',  special: 'zip',    strength: 2, note: 'Ribbon volley and a ribbon-swing dash' },
  chrona:    { primary: 'shot',   charged: 'freeze', stream: 'freeze', beam: 'shot',  special: 'freeze', strength: 1, note: 'Stops time: golden stasis instead of ice' },
  prism:     { primary: 'laser',  charged: 'fire',   stream: 'laser',  beam: 'laser', special: 'zip',    strength: 1, note: 'Everything is light' },
  verdant:   { primary: 'shot',   charged: 'bounce', stream: 'slime',  beam: 'shot',  special: 'quake',  strength: 3, note: 'Seed balls, sticky sap, root rumble' },
  fold:      { primary: 'shot',   charged: 'shot',   stream: 'shot',   beam: 'shot',  special: 'bounce', strength: 1, note: 'Crane storm and a paper trampoline' },
  tinker:    { primary: 'shot',   charged: 'bounce', stream: 'shot',   beam: 'laser', special: 'quake',  strength: 3, note: 'Ricochet orbs, welding beam, piston stomp' },
  starling:  { primary: 'shot',   charged: 'fire',   stream: 'zip',    beam: 'laser', special: 'zip',    strength: 2, note: 'Star balls and comet dashes' },
  zman:      { primary: 'punch',  charged: 'fire',   stream: 'fire',   beam: 'laser', special: 'quake',  strength: 5, extra: ['freeze', 'zip', 'bounce'], note: 'Punch and lift first, earns the rest' },
  gloop:     { primary: 'slime',  charged: 'slime',  stream: 'slime',  beam: 'slime', special: 'slime',  strength: 2, reach: 60, note: 'Stretch-arm grab and liquid body' },
  kindle:    { primary: 'fire',   charged: 'fire',   stream: 'fire',   beam: 'fire',  special: 'fire',   strength: 2, note: 'Real fire, and pulls heat out of blazes' },
  frostbyte: { primary: 'freeze', charged: 'freeze', stream: 'freeze', beam: 'freeze', special: 'freeze', strength: 2, note: 'Ice bolts, frost cone, ice wall, ice bridges' },
  boing:     { primary: 'bounce', charged: 'bounce', stream: 'bounce', beam: 'bounce', special: 'bounce', strength: 2, note: 'Ricochets and bounce pads' },
  zipp:      { primary: 'zip',    charged: 'zip',    stream: 'zip',    beam: 'zip',   special: 'zip',    strength: 1, note: 'Chain sparks and lightning dashes' }
};
export const UNIVERSAL = ['lift', 'punch', 'flick', 'shield'];
// Z-Man earns these one at a time; ids are zman:<power>. Other heroes earn <hero>:stream and <hero>:special by playing.
export const ZMAN_EARNED = ['fire', 'laser', 'freeze', 'zip', 'bounce', 'quake'];
export const LIMIT_KG = [0, 90, 320, 950, 2200, 14000]; // heaviest lift by strength
export const HERO_LABEL = { primary: 'Pinch', charged: 'Palm up, charge, push', stream: 'One palm forward', beam: 'Point a finger', special: 'Signature move' };
