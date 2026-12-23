// CouchCape missions: real hero jobs with people to save and creatures to help.
// Seated-first: every step can be done with look + pinch (or look + hold in hands-free mode),
// or by flying close. Nothing ever fails harder than "try again". Nobody is ever hurt.
// Data-driven. Types: rescue, catch, escort, calm, repair, find, relay (first worlds) and
// douse, heist, clues, halt, fix, collect, race (newer worlds; they take positions from built.spots).
// Newer-world rows: needs:[spot names] (skipped if the level lacks one), after: mission that must be done first,
// goal: id in built.goals to tick, emit: [bus event, data]. Spots are world-space Vector3s.
// lv: the level runs the job itself with its own props; lvs: one line per phase (see FIND), back / lift: where GO puts you.
import * as THREE from 'three';
import { bus, settings } from './core.js';
import { SFX } from './audio.js';
import { makeCharacter, isRealistic, warmPeople, makeSign, ROSTER } from './art/citizens.js';
import { paintGlass, fitText, wrapText } from './menu.js';
import { setReplay } from './worlds.js';
import { makeCreature, buildAmbient, Kit, vnoise, propMaterial } from './art/creatures.js';
import { getFx, react, kindOf } from './enemies.js';

const PI = Math.PI, TAU = PI * 2;
const DIFFN = { easy: 0, medium: 1, hard: 2, expert: 3 };
const byDiff = a => a[DIFFN[settings.difficulty] ?? 1];
const _c = new THREE.Color();
const CL = (hex, k = 1) => { _c.setHex(hex); return [_c.r * k, _c.g * k, _c.b * k]; };
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ============================================================== mission data
// place: Aurelia district id (or 'plaza') / 'arrival' in a Seam world. Local offsets: x right, y up, z forward of the start view.
export const MISSIONS = [
  { id: 'a1', world: 'aurelia', place: 'plaza', type: 'rescue', title: 'Platform Panic', giver: 'mira', hook: 'Help! My kids!',
    story: 'Mira\'s kids climbed an old sky platform to watch the Lumbras, and now it\'s crumbling! Scoop them into your rescue bubble, then bring them to the Safe Haven.',
    steps: ['Look at each kid on the platform and pinch to scoop them up', 'Look at the glowing Safe Haven and pinch (or fly there)'],
    prop: 'platform', site: [7, 4.5, 17], haven: [-13, -1.15, 24], people: [['theo', 'pip'], ['theo', 'pip', 'juno'], ['theo', 'pip', 'juno', 'ezra'], ['theo', 'pip', 'juno', 'ezra']],
    thanks: 'You got them all! Thank you, hero. Kids, what do we say?', medal: 'Sky Lifeguard',
    takeaway: 'Real rescuers stay calm and help one person at a time. Calm is a superpower anyone can learn.' },
  { id: 'a2', world: 'aurelia', place: 'bloom', type: 'rescue', title: 'Balloon Adrift', giver: 'lumi', hook: 'Balloon trouble!',
    story: 'A petal balloon\'s burner went quiet and it\'s drifting away over Bloom Gardens. Nana Rosa, Sol and Tavi are aboard. Float them to safety.',
    steps: ['Look at each passenger in the basket and pinch to scoop them up', 'Look at the Safe Haven terrace and pinch (or fly there)'],
    prop: 'balloon', site: [-4, 3, 23], haven: [14, -6, 16], people: [['rosa', 'sol'], ['rosa', 'sol', 'tavi'], ['rosa', 'sol', 'tavi'], ['rosa', 'sol', 'tavi']],
    thanks: 'What a ride! My knees and I thank you, dear.', thanksBy: 'Nana Rosa', medal: 'Balloon Buddy',
    takeaway: 'Real fact: the first crewed hot-air balloon flight lifted off in Paris on November 21, 1783.' },
  { id: 'a3', world: 'aurelia', place: 'skyharbor', type: 'catch', title: 'Parcel Rain', giver: 'kai', hook: 'Our cargo!',
    story: 'A cargo airship snagged its net over Skyharbor. Parcels for the whole city are drifting down on little float-sails. Catch each one in a bubble before it reaches the clouds.',
    steps: ['Look at a falling parcel and pinch to catch it in a bubble'], prop: 'airship', site: [0, 15, 42], dock: [0, -5, 20], count: [4, 5, 6, 7], item: 'crate', crew: ['kai', 'ines'],
    thanks: 'Every parcel safe! The bakery gets its flour and the library gets its books.', medal: 'Safe Hands',
    takeaway: 'Every parcel was somebody\'s something. Small saves add up to a city that works.' },
  { id: 'a4', world: 'aurelia', place: 'bloom', type: 'escort', title: 'Lost Cloudcalf', giver: 'pip', hook: 'It\'s lost!',
    story: 'A baby Cloudcalf drifted away from its herd and is bleating over Bloom Gardens. Lead it home to the herd by Prism Falls. It\'ll follow you anywhere.',
    steps: ['Look at the little Cloudcalf and pinch to say hello', 'Lead it home to the herd at Prism Falls (pinch the marker or fly there)'], species: 'cloudcalf', baby: [6, -0.5, 15], babyScale: 1.0,
    thanks: 'Mama Cloudcalf is nuzzling it! You did that.', thanksBy: 'Pip', medal: 'Herd Helper',
    takeaway: 'Real fact: in elephant families the oldest female leads, and her memory of where to find water helps everyone through dry years.' },
  { id: 'a5', world: 'aurelia', place: 'clockwork', type: 'repair', title: 'Mend the Gearbridge', giver: 'hollis', hook: 'Bridge is cracking!',
    story: 'The Gearbridge between two Clockwork Spires is cracking, and Hollis and Juno need to cross. Seal the glowing cracks in order: one, two, three.',
    steps: ['Look at the glowing crack and pinch to seal it (in order)'], prop: 'gearbridge', site: [0, -3, 26], count: [3, 4, 5, 6], walkers: ['hollis', 'juno'],
    thanks: 'Solid as a clock! Come on, Juno, let\'s get you to school.', medal: 'Bridge Mender',
    takeaway: 'Real fact: each main cable of San Francisco\'s Golden Gate Bridge is spun from 27,572 thin wires. Strong things are many small things together.' },
  { id: 'a6', world: 'aurelia', place: 'prism', type: 'relay', title: 'Lantern Relay', giver: 'wren', hook: 'Carry the flame?',
    story: 'Tonight is the Lantern Festival, and the first flame has to fly from the falls to the Bell Tower. Carry it through every ring before it dims. No rush: you can always try again.',
    steps: ['Fly through the glowing ring, or look at it and pinch to glide there'], rings: [[0, 1, 16], [9, 4, 32], [2, 8, 48], [-9, 11, 62], [-3, 14, 78], [7, 16, 92], [0, 19, 106]],
    count: [4, 5, 6, 7], time: [45, 35, 28, 22], cargo: 'lantern', receiver: 'lumi',
    thanks: 'The Bell Tower is lit! The whole festival can see it.', thanksBy: 'Lumi', medal: 'Lantern Keeper',
    takeaway: 'Traditions last because each person carries the light a little way, then hands it on.' },
  { id: 's1', world: 'shatterbelt', place: 'arrival', type: 'calm', title: 'Moonshell\'s Fright', giver: 'bram', hook: 'It\'s so scared…',
    story: 'A young Moonshell got tangled in mining static and curled up in fear. Its worry-knots glow purple. Send your power at each knot to untie it. Your power only soothes here; it never stings.',
    steps: ['Look at a purple worry-knot and pinch (your power unties it)'], species: 'moonshell', site: [0, 2, 58], giantScale: 6, count: [3, 4, 5, 6],
    knots: [[0.6, 1.25, 0.3], [-0.7, 1.15, -0.2], [0.1, 1.35, -0.7], [-0.3, 1.3, 0.6], [1.0, 0.9, -0.5], [-1.1, 0.85, 0.5]],
    thanks: 'Look at it stretch! I\'ve never seen one smile before.', thanksBy: 'Bram', medal: 'Moon Whisperer',
    takeaway: 'Real fact: sea turtles have been swimming Earth\'s oceans for more than 100 million years.' },
  { id: 's2', world: 'shatterbelt', place: 'arrival', type: 'rescue', title: 'Drifting Camp', giver: 'ana', hook: 'They\'re drifting!',
    story: 'A surveyors\' asteroid camp broke loose from its tether and is drifting toward the dark. Bubble the surveyors back to the shuttle pad.',
    steps: ['Look at each surveyor on the drifting rock and pinch', 'Look at the shuttle pad and pinch (or fly there)'],
    prop: 'rockcamp', site: [-24, 6, 48], haven: [22, -3, 28], people: [['kai', 'ines'], ['kai', 'ines', 'bram'], ['kai', 'ines', 'bram'], ['kai', 'ines', 'bram', 'ezra']],
    thanks: 'Home base! Next time I\'m double-knotting that tether.', thanksBy: 'Kai', medal: 'Star Lifeline',
    takeaway: 'Real fact: astronauts on the International Space Station see about 16 sunrises every day as they circle Earth.' },
  { id: 'l1', world: 'lumen', place: 'arrival', type: 'catch', title: 'Falling Lights', giver: 'juno', hook: 'Babies sinking!',
    story: 'Mother Glowjelly\'s babies are too young to glow on their own, and they\'re sinking out of the light. Catch each one in a bubble and float it to the Nursery.',
    steps: ['Look at a sinking baby Glowjelly and pinch to catch it'], prop: 'mother', site: [0, 20, 46], dock: [0, 2, 22], count: [4, 5, 6, 7], item: 'jelly', crew: ['juno', 'lumi'],
    thanks: 'They\'re all glowing again! Mother Glowjelly is doing a happy wobble.', medal: 'Light Catcher',
    takeaway: 'Real fact: many deep-sea animals make their own light. It\'s called bioluminescence.' },
  { id: 'l2', world: 'lumen', place: 'arrival', type: 'relay', title: 'Night Courier', giver: 'tavi', hook: 'Deliver this?',
    story: 'The Grid\'s message lines are down, and Tavi wrote a thank-you letter that has to reach Wren on the Rooftop Garden tonight. Fly it through the light-gates.',
    steps: ['Fly through the glowing gate, or look at it and pinch to glide there'], rings: [[0, 0, 14], [-8, 3, 28], [-2, 7, 42], [8, 9, 56], [4, 12, 70], [-6, 14, 84], [0, 16, 98]],
    count: [4, 5, 6, 7], time: [45, 35, 28, 22], cargo: 'letter', receiver: 'wren',
    thanks: 'A thank-you letter? For me? That made my whole week.', thanksBy: 'Wren', medal: 'Night Courier',
    takeaway: 'A thank-you takes ten seconds to send and can stay with someone for years.' },
  { id: 'm1', world: 'mudlark', place: 'arrival', type: 'find', title: 'The Lost Whistle', giver: 'oduya', hook: 'My whistle…',
    story: 'Grandpa Odu\'s clay whistle calls his Clayhorns home every evening, and it\'s lost somewhere in the Hollow. Burrowbeans always know where lost things are. Watch where one pops up.',
    steps: ['Watch where the Burrowbean pops up, then look at that mound and pinch to dig', 'Bring the whistle back to Grandpa Odu (pinch him or fly close)'],
    spots: [[-3, 9], [3, 13], [-5, 17], [1, 21], [5, 25], [-2, 28], [3, 32]], count: [4, 5, 6, 7], owner: [-15, 5],
    thanks: 'My old whistle! Listen… there they come. Thank you, friend.', thanksBy: 'Grandpa Odu', medal: 'Finder\'s Heart',
    takeaway: 'The best finders ask the locals. Asking for help is a skill, not a weakness.' },
  { id: 'm2', world: 'mudlark', place: 'arrival', type: 'escort', title: 'Calf in the Reeds', giver: 'ezra', hook: 'A calf is lost!',
    story: 'A Clayhorn calf followed a butterfly too far and can\'t find its herd. Lead it back to the meadow. It will stay right beside you.',
    steps: ['Look at the Clayhorn calf and pinch to say hello', 'Lead it to the herd (pinch the marker or fly there)'], species: 'clayhorn', baby: [9, 0, 20], babyScale: 0.9,
    thanks: 'The herd is blooming! Their antlers flower when they feel safe.', thanksBy: 'Ezra', medal: 'Calf Guide',
    takeaway: 'Being patient with someone slower than you is its own kind of strength.' },
  { id: 'p1', world: 'paradox', place: 'arrival', type: 'repair', title: 'The Loop Bridge', giver: 'wren', hook: 'Fix it in order!',
    story: 'The Loop Bridge in Paradox Gardens only holds if you fix it in exactly the right order. It\'s that kind of bridge. Wren and Ezra are waiting to cross.',
    steps: ['Look at the glowing crack and pinch to seal it (in order)'], prop: 'loopbridge', site: [0, -0.4, 24], count: [3, 4, 5, 6], walkers: ['wren', 'ezra'],
    thanks: 'It held! Even though it looks like it shouldn\'t.', thanksBy: 'Wren', medal: 'Paradox Fixer',
    takeaway: 'Real fact: the "impossible staircase" that seems to climb forever was described by Lionel and Roger Penrose in 1958.' },
  { id: 'p2', world: 'paradox', place: 'arrival', type: 'calm', title: 'The Tangled Tail', giver: 'ines', hook: 'Poor thing!',
    story: 'The Grand Twistail\'s endless tail got twisted into worry-knots by the Distorter\'s tricks. Untie each knot with your power, gently.',
    steps: ['Look at a purple worry-knot and pinch (your power unties it)'], species: 'twistail', site: [0, -1.2, 34], giantScale: 7, count: [3, 4, 5, 6],
    knots: [[0.3, 0.55, -0.55], [-0.3, 0.3, -0.5], [0.0, 0.7, -0.75], [0.25, 0.2, -0.7], [-0.2, 0.85, -0.45], [0.35, 0.95, -0.3]],
    thanks: 'It\'s purring so loud the hedges are shaking!', thanksBy: 'Ines', medal: 'Loop Soother',
    takeaway: 'When someone is tangled up, patience untangles more than force ever could.' },

  // ------------------------------------------------------------ Big City
  { id: 'metro-fire', world: 'metro', place: 'arrival', type: 'douse', title: 'Put Out the Blaze', giver: 'dana', hook: 'The roof is burning!', goal: 'fire', needs: ['rooftopFire'], lv: 'Cool every flame on the roof, or knock the water tank open', back: 17, lift: 5, emit: ['fireOut', { world: 'metro' }],
    story: 'A rooftop downtown is burning with people up there. Cool the flames, or break open the water tank beside them.',
    steps: ['Look at a flame and use your power until it goes out'], at: 'rooftopFire', count: [3, 4, 5, 6],
    thanks: 'Fire is out. The whole block can breathe again.', medal: 'Flame Tamer', takeaway: 'Real fact: a fire needs heat, fuel and oxygen. Take away any one and it goes out.' },
  { id: 'metro-robbery', world: 'metro', place: 'arrival', type: 'heist', title: 'The Robot Bank Job', giver: 'dana', hook: 'Robots at the bank!', goal: 'robbery', needs: ['vault'], lv: 'Switch off every robot in the vault crew', raid: true, mark: 'Robot crew', back: 16, lift: 3,
    story: 'A crew of runaway robots is wheeling the gold out of the bank vault. Switch off every one of them and the gold stays home.',
    steps: ['Look at a robot and pinch to switch it off', 'Look at each dropped gold crate and pinch to return it to the vault'], from: 'vault', to: 'getaway', count: [3, 4, 5, 6],
    thanks: 'Every bar is back. Those robots are going to the repair shop.', medal: 'Vault Keeper', takeaway: 'Those were people\'s savings. Guarding what others worked for is real hero work.' },
  { id: 'metro-crime', world: 'metro', place: 'arrival', type: 'clues', title: 'Who Opened the Vault?', giver: 'dana', hook: 'A mystery!', goal: 'crime', needs: ['clue1', 'clue2', 'clue3'], lv: 'Fly close to each of the three clues and look at it', mark: 'Clue', back: 4, lift: 1.4, wait: 15,
    story: 'People are already blaming the night guard for the vault. Find three clues first, then ask what fits ALL of them. A fair detective never guesses.',
    steps: ['Look at each glowing magnifier and pinch to study the clue', 'Which explanation fits all three clues? Look at it and pinch'],
    clues: ['Clue one: round, oily wheel marks by the bank steps. Shoes do not roll.', 'Clue two: the night guard\'s tram ticket, stamped at six ten. The vault opened at six twelve.', 'Clue three: a magnet clamp behind the site fence. Its number matches the robots.'],
    suspects: [{ label: 'The night guard', why: 'His ticket puts him on a tram two minutes before the vault opened. He could not be in two places.' }, { label: 'The robot crew', why: 'Yes! The wheel marks and the numbered clamp both point to the robots, and the ticket clears the guard.' }, { label: 'A bank customer', why: 'Shoes do not roll. Check the marks by the steps again.' }], answer: 1,
    thanks: 'I will go and tell the guard myself. He is owed an apology.', medal: 'Fair Detective', takeaway: 'Fair conclusions come from evidence. It is okay to say "I do not know yet".' },
  { id: 'metro-tram', world: 'metro', place: 'arrival', type: 'halt', title: 'Runaway Tram', giver: 'dana', hook: 'No brakes!', goal: 'tram', needs: ['tram'], lv: 'Get low in front of the tram, face it, and push it to a stop', mark: 'Tram', back: 13, lift: 1.5,
    story: 'An empty tram lost its brakes and is rolling toward the crossing. Push against it again and again until it stops.',
    steps: ['Look at the tram and pinch to push back (several times)'], from: 'tram', to: 'tramStop', model: 'tram', count: [3, 4, 5, 6],
    thanks: 'Stopped, with room to spare. Nicely done.', medal: 'Gentle Giant', takeaway: 'Real fact: heavy things take a long distance to stop. That is why we wait at crossings.' },
  { id: 'metro-tower', world: 'metro', place: 'arrival', type: 'halt', title: 'Demolition Day', giver: 'hollis', hook: 'That tower is unsafe!', goal: 'tower', needs: ['tower'], lv: 'The tower is empty and condemned. Fly up and punch it, blast it or throw cars at it', mark: 'Empty tower', back: 36, lift: 2,
    story: 'The old tower is empty, fenced off and marked for demolition. The city needs it down today.', steps: ['Bring down the empty tower'], from: 'tower', model: 'boulder', count: [3, 4, 5, 6],
    thanks: 'Safely down. Now they can build something new there.', medal: 'Demolition Pro', takeaway: 'Real demolition crews empty and fence a building long before it comes down.' },
  { id: 'metro-power', world: 'metro', place: 'arrival', type: 'fix', title: 'Lights Back On', giver: 'hollis', hook: 'The bank is dark!', needs: ['bank'],
    story: 'The robots yanked the bank\'s power boxes. Reconnect them in order so the lamps come back on.', steps: ['Look at the glowing power box and pinch to reconnect it'], at: 'bank', count: [3, 4, 5, 6], order: true,
    thanks: 'Lights on! The lobby looks grand again.', medal: 'Bright Spark', takeaway: 'Real fact: a circuit only works when the loop is complete.' },

  // ------------------------------------------------------------ Open Ocean
  { id: 'ocean-boat', world: 'ocean', place: 'arrival', type: 'rescue', title: 'Boat in Trouble', giver: 'marlo', hook: 'We are taking water!', goal: 'boat', needs: ['boat'], lv: 'Hit the three leaks with your power to seal them', mark: 'Leak', back: 11, lift: 3,
    story: 'A trawler is taking on water with her crew aboard. There are three leaks in the hull. Seal them all and she will ride high again.', steps: ['Look at each sailor and pinch to scoop them up', 'Look at the Safe Haven and pinch (or fly there)'],
    prop: 'boat', siteSpot: 'boat', havenSpot: 'harbor', haven: [-14, -1, 20], people: [['kai', 'ines'], ['kai', 'ines', 'bram'], ['kai', 'ines', 'bram'], ['kai', 'ines', 'bram', 'ana']],
    thanks: 'Dry socks at last! Thank you, hero.', medal: 'Sea Rescuer', takeaway: 'Real fact: waves carry energy across the sea, but the water itself mostly moves in circles.' },
  { id: 'ocean-rig', world: 'ocean', place: 'arrival', type: 'douse', title: 'Rig Fire', giver: 'marlo', hook: 'Fire on the rig!', goal: 'rig', needs: ['rig'], lv: 'Put out every fire on the rig', mark: 'Fire', back: 18, lift: 4,
    story: 'The rig is burning and the wind is rising. Two of the crew are waiting on the top deck. Smother every flame.', steps: ['Look at a flame and use your power until it goes out'], at: 'rig', count: [3, 4, 5, 6],
    thanks: 'Out cold. The seabirds thank you.', medal: 'Rig Firefighter', takeaway: 'Keeping the sea clean protects everything that lives in it.' },
  { id: 'ocean-whirlpool', world: 'ocean', place: 'arrival', type: 'fix', title: 'Calm the Whirlpool', giver: 'marlo', hook: 'The sea is spinning!', goal: 'whirlpool', needs: ['whirlpool'], lv: 'Hit the three glowing cores until each one goes dark', mark: 'Core', back: 20, lift: 6,
    story: 'A runaway pump machine is churning a whirlpool. Shut down its three glowing cores and the water will settle.', steps: ['Look at a glowing pylon and pinch to switch it off'], at: 'whirlpool', count: [3, 4, 5, 6], spread: 9,
    thanks: 'Smooth as glass. You can hear the whales again.', medal: 'Sea Calmer', takeaway: 'Real fact: most real whirlpools come from tides pushing water past rocks and islands.' },
  { id: 'ocean-race', world: 'ocean', place: 'arrival', type: 'race', title: 'Storm Race', giver: 'marlo', hook: 'Beat the storm!', needs: [], emit: ['raceWon', { world: 'ocean' }],
    story: 'Fly the weather beacon through every buoy ring before the storm closes in.', steps: ['Fly through the glowing ring, or look at it and pinch to glide there'],
    ringSpots: ['buoy1', 'buoy2', 'buoy3', 'buoy4', 'buoy5'], rings: [[0, 0, 18], [12, 1, 34], [4, 2, 52], [-12, 1, 68], [-4, 3, 84], [10, 2, 100], [0, 3, 116]], count: [4, 5, 6, 7], time: [45, 35, 28, 22], cargo: 'lantern', receiver: 'kai', destName: 'Lighthouse',
    thanks: 'The beacon is in place. Every boat can find home now.', medal: 'Storm Runner', takeaway: 'Real fact: sailors read swell and clouds to guess the weather before it arrives.' },
  { id: 'ocean-cleanup', world: 'ocean', place: 'arrival', type: 'collect', title: 'Clear the Lane', giver: 'cora', hook: 'Cargo overboard!', goal: 'freight', needs: ['freight'], lv: 'Grab four lost containers and throw them clear of the shipping lane', mark: 'Lost cargo', back: 12, lift: 4,
    story: 'Containers broke loose in the storm and are floating right where the ships pass. Grab four of them and throw them clear of the lane.', steps: ['Look at a floating barrel and pinch to scoop it up'], at: 'freight', to: 'harbor', item: 'barrel', count: [4, 5, 6, 7],
    thanks: 'The lane is clear. Every ship can pass safely tonight.', medal: 'Reef Keeper', takeaway: 'Real fact: a lost container can float for weeks, low in the water, where a ship may not see it.' },
  { id: 'ocean-dolphins', world: 'ocean', place: 'arrival', type: 'race', title: 'Dolphin Flight', giver: 'marlo', hook: 'Look, dolphins!', goal: 'dolphins', needs: ['dolphins'], lv: 'Fly low and keep pace with the dolphins', mark: 'Dolphins', back: 9, lift: 4,
    story: 'A pod of dolphins wants company. Stay with them for a while.', steps: ['Fly with the dolphins'], rings: [[0, 0, 18], [8, 0, 32], [0, 0, 48], [-8, 0, 64], [0, 0, 80], [8, 0, 96], [0, 0, 112]], count: [4, 5, 6, 7], time: [45, 35, 28, 22], cargo: 'lantern', receiver: 'kai',
    thanks: 'They liked you!', medal: 'Dolphin Friend', takeaway: 'Real fact: dolphins call each other with their own signature whistles.' },
  { id: 'ocean-raft', world: 'ocean', place: 'arrival', type: 'fix', title: 'Ice Bridge', giver: 'cora', hook: 'The raft is adrift!', goal: 'raft', needs: ['raft'], lv: 'Freeze the five slush patches to make a bridge to the life raft', mark: 'Slush', back: 12, lift: 4,
    story: 'Two people are stuck on a life raft. Freeze a path of ice across the water to them.', steps: ['Look at a glowing patch and pinch to freeze it'], at: 'raft', count: [3, 4, 5, 6], fixKind: 'freeze',
    thanks: 'Look, they are climbing on already.', medal: 'Raft Maker', takeaway: 'Real fact: ice floats because water expands as it freezes, so ice is lighter than the water under it.' },

  // ------------------------------------------------------------ High Peaks
  { id: 'summit-climbers', world: 'summit', place: 'arrival', type: 'rescue', title: 'Stranded Climbers', giver: 'tenzin', hook: 'Climbers up high!', goal: 'climbers', needs: ['climbers'], lv: 'Fly close to the ledge and hold still while they clip on', lvs: ['Fly close to the ledge and hold still while they clip on', 'They are on your line. Fly down to the orange tents'], mark: 'Climbers', marks: ['Climbers', 'Base camp'], back: 6, lift: 1, emit: ['climbersSaved', {}],
    story: 'A team of climbers is stuck on a ledge as the cold sets in. Get close so they can clip onto your rescue line, then bring all three down to camp.', steps: ['Look at each climber and pinch to scoop them up', 'Look at base camp and pinch (or fly there)'],
    siteSpot: 'climbers', havenSpot: 'camp', haven: [-12, -2, 22], people: [['kai', 'ines'], ['kai', 'ines', 'bram'], ['kai', 'ines', 'bram'], ['kai', 'ines', 'bram', 'ezra']],
    thanks: 'Warm tents and hot soup. You are a marvel.', medal: 'Mountain Angel', takeaway: 'Real rule: good climbers turn back when the weather turns. The summit will wait.' },
  { id: 'summit-avalanche', world: 'summit', place: 'arrival', type: 'halt', title: 'Stop the Avalanche', giver: 'tenzin', hook: 'Snow is moving!', goal: 'avalanche', needs: ['avalanche'], lv: 'Freeze or blast the sliding snow until it stops', mark: 'Avalanche', back: 48, lift: 20,
    story: 'The snow above camp is about to break loose. Get in front of it and freeze it, blast it or drop a boulder on it until it stops.', steps: ['Look at the rolling snow and pinch (several times)'], from: 'avalanche', fromLocal: [6, 16, 52], to: 'camp', toLocal: [-12, -2, 22], model: 'boulder', count: [4, 5, 6, 7],
    thanks: 'Stopped cold. The camp never even woke up.', medal: 'Snow Wall', takeaway: 'Real fact: forests on a slope help hold snow in place.' },
  { id: 'summit-stream', world: 'summit', place: 'arrival', type: 'collect', title: 'Clear the Forest Stream', giver: 'tenzin', hook: 'The stream is blocked!', goal: 'stream', needs: ['forestStream'], lv: 'Grab each fallen log and set it down out of the water', mark: 'Fallen log', back: 5, lift: 2,
    story: 'Fallen logs have dammed the stream in the Old Forest. Lift all three out and set them on the bank.', steps: ['Look at a log and pinch to lift it out'], at: 'forestStream', item: 'log', count: [3, 4, 5, 6],
    thanks: 'Listen to that water run!', medal: 'Forest Friend', takeaway: 'Real fact: the rings in a tree stump record one year each.' },
  { id: 'summit-cablecar', world: 'summit', place: 'arrival', type: 'collect', title: 'Cable Car Carry', giver: 'tenzin', hook: 'The cable car is stuck!', goal: 'cablecar', needs: ['cableCar', 'dock'], lv: 'Grab the stuck cable car with a fist', lvs: ['Grab the stuck cable car with a fist', 'Carry it to the yellow ring by the hut and set it down softly'], mark: 'Cable car', marks: ['Cable car', 'Yellow ring'], back: 7, lift: 2,
    story: 'The wind jammed the cable car high on its line with people inside. Take hold of it, keep it level, and carry it to the yellow ring by the hut.', steps: ['Carry the cable car down'], at: 'cableCar', to: 'dock', item: 'junk', count: [1, 1, 1, 1],
    thanks: 'They did not spill a drop of cocoa. That is real strength.', medal: 'Gentle Hands', takeaway: 'Real fact: cable cars have a second brake that grips the cable if anything goes wrong.' },
  { id: 'summit-forest', world: 'summit', place: 'arrival', type: 'fix', title: 'Give the Trees Back', giver: 'tenzin', hook: 'They are cutting it all down!', goal: 'forest', needs: ['loggers'], lv: 'Switch off the robot logging machine', lvs: ['Switch off the robot logging machine', 'Fly low over each glowing ring to plant a new tree'], mark: 'Machine', marks: ['Machine', 'Plant here'], back: 12, lift: 4, backs: [12, 1],
    story: 'A robot logging machine is stuck on cut, cut, cut. Switch it off, then plant six young trees where the old ones stood.', steps: ['Look at a glowing switch and pinch'], at: 'loggers', count: [3, 4, 5, 6],
    thanks: 'Come back in fifty years and stand in their shade.', medal: 'Tree Planter', takeaway: 'Real fact: a big tree can lift hundreds of litres of water a day from its roots to its leaves.' },
  { id: 'summit-lake', world: 'summit', place: 'arrival', type: 'fix', title: 'Mend the Frozen Lake', giver: 'tenzin', hook: 'The ice is cracking!', needs: ['lake'],
    story: 'Cracks are spreading across the lake where the deer cross. Freeze them shut, in order.', steps: ['Look at the glowing crack and pinch to freeze it shut'], at: 'lake', count: [3, 4, 5, 6], order: true, fixKind: 'freeze',
    thanks: 'Solid again. The deer can cross.', medal: 'Ice Mender', takeaway: 'Real safety: never walk on lake ice without a grown-up who knows it is thick enough.' },
  { id: 'summit-lost', world: 'summit', place: 'arrival', type: 'clues', title: 'The Missing Hiker', giver: 'tenzin', hook: 'Someone is missing!', needs: ['clue1', 'clue2', 'clue3'],
    story: 'A hiker did not come back. Read three signs on the trail, then decide where to search. Use all the clues.', steps: ['Look at each glowing magnifier and pinch to study it', 'Where should we search? Look and pinch'],
    clues: ['Sign 1: fresh boot prints head downhill.', 'Sign 2: an empty water bottle lies on the trail. They will be thirsty.', 'Sign 3: the wind is loud up high but you can hear running water below.'],
    suspects: [{ label: 'Up on the ridge', why: 'The prints go downhill, not up.' }, { label: 'Down by the stream', why: 'Yes! Downhill prints, thirst and the sound of water all point there.' }, { label: 'Back at camp', why: 'We checked camp, and the prints lead away from it.' }], answer: 1,
    thanks: 'Found, safe and very thirsty. Great thinking.', medal: 'Trail Reader', takeaway: 'Real safety: if you are lost, stay put, stay warm and make noise.' },

  // ------------------------------------------------------------ Low Orbit
  { id: 'orbit-satellite', world: 'orbit', place: 'arrival', type: 'fix', title: 'Repair the Satellite', giver: 'nova', hook: 'We lost the signal!', goal: 'satellite', needs: ['satellite'], lv: 'Three panels drifted off. Push or carry each one back', mark: 'Loose panel', back: 12, lift: 2, emit: ['satelliteFixed', {}],
    story: 'A weather satellite went quiet. Three of its solar panels tore loose and are drifting nearby. Push each one home so storms can be seen early again.', steps: ['Look at the glowing fault and pinch to repair it'], at: 'satellite', count: [3, 4, 5, 6], order: true,
    thanks: 'Signal is back. You just helped millions of people plan their day.', medal: 'Star Mechanic', takeaway: 'Real fact: weather satellites watch storms form long before they reach land.' },
  { id: 'orbit-junk', world: 'orbit', place: 'arrival', type: 'collect', title: 'Space Sweeper', giver: 'nova', hook: 'Junk incoming!', goal: 'junk', needs: ['junkField'], lv: 'Push 5 pieces of junk into the green rings', mark: 'Junk', back: 13, lift: 2,
    story: 'Old scraps are circling fast. Push five of them into the green rings, where they burn up safely high above the ground.', steps: ['Look at a piece of junk and pinch to catch it'], at: 'junkField', to: 'burnPath', toLocal: [0, -16, 40], item: 'junk', count: [4, 5, 6, 7],
    thanks: 'Clear skies, the highest ones there are.', medal: 'Orbit Sweeper', takeaway: 'Real fact: orbiting junk moves several kilometres every second, so even tiny bits matter.' },
  { id: 'orbit-asteroid', world: 'orbit', place: 'arrival', type: 'halt', title: 'Nudge the Asteroid', giver: 'nova', hook: 'Rock on approach!', goal: 'asteroid', needs: ['asteroid'], lv: 'Keep hitting the asteroid to nudge it off course', mark: 'Asteroid', back: 75, lift: 6,
    story: 'A tumbling rock is drifting toward the station. A few gentle nudges will stop it.', steps: ['Look at the asteroid and pinch to nudge it (several times)'], from: 'asteroid', fromLocal: [14, 10, 60], to: 'station', toLocal: [-10, 0, 24], model: 'asteroid', count: [3, 4, 5, 6],
    thanks: 'Drifting away nicely. Textbook.', medal: 'Asteroid Nudger', takeaway: 'Real fact: in 2022 NASA\'s DART craft changed an asteroid\'s orbit by bumping into it.' },
  { id: 'orbit-astronaut', world: 'orbit', place: 'arrival', type: 'rescue', title: 'Spacewalk Rescue', giver: 'nova', hook: 'Tether snapped!', goal: 'crew', needs: ['airlock', 'astronauts'], lv: 'Fly right up to an astronaut, then stay beside them all the way in', mark: 'Astronaut', back: 7, lift: 1,
    story: 'Two astronauts drifted loose on a spacewalk. Fly to each one and stay close while they jet back to the airlock.', steps: ['Look at each astronaut and pinch to scoop them up', 'Look at the station airlock and pinch (or fly there)'],
    siteSpot: 'astronauts', site: [-18, 8, 46], havenSpot: 'airlock', haven: [-10, -2, 24], people: [['ines', 'kai'], ['ines', 'kai'], ['ines', 'kai', 'ana'], ['ines', 'kai', 'ana']],
    thanks: 'Back inside. That view was nice but I am done for today.', medal: 'Lifeline', takeaway: 'There is no sound in space. Astronauts talk by radio.' },
  { id: 'orbit-hauler', world: 'orbit', place: 'arrival', type: 'fix', title: 'Runaway Salvager', giver: 'nova', hook: 'It is grabbing everything!', goal: 'hauler', needs: ['satellite'], lv: 'Hit the salvager\'s glowing cores until it powers down', boss: true, mark: 'Salvager', back: 30, lift: 6,
    story: 'A salvage machine lost its orders and is grabbing whatever it can reach. Switch it off.', steps: ['Look at a glowing switch and pinch'], at: 'satellite', atLocal: [0, 0, 40], count: [3, 4, 5, 6],
    thanks: 'Powered down and ready for repairs.', medal: 'Machine Tamer', takeaway: 'Good engineers give every machine a safe off switch.' },
  { id: 'orbit-rings', world: 'orbit', place: 'arrival', type: 'race', title: 'Orbit Run', giver: 'nova', hook: 'Beat the sunrise!', needs: [], emit: ['raceWon', { world: 'orbit' }],
    story: 'Carry the data letter through every ring before the sunrise.', steps: ['Fly through the glowing ring, or look at it and pinch to glide there'],
    ringSpots: ['ring1', 'ring2', 'ring3', 'ring4', 'ring5'], rings: [[0, 2, 18], [-12, 6, 34], [-2, 10, 50], [12, 8, 66], [4, 3, 82], [-10, 6, 98], [0, 10, 114]], count: [4, 5, 6, 7], time: [45, 35, 28, 22], cargo: 'letter', receiver: 'ines', destName: 'Station',
    thanks: 'Data delivered. The scientists are cheering.', medal: 'Sunrise Racer', takeaway: 'Real fact: a lap around Earth in low orbit takes about an hour and a half.' }
];
const MAP = Object.fromEntries(MISSIONS.map(m => [m.id, m]));
const WORLD_NAME = { aurelia: 'Aurelia', metro: 'Big City', ocean: 'Open Ocean', shatterbelt: 'Shatterbelt', mudlark: 'Mudlark Hollow', summit: 'High Peaks', lumen: 'Lumen Grid', paradox: 'Paradox Gardens', orbit: 'Low Orbit' };
const WORLD_PAL = Object.fromEntries(Object.keys(WORLD_NAME).map(k => [k, k]));
const WORLD_COL = { aurelia: '#ffb347', metro: '#ff9a5c', ocean: '#5fd0ff', shatterbelt: '#8fd3ff', mudlark: '#e9944f', summit: '#b7d9ff', lumen: '#37e8ff', paradox: '#c8a2ff', orbit: '#8aa8ff' };
const OLD_GROUND = w => w === 'mudlark' || w === 'paradox';

// ============================================================== props (one merged mesh each)
const propCache = {};
function prop(kind) {
  if (propCache[kind]) return propCache[kind];
  const K = new Kit(); const sph = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
  const cyl = (a, b, h, s = 16, o = false, ts = 0, tl = TAU) => new THREE.CylinderGeometry(a, b, h, s, 1, o, ts, tl);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const tor = (r, t, rs = 8, ts = 32, arc = TAU) => new THREE.TorusGeometry(r, t, rs, ts, arc);
  if (kind === 'platform') {
    const stone = CL(0xe6dff0), rock = CL(0x9b8fb5), gold = CL(0xf2c14e);
    K.add(cyl(3.6, 3.4, 0.6, 28, false, 0.4, TAU * 0.83), (x, y, z) => vnoise(x * 2, 0, z * 2) > 0.62 ? mixc(stone, rock, 0.5) : stone, 0);
    K.add(new THREE.ConeGeometry(3.3, 3.2, 14, 1, false, 0.4, TAU * 0.83), (x, y, z) => mixc(rock, CL(0x6f6390), vnoise(x, y * 2, z)), 0, 0, -1.9, 0, 1, 1, 1, PI);
    K.add(tor(3.55, 0.09, 6, 40, TAU * 0.83), gold, 0, 0, 0.32, 0, 1, 1, 1, PI / 2, 0, 0.4 - PI / 2);
    for (let i = 0; i < 5; i++) { const a = 0.6 + i * 0.95; K.add(box(0.05, 0.02, 1.6), CL(0x5a4a70), 0, Math.cos(a) * 1.6, 0.31, Math.sin(a) * 1.6, 1, 1, 1, 0, a, 0); }
    K.add(cyl(0.06, 0.08, 2.2, 8), CL(0x3e5a8c), 0, -2.2, 1.4, -1.2); K.add(sph(0.22), CL(0xfff2b8), 0, -2.2, 2.6, -1.2, 1, 1, 1, 0, 0, 0, 1.2);
  } else if (kind === 'debris') {
    const g = new THREE.IcosahedronGeometry(0.45, 0); K.add(g, CL(0x9b8fb5), 0);
  } else if (kind === 'balloon') {
    const env = new THREE.LatheGeometry([[0, -1.6], [1.1, -1.2], [2.6, 0.2], [3.1, 1.8], [2.8, 3.2], [1.8, 4.2], [0, 4.6]].map(p => new THREE.Vector2(p[0], p[1])), 24);
    const pal = [CL(0xff9fc7), CL(0xfff3e4), CL(0xffd56b), CL(0xfff3e4)];
    K.add(env, (x, y, z) => pal[Math.floor(((Math.atan2(z, x) + PI) / TAU) * 12) % 4], 0, 0, 4.2, 0);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; K.add(new THREE.ConeGeometry(0.5, 0.9, 6), CL(0xff7fa8), 0, Math.cos(a) * 1.0, 2.3, Math.sin(a) * 1.0, 1, 1, 0.4, PI, a, 0); }
    K.add(cyl(1.45, 1.25, 1.0, 20, true), CL(0xa8743f), 0, 0, 0, 0); K.add(cyl(1.2, 1.2, 0.08, 20), CL(0x7a5230), 0, 0, -0.42, 0);
    K.add(tor(1.45, 0.08, 6, 28), CL(0x7a5230), 0, 0, 0.5, 0, 1, 1, 1, PI / 2);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.78; K.add(cyl(0.025, 0.025, 2.6, 4), CL(0x5a4030), 0, Math.cos(a) * 1.25, 1.75, Math.sin(a) * 1.25, 1, 1, 1, 0, 0, 0); }
    K.add(cyl(0.25, 0.3, 0.4, 10), CL(0x55607a), 0, 0, 2.6, 0);
  } else if (kind === 'rockcamp') {
    const g = new THREE.IcosahedronGeometry(4, 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + 0.18 * (vnoise(x * 0.6, y * 0.6, z * 0.6) - 0.5); p.setXYZ(i, x * n, Math.min(y * n, 1.0) - (y > 0.9 ? 0 : 0), z * n); }
    g.computeVertexNormals(); K.add(g, (x, y, z, nx, ny) => ny > 0.7 ? CL(0xb8aca0) : mixc(CL(0x8a7f78), CL(0x5f564f), vnoise(x, y, z)), 0, 0, -1.0, 0);
    K.add(new THREE.ConeGeometry(1.3, 1.6, 4), CL(0xff9a3d), 0, 1.8, 0.8, -1.0, 1, 1, 1, 0, 0.78, 0);
    K.add(cyl(0.04, 0.04, 2.4, 6), CL(0xd8e2ee), 0, -2.4, 1.2, 1.4); K.add(box(0.9, 0.5, 0.03), CL(0x6fd3ff), 0, -1.95, 2.1, 1.4, 1, 1, 1, 0, 0, 0, 0.4);
    K.add(sph(0.2), CL(0xffd24a), 0, 0.2, 0.3, 1.8, 1, 1, 1, 0, 0, 0, 1.4);
    K.add(cyl(0.05, 0.05, 3, 6), CL(0xd8e2ee), 0, 3.2, -0.2, 0, 1, 1, 1, 0, 0, 1.2); // snapped tether
  } else if (kind === 'airship') {
    const env = new THREE.CapsuleGeometry(3, 9, 6, 20); env.rotateX(PI / 2);
    K.add(env, (x, y, z) => (Math.floor((z + 8) / 2.2) % 2 ? CL(0xf7f7ff) : CL(0x6fb4ff)), 0, 0, 3, 0);
    K.add(box(2.2, 1.4, 5), CL(0xa8743f), 0, 0, -0.6, 0); K.add(box(2.3, 0.2, 5.1), CL(0xffd56b), 0, 0, 0.1, 0);
    for (let i = 0; i < 4; i++) K.add(box(0.3, 0.5, 0.6), CL(0xfff6c8), 0, i < 2 ? 1.12 : -1.12, -0.4, (i % 2 ? 1 : -1) * 1.2, 1, 1, 1, 0, 0, 0, 0.8);
    for (const s of [1, -1]) { K.add(box(0.15, 2.4, 2.2), CL(0xff8a7a), 0, s * 0.0, 3 + s * 2.2, -7, 1, 1, 1, s > 0 ? 0 : PI / 2, 0, s > 0 ? 0 : PI / 2); }
    K.add(cyl(0.3, 0.3, 0.6, 10), CL(0x55607a), 0, 0, -0.6, -3, 1, 1, 1, PI / 2);
    K.add(tor(1.4, 0.06, 6, 16, PI), CL(0x8a6a4a), 0, 0, -2.0, 1, 1, 1, 1, 0, 0, PI); // torn net
  } else if (kind === 'mother') { // a much bigger Glowjelly drawn as a prop
    return null;
  } else if (kind === 'crate') {
    K.add(box(0.9, 0.9, 0.9), CL(0xc9935a), 0); for (const a of [0, PI / 2]) K.add(box(0.95, 0.12, 0.95), CL(0x6fb4ff), 0, 0, 0, 0, 1, 1, 1, 0, a, PI / 2);
    K.add(new THREE.SphereGeometry(0.9, 14, 6, 0, TAU, 0, PI / 2), (x, y, z) => Math.floor((Math.atan2(z, x) + PI) / TAU * 8) % 2 ? CL(0xff8a7a) : CL(0xfff3e4), 0, 0, 1.4, 0, 1, 0.55, 1);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.78; K.add(cyl(0.015, 0.015, 1.1, 4), CL(0x5a4030), 0, Math.cos(a) * 0.55, 0.95, Math.sin(a) * 0.55, 1, 1, 1, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); }
  } else if (kind === 'bubble') {
    K.add(sph(1, 20, 14), CL(0xd8fbff), 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0.25);
  } else if (kind === 'perch') { // a broken-off slab of the sky city: paving on top, rough rock below
    const g = new THREE.IcosahedronGeometry(1.5, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.42 * (vnoise(x * 1.3 + 4, y * 1.3, z * 1.3) - 0.5); p.setXYZ(i, x * n, y > 0 ? Math.min(0, y - 0.35 * n) : y * n * (0.75 + 0.5 * vnoise(x * 2, 3, z * 2)), z * n); }
    g.computeVertexNormals(); K.add(g, (x, y, z, nx, ny) => ny > 0.6 ? mixc(CL(0xb9aea0), CL(0x8f867c), vnoise(x * 3, 0, z * 3)) : mixc(CL(0x8a7d74), CL(0x51483f), vnoise(x * 1.6, y * 2.4, z * 1.6)), 0);
  } else if (kind === 'haven') {
    K.add(cyl(3.2, 2.9, 0.4, 32), CL(0xf4fff9), 0, 0, -0.2, 0); K.add(new THREE.ConeGeometry(2.9, 1.8, 20), CL(0xb6a8d8), 0, 0, -1.3, 0, 1, 1, 1, PI);
    K.add(new THREE.TorusGeometry(3.05, 0.1, 6, 48), CL(0x7cf4ff), 0, 0, 0.02, 0, 1, 1, 1, PI / 2, 0, 0, 1.0);
    K.add(new THREE.RingGeometry(1.0, 1.25, 32), CL(0x8cff6a), 0, 0, 0.01, 0, 1, 1, 1, -PI / 2, 0, 0, 0.7);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.3; K.add(sph(0.3, 10, 8), CL(0x7fd6a0), 0, Math.cos(a) * 2.6, 0.18, Math.sin(a) * 2.6, 1, 0.8, 1); K.add(sph(0.11, 8, 6), CL([0xff9fc7, 0xffd56b, 0xc6a3ff][i % 3]), 0, Math.cos(a) * 2.6, 0.45, Math.sin(a) * 2.6, 1, 1, 1, 0, 0, 0, 0.5); }
  } else if (kind === 'ring') {
    K.add(tor(3.2, 0.2, 8, 40), CL(0xffffff), 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0.9);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; K.add(sph(0.28, 6, 4), CL(0xfff6d0), 0, Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0, 1, 1, 1, 0, 0, 0, 1.3); }
  } else if (kind === 'gate') { // slim light gate for the realistic worlds
    K.add(tor(3.2, 0.07, 10, 72), CL(0xffffff), 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0.9); K.add(tor(3.36, 0.05, 8, 72), CL(0x39424e), 0); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; K.add(box(0.34, 0.2, 0.26), CL(0x39424e), 0, Math.cos(a) * 3.36, Math.sin(a) * 3.36, 0, 1, 1, 1, 0, 0, a); }
  } else if (kind === 'tower') {
    K.add(cyl(1.7, 2.1, 7, 16), (x, y) => Math.floor((y + 4) / 1.4) % 2 ? CL(0xfff3e4) : CL(0xc6a3ff), 0, 0, -3.7, 0); K.add(cyl(2.6, 2.4, 0.4, 20), CL(0xf2c14e), 0, 0, -0.2, 0);
    K.add(new THREE.ConeGeometry(2.4, 3, 6), CL(0x9b7bff), 0, 0, -8.7, 0, 1, 1, 1, PI);
    K.add(new THREE.SphereGeometry(0.6, 14, 10), CL(0xffe9a0), 0, 1.6, 0.6, -1.4, 1, 1, 1, 0, 0, 0, 0.2); // bowl for the flame
    K.add(cyl(0.6, 0.35, 0.5, 14), CL(0xf2c14e), 0, 1.6, 0.25, -1.4);
  } else if (kind === 'lantern') {
    K.add(new THREE.LatheGeometry([[0, -0.3], [0.22, -0.25], [0.3, 0], [0.22, 0.25], [0, 0.3]].map(p => new THREE.Vector2(p[0], p[1])), 14), CL(0xffd27a), 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 1.4);
    K.add(cyl(0.12, 0.16, 0.08, 10), CL(0xb5532e), 0, 0, 0.32, 0); K.add(tor(0.1, 0.02, 6, 12, PI), CL(0xb5532e), 0, 0, 0.38, 0);
  } else if (kind === 'letter') {
    K.add(box(0.7, 0.45, 0.06), CL(0xfffbf0), 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0.6); K.add(box(0.5, 0.06, 0.07), CL(0xff4fd8), 0, 0, 0.05, 0, 1, 1, 1, 0, 0, 0.5, 0.8); K.add(box(0.5, 0.06, 0.07), CL(0xff4fd8), 0, 0, 0.05, 0, 1, 1, 1, 0, 0, -0.5, 0.8);
    K.add(sph(0.08, 8, 6), CL(0xff4fd8), 0, 0, 0, 0.05, 1, 1, 0.4, 0, 0, 0, 1);
  } else if (kind === 'whistle') {
    K.add(new THREE.CapsuleGeometry(0.16, 0.3, 4, 10), CL(0xd9773e), 0, 0, 0, 0, 1, 1, 1, 0, 0, PI / 2, 0.4); K.add(cyl(0.05, 0.07, 0.25, 8), CL(0xf1d2a8), 0, 0.33, 0.02, 0, 1, 1, 1, 0, 0, PI / 2);
    for (let i = 0; i < 3; i++) K.add(sph(0.03, 6, 4), CL(0x3a2418), 0, -0.1 + i * 0.1, 0.15, 0);
  } else if (kind === 'knot') {
    K.add(new THREE.TorusKnotGeometry(0.5, 0.17, 56, 8, 2, 3), (x, y, z) => mixc(CL(0x8a4fe0), CL(0xe6c8ff), 0.5 + 0.5 * Math.sin(x * 6 + z * 5)), 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 1.3);
  } else if (kind === 'digspot') {
    const g = new THREE.SphereGeometry(0.62, 14, 5, 0, TAU, 0, PI / 2); g.scale(1, 0.4, 1);
    K.add(g, (x, y) => mixc(CL(0x6a4228), CL(0xa8703f), Math.min(1, y * 4)), 0);
    K.add(new THREE.CircleGeometry(0.26, 12), CL(0x3a2214), 0, 0, 0.25, 0.05, 1, 1, 1, -PI / 2 + 0.2);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; K.add(new THREE.IcosahedronGeometry(0.12, 0), CL([0xffd56b, 0xfff3e4, 0x8fe3c8][i % 3]), 0, Math.cos(a) * 0.82, 0.05, Math.sin(a) * 0.82, 1, 0.7, 1, 0, 0, 0, 1.0); }
    K.add(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 5), CL(0xf1d2a8), 0, 0.5, 0.65, -0.2); K.add(new THREE.BoxGeometry(0.42, 0.26, 0.03), CL(0xff5fa2), 0, 0.72, 1.14, -0.2, 1, 1, 1, 0, 0, 0, 0.9); // a bright dig flag, readable from far away
  } else if (kind === 'fissure') { // a split in the ice, lying flat: jagged branches with a lit core and a frosty lip
    const seg = (x, z, a, w, d, n) => { for (let i = 0; i < n; i++) { const L = 0.42 + 0.3 * vnoise(x * 3 + i, d, z * 3), b = a + (vnoise(x * 5, i * 1.7, z * 5 + d) - 0.5) * 1.5, nx = x + Math.cos(b) * L, nz = z + Math.sin(b) * L, k = w * (1 - i / n * 0.75);
      K.add(box(L * 1.12, 0.03, k * 2.4), CL(0xe4f2f8), 0, (x + nx) / 2, 0, (z + nz) / 2, 1, 1, 1, 0, -b, 0); K.add(box(L * 1.1, 0.03, k), CL(0xffffff), 0, (x + nx) / 2, 0.02, (z + nz) / 2, 1, 1, 1, 0, -b, 0, 1.5);
      if (d < 2 && i % 2 === 1) seg(nx, nz, b + (i % 4 === 1 ? 0.9 : -0.9), k * 0.6, d + 1, 3); x = nx; z = nz; } };
    for (let i = 0; i < 4; i++) seg(0, 0, i / 4 * TAU + 0.4, 0.09, 0, 5);
  } else if (kind === 'crack') {
    const g = new THREE.IcosahedronGeometry(0.7, 0); K.add(g, CL(0xffffff), 0, 0, 0, 0, 1.5, 0.35, 0.8, 0, 0, 0, 1.2);
  } else if (kind === 'boat') {
    const hull = new THREE.CylinderGeometry(1.7, 1.0, 1.3, 24, 3); hull.scale(1, 1, 2.3);
    K.add(hull, (x, y) => y > 0.45 ? CL(0xe9e4d8) : y > -0.1 ? CL(0xb8432f) : CL(0x5d2a22), 0, 0, -0.3, 0);
    for (let i = 0; i < 9; i++) K.add(box(3.0, 0.05, 0.5), CL(i % 2 ? 0x9a7048 : 0x8a633e), 0, 0, 0.38, -2.4 + i * 0.6);
    K.add(box(1.5, 1.3, 1.6), CL(0xf1f0ea), 0, 0, 1.05, -2.0); for (const s of [-1, 1]) K.add(box(0.04, 0.45, 1.0), CL(0x1c3a55), 0, s * 0.77, 1.25, -2.0); K.add(box(1.7, 0.14, 1.85), CL(0x2f6b8a), 0, 0, 1.77, -2.0);
    K.add(cyl(0.05, 0.07, 3.4, 8), CL(0x55503f), 0, 0, 2.1, 1.0); K.add(cyl(0.03, 0.03, 2.2, 6), CL(0x55503f), 0, 0, 3.0, 1.0, 1, 1, 1, 0, 0, PI / 2);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; K.add(cyl(0.025, 0.025, 0.55, 5), CL(0xd8dde2), 0, Math.cos(a) * 1.62, 0.65, Math.sin(a) * 3.6); }
    K.add(tor(0.34, 0.11, 8, 18), CL(0xf06a2a), 0, 1.66, 0.55, 0.4, 1, 1, 1, 0, PI / 2);
  } else if (kind === 'tram') {
    K.add(box(2.6, 1.0, 7.4), CL(0x9d2f2a), 0, 0, -0.5, 0); K.add(box(2.62, 1.1, 7.2), CL(0xefe3c4), 0, 0, 0.55, 0); K.add(box(2.7, 0.14, 7.5), CL(0xd4a24a), 0, 0, 0.0, 0);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { K.add(box(0.05, 0.8, 0.9), CL(0x26425a), 0, s * 1.33, 0.6, -2.85 + i * 1.14); K.add(box(0.06, 0.82, 0.05), CL(0x6b4a2a), 0, s * 1.34, 0.6, -2.85 + i * 1.14); }
    for (const s of [-1, 1]) { K.add(box(2.1, 0.85, 0.05), CL(0x26425a), 0, 0, 0.62, s * 3.62); K.add(sph(0.14, 10, 8), CL(0xfff2c0), 0, 0, -0.35, s * 3.74, 1, 1, 0.6, 0, 0, 0, 1.3); }
    K.add(box(2.3, 0.3, 6.6), CL(0x5a5148), 0, 0, 1.26, 0); K.add(cyl(0.04, 0.04, 1.5, 6), CL(0x333a44), 0, 0, 2.1, -1, 1, 1, 1, 0.5);
    for (const s of [-1, 1]) for (const z of [-2.5, -1.4, 1.4, 2.5]) { K.add(cyl(0.45, 0.45, 0.22, 18), CL(0x23262d), 0, s * 1.05, -1.15, z, 1, 1, 1, 0, 0, PI / 2); K.add(cyl(0.16, 0.16, 0.26, 10), CL(0x9aa3ad), 0, s * 1.06, -1.15, z, 1, 1, 1, 0, 0, PI / 2); }
  } else if (kind === 'boulder' || kind === 'asteroid') {
    const g = new THREE.IcosahedronGeometry(2.6, 4), p = g.attributes.position, snow = kind === 'boulder';
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + 0.45 * (vnoise(x * 0.8, y * 0.8, z * 0.8) - 0.5) + 0.16 * (vnoise(x * 2.6, y * 2.6, z * 2.6) - 0.5); p.setXYZ(i, x * n, y * n, z * n); }
    g.computeVertexNormals(); K.add(g, (x, y, z) => snow ? mixc(CL(0xf4f8ff), CL(0x9fb4cc), Math.max(0, vnoise(x * 1.7, y * 1.7, z * 1.7) - 0.45) * 2) : mixc(CL(0x6e635a), CL(0x2f2a27), vnoise(x * 1.4, y * 1.4, z * 1.4)), 0);
  } else if (kind === 'barrel') {
    K.add(new THREE.LatheGeometry([[0, -0.7], [0.45, -0.7], [0.55, -0.35], [0.58, 0], [0.55, 0.35], [0.45, 0.7], [0, 0.7]].map(p => new THREE.Vector2(p[0], p[1])), 18), (x, y, z) => vnoise(x * 4, y * 4, z * 4) > 0.62 ? CL(0x8a4a2a) : CL(0x2f6f8a), 0, 0, 0, 0, 1, 1, 1, 0, 0, 0.5);
    for (const y of [-0.45, 0, 0.45]) K.add(tor(0.57, 0.035, 6, 24), CL(0x9aa3ad), 0, -Math.sin(0.5) * y, Math.cos(0.5) * y, 0, 1, 1, 1, PI / 2, 0, 0.5);
  } else if (kind === 'log') {
    K.add(cyl(0.42, 0.48, 3.4, 14), (x, y, z) => mixc(CL(0x4a3223), CL(0x6e4e34), vnoise(x * 9, y, z * 9)), 0, 0, 0, 0, 1, 1, 1, 0, 0, PI / 2);
    for (const s of [-1, 1]) { K.add(new THREE.CircleGeometry(s < 0 ? 0.47 : 0.41, 14), CL(0xc9a070), 0, s * 1.71, 0, 0, 1, 1, 1, 0, s * PI / 2); for (const r of [0.12, 0.26]) K.add(tor(r, 0.012, 4, 18), CL(0x8a6438), 0, s * 1.72, 0, 0, 1, 1, 1, 0, PI / 2); }
    K.add(cyl(0.09, 0.14, 0.6, 7), CL(0x4a3223), 0, 0.5, 0.55, 0, 1, 1, 1, 0, 0, -0.5);
  } else if (kind === 'junk') {
    K.add(box(0.9, 0.55, 0.55), CL(0xa8b0bc), 0, 0, 0, 0, 1, 1, 1, 0.3, 0.2); K.add(box(1.5, 0.04, 0.7), CL(0x223f7a), 0, 0.95, 0.1, 0, 1, 1, 1, 0.2, 0, 0.35);
    for (let i = 0; i < 4; i++) K.add(box(0.03, 0.05, 0.72), CL(0x8fa6d0), 0, 0.4 + i * 0.36, -0.1 + i * 0.13, 0, 1, 1, 1, 0.2, 0, 0.35);
    K.add(cyl(0.18, 0.28, 0.35, 12), CL(0xc9a24a), 0, -0.6, 0.1, 0, 1, 1, 1, 0, 0, PI / 2); K.add(cyl(0.015, 0.015, 1.1, 5), CL(0xd8dde2), 0, -0.2, 0.6, 0.1, 1, 1, 1, 0, 0, 0.4);
  } else if (kind === 'gold') {
    K.add(box(0.95, 0.18, 0.7), CL(0x5a4636), 0, 0, -0.3, 0);
    for (const [x, y] of [[-0.28, 0], [0.28, 0], [0, 0.22]]) { const g = new THREE.CylinderGeometry(0.2, 0.28, 0.2, 4); g.rotateY(PI / 4); K.add(g, CL(0xffc93c), 0, x, y - 0.1, 0, 0.9, 1, 1.7, 0, 0, 0, 0.45); }
  } else if (kind === 'bot') {
    const metal = CL(0x8f9bad), dark = CL(0x303643), amber = CL(0xf0a431);
    K.add(new THREE.CapsuleGeometry(0.42, 0.35, 6, 16), metal, 0, 0, 1.05, 0); K.add(box(0.5, 0.34, 0.06), amber, 0, 0, 1.1, 0.41); for (let i = 0; i < 4; i++) K.add(sph(0.03, 6, 4), dark, 0, (i % 2 ? 1 : -1) * 0.2, 1.1 + (i < 2 ? 0.12 : -0.12), 0.45);
    K.add(cyl(0.1, 0.1, 0.14, 10), dark, 0, 0, 1.6, 0); K.add(sph(0.3, 16, 12), metal, 0, 0, 1.88, 0, 1.15, 0.85, 1); K.add(box(0.46, 0.14, 0.08), dark, 0, 0, 1.9, 0.27);
    K.add(cyl(0.015, 0.015, 0.3, 5), dark, 0, 0, 2.25, 0); K.add(sph(0.05, 8, 6), amber, 0, 0, 2.42, 0, 1, 1, 1, 0, 0, 0, 1.2);
    for (const s of [-1, 1]) { K.add(sph(0.14, 10, 8), dark, 0, s * 0.5, 1.3, 0); K.add(cyl(0.07, 0.07, 0.5, 8), metal, 0, s * 0.62, 1.05, 0.14, 1, 1, 1, -0.6, 0, s * 0.25); K.add(tor(0.11, 0.035, 6, 14, PI * 1.5), dark, 0, s * 0.68, 0.82, 0.32);
      K.add(box(0.2, 0.34, 0.85), dark, 0, s * 0.33, 0.2, 0); for (const z of [-0.32, 0, 0.32]) K.add(cyl(0.17, 0.17, 0.23, 12), metal, 0, s * 0.33, 0.2, z, 1, 1, 1, 0, 0, PI / 2); }
  } else if (kind === 'magnifier') {
    K.add(tor(0.5, 0.08, 10, 32), CL(0xf2c14e), 0, 0, 0.2, 0, 1, 1, 1, 0, 0, 0, 0.6); K.add(new THREE.CircleGeometry(0.46, 28), CL(0xbfefff), 0, 0, 0.2, 0, 1, 1, 1, 0, 0, 0, 0.8); K.add(cyl(0.08, 0.1, 0.7, 10), CL(0x6b4a2a), 0, 0.52, -0.32, 0, 1, 1, 1, 0, 0, PI / 4);
  } else if (kind === 'node') {
    K.add(box(0.7, 0.95, 0.26), CL(0x565d63), 0); K.add(box(0.74, 0.04, 0.32), CL(0x3c4247), 0, 0, 0.49, 0.01); K.add(box(0.6, 0.82, 0.02), CL(0x666e75), 0, 0, 0, 0.14); K.add(box(0.5, 0.045, 0.02), CL(0xffffff), 0, 0, 0.3, 0.155, 1, 1, 1, 0, 0, 0, 1.5); K.add(box(0.05, 0.16, 0.05), CL(0x23272b), 0, 0.22, -0.02, 0.165);
    for (const y of [-0.12, -0.2, -0.28]) K.add(box(0.3, 0.025, 0.01), CL(0x33383d), 0, -0.05, y, 0.153); for (const s of [-1, 1]) { K.add(cyl(0.035, 0.035, 1.5, 10), CL(0x7b8288), 0, s * 0.2, -1.2, -0.02); for (const y of [-0.38, 0.38]) K.add(cyl(0.022, 0.022, 0.05, 8), CL(0x2b3034), 0, -0.29, y * 0.9, 0.15); }
  } else if (kind === 'flame') {
    K.add(new THREE.LatheGeometry([[0, -0.2], [0.42, 0.05], [0.5, 0.35], [0.34, 0.8], [0.16, 1.25], [0, 1.8]].map(p => new THREE.Vector2(p[0], p[1])), 12), (x, y) => y < 0.35 ? CL(0xfff0a0) : y < 1.0 ? CL(0xff8a20) : CL(0xc8301a), 0);
  } else if (kind === 'gearbridge' || kind === 'loopbridge') {
    const loop = kind === 'loopbridge';
    const wood = loop ? CL(0xf7f1e3) : CL(0xc9935a), dark = loop ? CL(0x2b2258) : CL(0x8a5a30), brass = loop ? CL(0xc8a2ff) : CL(0xd9a650);
    for (let i = 0; i < 27; i++) { const x = -15.6 + i * 1.2; K.add(box(1.05, 0.22, 3.0), loop ? (i % 2 ? wood : dark) : (i % 3 ? wood : mixc(wood, dark, 0.3)), 0, x, 0, 0); }
    for (const s of [1, -1]) { K.add(cyl(0.07, 0.07, 32.4, 8), brass, 0, 0, 1.0, s * 1.45, 1, 1, 1, 0, 0, PI / 2); for (let i = 0; i < 9; i++) K.add(cyl(0.05, 0.05, 1.0, 6), brass, 0, -16 + i * 4, 0.5, s * 1.45); }
    for (const s of [1, -1]) {
      K.add(cyl(1.4, 1.8, 10, 12), loop ? (x, y) => Math.floor((y + 20) / 1.5) % 2 ? CL(0xff9ec2) : CL(0x8fe3c8) : CL(0xb49a7a), 0, s * 18, -4.2, 0);
      K.add(cyl(2.4, 2.2, 0.5, 20), brass, 0, s * 18, 0.6, 0);
      K.add(tor(1.5, 0.22, 6, 24), brass, 0, s * 18, 2.6, 0, 1, 1, 1, 0, 0, 0, 0.2);
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; K.add(box(0.4, 0.4, 0.3), brass, 0, s * 18 + Math.cos(a) * 1.75, 2.6 + Math.sin(a) * 1.75, 0, 1, 1, 1, 0, 0, a); }
    }
    if (loop) K.add(tor(16, 0.35, 8, 64, PI), (x, y, z) => Math.floor((Math.atan2(y, x) * 8)) % 2 ? CL(0xc8a2ff) : CL(0xf2c14e), 0, 0, 0.6, 0, 1, 0.45, 1, 0, 0, 0, 0.25);
  }
  propCache[kind] = K.merge(); return propCache[kind];
}

// ============================================================== shared helpers
const proxyGeo = new THREE.SphereGeometry(1, 8, 6), proxyMat = new THREE.MeshBasicMaterial({ visible: false });
function proxy(r, data) { const m = new THREE.Mesh(proxyGeo, proxyMat); m.scale.setScalar(r); m.userData = Object.assign({ gazeable: true, dwell: true, dwellTime: 1.1 }, data); return m; }
function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, g: c.getContext('2d'), t }; }
function wrap(g, text, x, y, maxW, lh, maxLines = 3) {
  const words = text.split(' '); let line = '', n = 0;
  for (const w of words) { const test = line + w + ' '; if (g.measureText(test).width > maxW && line) { g.fillText(line, x, y); line = w + ' '; y += lh; if (++n >= maxLines - 1) { /* keep going on last line */ } } else line = test; }
  g.fillText(line, x, y);
}
// a ranger's fire lookout: four timber legs with cross braces, a railed deck and a small shingled roof (real wood, from the shared part kit)
function lookout(K, P, y0, top) {
  const Q = new K.Parts(97), h = top - y0, bays = Math.max(5, Math.round(h / 5.5)), leg = 0x7a6248, w = y => 1.45 + (top - y) / h * 2.6, C = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let i = 0; i < bays; i++) {
    const ya = y0 + h * i / bays, yb = y0 + h * (i + 1) / bays, a = w(ya), b = w(yb);
    C.forEach(([x, z], k) => { const [x2, z2] = C[(k + 1) % 4]; Q.bar('wood', [x * a, ya, z * a], [x * b, yb, z * b], 0.17, leg, 8); Q.bar('wood', [x * a, ya, z * a], [x2 * b, yb, z2 * b], 0.075, 0x8d7355, 5); Q.bar('wood', [x2 * a, ya, z2 * a], [x * b, yb, z * b], 0.075, 0x8d7355, 5); Q.bar('wood', [x * b, yb - 0.1, z * b], [x2 * b, yb - 0.1, z2 * b], 0.1, leg, 6); });
  }
  for (let i = 0; i < 13; i++) Q.box('wood', 4.6, 0.09, 0.34, i % 2 ? 0x9a7f5e : 0x8a7052, { p: [0, top, -2.16 + i * 0.36], dirt: 0.45 });
  for (const s of [-1, 1]) Q.box('wood', 0.16, 0.24, 4.6, leg, { p: [s * 1.5, top - 0.16, 0] });
  Q.rail('wood', [[-2.2, top, 2.2], [-2.2, top, -2.2], [2.2, top, -2.2], [2.2, top, 2.2]], 1.05, 0.045, 0x8d7355, 1.1); // open toward you
  for (const [x, z] of C) Q.bar('wood', [x * 1.9, top, z * 1.9 - 0.25], [x * 1.9, top + 2.7, z * 1.9 - 0.25], 0.08, leg, 6);
  Q.add('wood', new THREE.ConeGeometry(3.6, 1.25, 4, 1), 0x4d4136, { p: [0, top + 3.3, -0.25], r: [0, PI / 4, 0], dirt: 0.5 });
  return Q.build(P.materials(), 'lookout');
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _down = new THREE.Vector3(0, -1, 0), _e = new THREE.Euler(0, 0, 0, 'YXZ');

// ============================================================== Missions system
export class Missions {
  // ctx: { scene, camera, seat, rig, gaze, heart, say, progress, flight, way, raids, DEST, LEVELS, levels, hop, getState, getWorld, getRun }
  constructor(ctx) {
    this.ctx = ctx; this.scene = ctx.scene;
    const P = ctx.progress; if (!Array.isArray(P.medals)) P.medals = [];
    this.gazeTargets = []; this.powerTargets = [];
    this.run = null; this.offer = null; this.pending = null; this.hopS = null; this.suppressed = false; this.lastState = ''; this.dirty = true;
    this.ambient = {}; this.t = 0; this.ray = new THREE.Raycaster();
    this.quiet = false; this.greeter = null; this.live = null; this.fresh = new Set();
    this.makeTracker(); this.makeMarker(); this.makeBubble(); this.makeConfetti(); this.makeBoard();
    const q = new URLSearchParams(['localhost', '127.0.0.1'].includes(location.hostname) ? location.search : ''); // test hooks: local only
    this.debug = q.get('mission') ? { id: q.get('mission'), step: +(q.get('step') || 0) } : null;
    if (this.debug || q.has('qa')) window.__missions = this;
    bus.on('arrived', d => this.onArrived(d));
    bus.on('panelOpen', () => { this.panelT = 0; });
    this.ensureAmbient('aurelia');
  }

  // ---------------------------------------------------------------- availability (skip gracefully when a level lacks a spot)
  reachable(def) { return def.world === 'aurelia' || !!this.ctx.DEST['world:' + def.world]; }
  available(def) {
    if (!this.reachable(def)) return false;
    const b = this.ctx.levels[def.world];
    return !def.needs || !b || def.needs.every(n => b.spots && b.spots[n]); // unbuilt worlds are checked on arrival
  }
  ready(def) { return this.available(def) && (!def.after || this.done(def.after)); }

  // ---------------------------------------------------------------- anchors / placement
  anchorFor(def) {
    const D = this.ctx.DEST;
    if (def.world === 'aurelia') { const d = D[def.place] || D.plaza; return { pos: d.pos.clone(), look: d.look.clone() }; }
    const d = D['world:' + def.world]; if (!d || !d.pos) return null;
    return { pos: d.pos.clone(), look: d.look.clone() };
  }
  frame(anchor) { // local -> world mapper for a start view
    const F = new THREE.Vector3().subVectors(anchor.look, anchor.pos).setY(0).normalize(), R = new THREE.Vector3(-F.z, 0, F.x);
    return (x, y, z, out = new THREE.Vector3()) => out.copy(anchor.pos).addScaledVector(R, x).addScaledVector(F, z).setY(anchor.pos.y + y);
  }
  groundAt(world, x, z, fallback) {
    const b = this.ctx.levels[world]; if (!b || !b.root) return fallback;
    this.ray.set(_a.set(x, fallback + 30, z), _down); this.ray.far = 80;
    const hits = this.ray.intersectObject(b.root, true);
    for (const h of hits) { const o = h.object; if (o.isPoints || o.isSprite || o.isLine || o.isInstancedMesh || !o.visible) continue; return h.point.y; } // terrain, not trees or props
    return fallback;
  }
  ensureAmbient(world) {
    if (this.ambient[world]) return this.ambient[world];
    let anchor;
    if (world === 'aurelia') {
      const D = this.ctx.DEST, pr = D.prism;
      anchor = { pos: D.plaza.pos.clone(), look: D.plaza.look.clone() };
      if (pr) anchor.herd = pr.pos.clone().add(_a.subVectors(pr.look, pr.pos).setY(0).normalize().multiplyScalar(30)).add(_b.set(0, 6, 0));
    } else { const d = this.ctx.DEST['world:' + world]; if (!d || !d.pos) return null; anchor = { pos: d.pos.clone(), look: d.look.clone() }; }
    if (world === 'mudlark') { const L = this.frame(anchor); anchor.herd = L(-38, 0, 92); anchor.herd.y = this.groundAt('mudlark', anchor.herd.x, anchor.herd.z, anchor.pos.y - 1.3); }
    const amb = buildAmbient(world, anchor, (x, z, fb) => this.groundAt(world, x, z, fb));
    this.scene.add(amb.group); this.ambient[world] = amb; this.dirty = true;
    return amb;
  }

  // ---------------------------------------------------------------- arrivals: offers + pending starts
  onArrived(d) {
    if (d.keepWorld) return;
    const w = d.world && d.world !== 'aurelia' ? d.world : 'aurelia';
    this.ctx.flight.groundY = null; // the ground of the world you left must not push you for a frame
    this.dropGreeter(); if (this.offer && this.offer.def.world !== w) this.clearOffer(); warmPeople(w);
    if (w !== 'aurelia') this.ensureAmbient(w);
    if (this.run && this.run.def.world !== w) this.end(false, true);
    if (this.pending) {
      const def = this.pending;
      if ((def.world === 'aurelia' && w === 'aurelia') || def.world === w) { this.pending = null; setTimeout(() => this.begin(def), 350); }
      return;
    }
    if (this.run) return;
    const place = w === 'aurelia' ? d.id : 'arrival';
    if (place === 'mission' || place === 'boss') return;
    const next = MISSIONS.find(m => m.world === w && (w !== 'aurelia' || m.place === place) && !this.done(m.id) && this.ready(m));
    if (next) setTimeout(() => { if (!this.run && !this.pending && this.ctx.getWorld() === w) this.makeOffer(next); }, 1200);
  }
  done(id) { return this.ctx.progress.medals.includes(id); }

  // ---------------------------------------------------------------- offers (mission-giver citizen in front of you)
  makeOffer(def) {
    this.clearOffer(); this.dropGreeter();
    const { rig, camera } = this.ctx, real = isRealistic(def.world);
    const g = new THREE.Group(); this.scene.add(g); let pos, stage = null;
    if (real) { const at = this.stand(def.world, g); pos = at.pos; stage = at.stage; }
    else {
      camera.getWorldDirection(_f); _f.y = 0; _f.normalize(); _r.set(-_f.z, 0, _f.x);
      pos = rig.position.clone().addScaledVector(_f, 6.5).addScaledVector(_r, 2.2); pos.y -= 1.25;
      const groundY = OLD_GROUND(def.world) ? this.groundAt(def.world, pos.x, pos.z, pos.y) : pos.y;
      if (Math.abs(groundY - pos.y) < 2.5 && (OLD_GROUND(def.world) || def.place === 'plaza')) pos.y = groundY;
      else { const pad = new THREE.Mesh(prop('perch'), propMaterial()); pad.position.copy(pos); pad.rotation.y = 0.6; g.add(pad); this.perchMat = pad.material; }
    }
    const c = makeCharacter(def.giver, WORLD_PAL[def.world], def.world); c.root.position.copy(pos); c.root.rotation.y = Math.atan2(rig.position.x - pos.x, rig.position.z - pos.z); c.setState('wave'); c.lookAt(rig.position); g.add(c.root);
    c.proxy.userData = { gazeable: true, dwell: true, dwellTime: 1.2, mission: 'giver' };
    const sign = makeSign(def.hook, this.accent()); g.add(sign);
    this.offer = { def, g, c, sign, pos, stage }; this.placeOffer();
    this.setTracker('NEW MISSION', def.title, `Look at ${c.name} and pinch to help`, '', true);
    this.goal = null; this.dirty = true;
  }
  // the label and the spot you look at keep the same size in your view, near or far
  placeOffer(dt = 0) {
    const o = this.offer, k = Math.max(1, Math.min(6, _a.copy(this.ctx.rig.position).sub(o.pos).length() / 7.5)); if (o.stage && o.stage.ride) o.stage.ride(o, dt, this.t);
    o.sign.scale.set(1.68 * k, 0.42 * k, 1); o.sign.position.copy(o.c.root.position); o.sign.position.y += o.c.height + 0.2 + 0.32 * k; o.c.proxy.scale.set(k, o.c.height / 1.8 * Math.max(1, k * 0.8), k);
  }
  // where a mission giver stands in a photographic world: real ground, a moored work platform, a ranger's lookout, or free in space
  stand(world, g) {
    const b = this.ctx.levels[world], L = this.frame(b.arrival), stage = { ride: null }, ground = (p, fb) => { let y = null; try { y = b.groundAt(p.x, p.z, p.y); } catch (e) { /* open space */ } return Number.isFinite(y) ? y : fb; };
    let pos;
    if (world === 'orbit') { pos = L(2.6, -1.0, 7); const y0 = pos.y; stage.ride = (o, dt, t) => { o.c.root.position.y = y0 + Math.sin(t * 0.4) * 0.12; }; }
    else if (world === 'metro') { pos = L(-11.4, -12, 13.5); try { if (b.collide) b.collide(pos, 0.6); } catch (e) { /* open pavement */ } pos.y = Math.max(ground(pos, pos.y), b.root.position.y + 0.15); }
    else if (world === 'ocean') {
      pos = L(4.5, 0, 17); const deck = new THREE.Group(); deck.position.copy(pos); deck.rotation.y = Math.atan2(b.arrival.pos.x - pos.x, b.arrival.pos.z - pos.z) + PI - 0.35; g.add(deck);
      import('./levels/ocean/props.js').then(m => { if (g.parent) deck.add(m.pontoon()); }).catch(e => console.info('work platform not available', e && e.message));
      const off = new THREE.Vector3(-0.6, 0, -2.2).applyAxisAngle(_up, deck.rotation.y); let y = ground(pos, 0);
      stage.ride = (o, dt, t) => { y += (ground(deck.position, y) - y) * Math.min(1, dt * 1.6); deck.position.y = y; deck.rotation.z = Math.sin(t * 0.6) * 0.022; deck.rotation.x = Math.sin(t * 0.47) * 0.018; o.c.root.position.set(deck.position.x + off.x, y + 0.77 - off.x * deck.rotation.z * 0.4, deck.position.z + off.z); };
    } else { // summit: a timber fire lookout, the way real rangers watch a forest
      pos = L(4.6, 0, 19); const y0 = ground(pos, pos.y - 50), top = b.arrival.pos.y - 5.2, tw = new THREE.Group(); tw.position.set(pos.x, 0, pos.z); tw.rotation.y = Math.atan2(b.arrival.pos.x - pos.x, b.arrival.pos.z - pos.z); g.add(tw);
      Promise.all([import('./levels/ocean/kit.js'), import('./levels/ocean/props.js')]).then(([K, P]) => { if (g.parent) tw.add(lookout(K, P, y0 - 1, top)); }).catch(e => console.info('lookout not available', e && e.message));
      pos.y = top + 0.06; pos.addScaledVector(_a.subVectors(b.arrival.pos, pos).setY(0).normalize(), 1.3);
    }
    stage.world = world; return { pos, stage };
  }
  clearOffer(keep = false) {
    if (!this.offer) return; const o = this.offer; this.offer = null; o.g.remove(o.sign); o.sign.userData.dispose(); this.dirty = true; if (!this.run) this.tracker.visible = false;
    if (keep && o.stage) { this.greeter = o; o.c.setState('idle'); return; } // they stay where they are and watch you work
    this.freeOffer(o);
  }
  freeOffer(o) { o.c.dispose(); this.scene.remove(o.g); o.g.traverse(m => { if (m.isMesh && m.userData.matLocked) m.geometry.dispose(); }); if (this.perchMat) { this.perchMat.dispose(); this.perchMat = null; } }
  dropGreeter() { if (!this.greeter) return; const o = this.greeter; this.greeter = null; this.freeOffer(o); }
  accent() { return this.ctx.way.accent || '#7cf4ff'; }

  // ---------------------------------------------------------------- start / begin / end
  start(id) {
    let def = MAP[id]; if (!def) return;
    if (!this.reachable(def)) { bus.emit('toast', 'That world is not ready yet'); return; }
    if (def.after && !this.done(def.after)) { bus.emit('toast', `First: ${MAP[def.after].title}`); def = MAP[def.after]; }
    if (this.run) this.end(false, false);
    this.clearOffer(true); this.board.visible = false;
    const w = def.world, LV = this.ctx.levels, goal = def.lv && def.goal;
    if (goal && ((this.ctx.progress.goals || {})[w] || []).includes(goal)) { // played before: the level is set up fresh so the job is really there again
      const old = this.ctx.getWorld() === w ? LV[w] : null, dest = this.ctx.DEST['world:' + w];
      if (dest && !this.ctx.way.busy && (!old || old.dispose)) {
        this.pending = def; setReplay(w, goal); if (old) delete LV[w]; this.ctx.hop(dest);
        if (!this.ctx.way.busy) { this.pending = null; setReplay(null); if (old) LV[w] = old; }
        return;
      }
    }
    if (this.ctx.getWorld() !== def.world || !this.anchorFor(def)) {
      this.pending = def;
      if (def.world === 'aurelia') { const a = this.anchorFor(def); this.ctx.way.go({ id: 'mission', name: def.title, pos: a.pos, look: a.look, world: 'aurelia' }); }
      else this.ctx.hop(this.ctx.DEST['world:' + def.world]);
      if (!this.ctx.way.busy) { this.pending = null; return; } // locked world or pass gate: hop already said why
      bus.emit('toast', `Heading to ${WORLD_NAME[def.world]}…`);
      return;
    }
    this.begin(def);
  }
  begin(def) {
    const anchor = this.anchorFor(def); if (!anchor) return;
    if (this.run) this.end(false, false);
    this.clearOffer(true);
    if (!this.available(def)) { bus.emit('toast', `${def.title} is not ready in this world yet`); return; }
    let run;
    try { run = new Run(this, def, anchor); } catch (e) { console.warn('mission failed to start', def.id, e); bus.emit('toast', 'That mission could not start'); this.tracker.visible = false; return; }
    this.run = run;
    const far = this.ctx.rig.position.distanceTo(anchor.pos) > 30;
    if (far) this.hopTo(anchor.pos, anchor.look);
    this.ctx.say(def.story, 'Odessa', 10);
    SFX.select();
    if (this.debug && this.debug.id === def.id && this.debug.step) { const s = this.debug.step; this.debug = null; setTimeout(() => run.h.skipTo && run.h.skipTo(s), 600); }
    this.dirty = true;
  }
  end(success, quiet) {
    const r = this.run; if (!r) return;
    this.run = null; r.dispose(); this.marker.visible = false; this.goal = null; this.live = null;
    this.bubble.visible = false;
    if (!success) { this.tracker.visible = false; if (!quiet) bus.emit('toast', 'Mission stopped. Replay it anytime from Missions.'); else bus.emit('toast', 'Mission paused. Find it again in Missions.'); }
    if (this.suppressed) { this.suppressed = false; const wr = this.ctx.getRun(); if (wr && !wr.done && this.ctx.getWorld() === r.def.world) setTimeout(() => { const w2 = this.ctx.getRun(); if (w2 && !w2.done && !this.run) { w2.startZone(); } }, 2500); }
    this.dirty = true;
  }
  complete() {
    const r = this.run; if (!r || r.won) return; r.won = true;
    const def = r.src, P = this.ctx.progress, first = !this.done(def.id);
    for (const c of r.citizens) c.setState('cheer');
    r.celebrate();
    this.confetti.burst(r.celebrateAt, settings.reduceEffects ? 22 : 90, 1);
    SFX.container();
    this.ctx.heart.addSparks(first ? 40 : 15);
    if (first) { P.medals.push(def.id); this.ctx.heart.addShard(); }
    const lv = this.ctx.levels[def.world], goal = lv && lv.goals && lv.goals.find(g => g.id === (def.goal || def.id));
    if (goal) goal.done = true;
    bus.emit('saveProgress'); bus.emit('missionComplete', def.id);
    if (def.emit) bus.emit(def.emit[0], def.emit[1]);
    this.ctx.say(def.thanks, def.thanksBy || (ROSTER[def.giver] && ROSTER[def.giver].name) || 'Citizen', 5);
    setTimeout(() => this.ctx.say(`${first ? 'Medal earned: ' + def.medal + '. ' : ''}${def.takeaway}`, 'Odessa', 9), 5200);
    if (this.greeter && this.greeter.def.giver === def.giver) this.greeter.c.setState('cheer');
    this.setTracker(first ? 'MEDAL EARNED' : 'MISSION COMPLETE', def.medal, first ? '+40 sparks and a Heart Shard' : '+15 sparks (replay)', '', true, true);
    this.marker.visible = false; this.goal = null; this.live = null;
    setTimeout(() => {
      if (this.run !== r) return;
      this.end(true, true); this.tracker.visible = false;
      const next = MISSIONS.find(m => m.world === def.world && !this.done(m.id) && this.ready(m)) || MISSIONS.find(m => !this.done(m.id) && this.ready(m));
      if (next) setTimeout(() => { if (!this.run && !this.pending && this.ctx.getState() === 'play') this.ctx.say(`Next mission: ${next.title} in ${WORLD_NAME[next.world]}. Tap your wrist and pick Missions when you're ready.`, 'Odessa', 7); }, 6000);
    }, 12000);
  }

  // ---------------------------------------------------------------- input from main activate()
  activate(h) {
    if (!h || !h.userData || !h.userData.mission && !h.userData.pet) return false;
    const u = h.userData;
    if (u.pet) { const amb = this.ambient[this.ctx.getWorld()]; if (amb) { amb.pet(); SFX.spark(); bus.emit('toast', 'They love that!'); } return true; }
    if (u.mission === 'giver') { if (this.offer) this.start(this.offer.def.id); return true; }
    if (u.mission === 'go') { this.goToGoal(); return true; }
    if (u.mission === 'tile') {
      SFX.select(); this.dirty = true;
      if (u.tile === 'prev' || u.tile === 'next') { const list = this.boardWorlds(), i = list.indexOf(this.boardWorld); this.boardWorld = list[(i + (u.tile === 'next' ? 1 : list.length - 1)) % list.length]; this.hover = null; this.drawBoard(); return true; }
      this.board.visible = false; if (u.tile === 'close') return true; if (u.tile === 'stop') { this.end(false, false); return true; } this.start(u.tile); return true;
    }
    if (this.run) return this.run.h.onHit(h) !== false;
    return true;
  }
  goToGoal() {
    if (!this.goal || this.hopS) return;
    const { rig } = this.ctx; const g = this.goal, h = this.run && this.run.h; let p = h && h.hopSpot ? h.hopSpot(g) : null;
    if (!p) {
      _a.subVectors(rig.position, g).setY(0); const d = _a.length();
      if (d < 1) _a.set(0, 0, 1); else _a.multiplyScalar(1 / d);
      p = g.clone().addScaledVector(_a, Math.min(this.goalBack ?? 12, Math.max(4, d))); p.y = g.y + (this.goalLift ?? 2.5);
      const b = this.ctx.levels[this.ctx.getWorld()]; if (b && b.groundAt) { try { const y = b.groundAt(p.x, p.z, p.y); if (Number.isFinite(y) && p.y < y + 1.6) p.y = y + 1.6; } catch (e) { /* open air */ } }
    }
    this.hopTo(p, g.clone(), () => { if (this.run && this.run.h.onGoalHop) this.run.h.onGoalHop(); });
  }
  hopTo(pos, look, cb) { this.hopS = { t: 0, pos, look, moved: false, cb }; SFX.select(); }

  // ---------------------------------------------------------------- Wayfinder "Missions" board
  makeBoard() {
    const T = canvasTex(1536, 1024); this.boardTex = T;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), new THREE.MeshBasicMaterial({ map: T.t, depthTest: false, fog: false, toneMapped: false, transparent: true }));
    m.renderOrder = 996; this.board = new THREE.Group(); this.board.add(m); this.board.visible = false; this.scene.add(this.board);
    this.tiles = [];
    for (let i = 0; i < 12; i++) { const col = i % 4, row = Math.floor(i / 4); const p = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.16), proxyMat); p.position.set(-0.45 + col * 0.3, 0.25 - row * 0.185, 0.001); p.userData = { gazeable: true, dwell: true, dwellTime: 1.4, mission: 'tile', tile: null }; this.board.add(p); this.tiles.push(p); }
    this.boardWorld = 'aurelia';
    this.hover = null;
  }
  drawBoard() {
    const { g, t } = this.boardTex, W = 1536, H = 1024, P = this.ctx.progress, acc = this.accent(), F = 'Inter, system-ui, sans-serif';
    g.clearRect(0, 0, W, H); g.textBaseline = 'alphabetic'; paintGlass(g, W, H, acc, { r: 60, pad: 10, glow: 12, alpha: 0.9, top: '#1b2c52', mid: '#101c38', bottom: '#0a1226', tint: 0.12, line: 4 });
    const bw = this.boardWorld, mine = MISSIONS.filter(m => m.world === bw && this.available(m)).slice(0, 8);
    g.fillStyle = '#ffffff'; g.font = '800 50px ' + F; g.textAlign = 'left'; g.fillText(WORLD_NAME[bw], 56, 82);
    g.font = '600 30px ' + F; g.fillStyle = '#b9cdf0'; g.textAlign = 'right'; g.fillText(`${P.medals.length} of ${MISSIONS.length} medals · look and pinch`, W - 56, 80);
    const ids = mine.map(x => x.id); while (ids.length < 8) ids.push(null); ids.push('prev', 'next', 'stop', 'close');
    const tw = 1280 * 0.28, th = 1280 * 0.16, LABEL = { prev: '\u25c0 World', next: 'World \u25b6', stop: this.run ? 'Stop mission' : '-', close: 'Close' };
    ids.forEach((id, i) => {
      this.tiles[i].userData.tile = id; if (!id) return;
      const col = i % 4, row = Math.floor(i / 4), cx = (0.6 - 0.45 + col * 0.3) * 1280, cy = (0.4 - 0.25 + row * 0.185) * 1280, x = cx - tw / 2, y = cy - th / 2;
      const m = MAP[id], hov = this.hover === id, active = this.run && this.run.src.id === id;
      const colr = m ? WORLD_COL[m.world] : id === 'stop' ? '#ff7f8f' : '#9aa7b8';
      g.save(); g.translate(x, y); paintGlass(g, tw, th, hov ? '#ffffff' : colr, { r: 30, pad: 6, glow: hov ? 18 : 5, line: hov ? 7 : 3, tint: m ? 0.42 : 0.2 }); g.restore();
      g.fillStyle = '#ffffff'; g.textAlign = 'center';
      if (m) {
        fitText(g, m.title, cx, cy - 14, tw - 44, 32, 800);
        g.fillStyle = '#c4d6f5'; fitText(g, m.hook, cx, cy + 24, tw - 44, 24, 600);
        const won = P.medals.includes(id); g.fillStyle = active ? '#ffd97a' : won ? '#8cffb0' : '#7cf4ff';
        fitText(g, active ? 'In progress' : won ? '\u2713 ' + m.medal : m.after && !this.done(m.after) ? 'Later' : 'New', cx, cy + 62, tw - 44, 25, 700);
      } else { g.font = '800 34px ' + F; g.fillText(LABEL[id], cx, cy + 12); }
    });
    t.needsUpdate = true;
  }
  boardWorlds() { return Object.keys(WORLD_NAME).filter(w => MISSIONS.some(m => m.world === w && this.reachable(m))); }
  openBoard() {
    const { camera } = this.ctx; const here = this.ctx.getWorld(); this.boardWorld = this.boardWorlds().includes(here) ? here : 'aurelia'; camera.getWorldPosition(_a); camera.getWorldDirection(_f); _f.y = Math.max(-0.2, Math.min(0.2, _f.y)); _f.normalize();
    this.board.position.copy(_a).addScaledVector(_f, 1.3); this.board.lookAt(_a); this.hover = null; this.drawBoard(); this.board.visible = true; this.dirty = true; bus.emit('panelOpen');
  }

  // ---------------------------------------------------------------- tracker card (objective + distance), lazily follows your view
  makeTracker() {
    const T = canvasTex(1024, 256); this.trTex = T; T.t.anisotropy = 4;
    this.tracker = new THREE.Group(); this.tracker.visible = false; this.ctx.seat.add(this.tracker); this.trIn = new THREE.Group(); this.tracker.add(this.trIn);
    const mat = map => new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.115), mat(T.t)); card.renderOrder = 985; this.trIn.add(card);
    this.goTex = canvasTex(256, 256);
    this.goBtn = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.115), mat(this.goTex.t)); this.goBtn.renderOrder = 985; this.goBtn.position.set(-0.288, 0, 0); // outer side, away from the center of view
    this.goBtn.userData = { gazeable: true, dwell: true, dwellTime: 2.0, mission: 'go' }; this.trIn.add(this.goBtn);
    this.trYaw = 0; this.trLast = null; this.trT = 0; this.trArgs = null;
  }
  setTracker(kicker, title, line, extra, show = true, gold = false) {
    const p = this.trArgs, same = p && p[0] === kicker && p[1] === title && p[2] === line && p[3] === extra && p[4] === gold;
    if (!same) { this.trArgs = [kicker, title, line, extra, gold]; this.trLast = null; } this.redrawTracker(); if (show) { if (!this.tracker.visible) { this.trSnap = true; this.dirty = true; } this.tracker.visible = true; }
  }
  redrawTracker() { // only when the words or the hero colour changed
    const acc = this.accent(); if (!this.trArgs || this.trLast === acc) return; this.trLast = acc;
    const [kicker, title, line, extra, gold] = this.trArgs, { g, t } = this.trTex, c = gold ? '#ffd45a' : acc; g.clearRect(0, 0, 1024, 256); g.textBaseline = 'alphabetic';
    paintGlass(g, 1024, 256, c, { r: 44, pad: 8, glow: 8, line: 4, alpha: 0.86, top: '#1b2c52', mid: '#101c38', bottom: '#0a1226', tint: 0.18 });
    g.fillStyle = c; g.beginPath(); g.roundRect(34, 40, 9, 176, 5); g.fill();
    let room = 940; if (extra) { g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.font = '800 38px Inter, system-ui, sans-serif'; g.fillText(extra, 984, 72); room -= g.measureText(extra).width + 20; }
    g.textAlign = 'left'; g.fillStyle = c; fitText(g, kicker, 66, 68, room - 40, 30, 800);
    g.fillStyle = '#ffffff'; fitText(g, title, 66, 124, 910, 52, 800);
    g.font = '600 37px Inter, system-ui, sans-serif'; g.fillStyle = '#d3e0f7'; wrapText(g, line, 66, 172, 910, 42, 2);
    t.needsUpdate = true;
    const G = this.goTex.g; G.clearRect(0, 0, 256, 256); paintGlass(G, 256, 256, acc, { r: 48, pad: 8, glow: 10, line: 5, tint: 0.5 }); G.fillStyle = '#ffffff'; G.beginPath(); G.moveTo(98, 54); G.lineTo(178, 102); G.lineTo(98, 150); G.closePath(); G.fill(); G.font = '800 50px Inter, system-ui, sans-serif'; G.textAlign = 'center'; G.textBaseline = 'alphabetic'; G.fillText('GO', 128, 214); this.goTex.t.needsUpdate = true;
  }
  // called every frame by progress.js, also while a menu has the game paused: the card never sits on top of a panel
  always(X) {
    const S = X.sys, m = X.menus, q = !!(X.way.open || (m && m.group.visible) || (X.choice && X.choice.group.visible) || (S.views && ((S.views.isOpen && S.views.isOpen()) || (S.views.arena && S.views.arena.open))) || (S.gestures && S.gestures.school && S.gestures.school.active) || (S.worldselect && S.worldselect.isOpen && S.worldselect.isOpen()) || this.board.visible);
    if (q !== this.quiet) { this.quiet = q; this.trIn.visible = !q; this.dirty = true; if (!q) this.trSnap = true; }
    if (q) this.mkLabel.visible = false;
  }
  updateTracker(dt) {
    if (!this.tracker.visible || this.quiet) return;
    const cam = this.ctx.camera; _e.setFromQuaternion(cam.quaternion);
    let d = _e.y - this.trYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const reading = d > 0 && d < 1.05 && _e.x < -0.08; // eyes on the card: it waits for you
    if (this.trSnap) this.trYaw = _e.y; else if (Math.abs(d) > 0.45 && !reading) this.trYaw += d * Math.min(1, dt * 3);
    const yaw = this.trYaw + 0.5; _f.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    _a.copy(cam.position).addScaledVector(_f, 1.35); _a.y -= 0.28;
    if (this.trSnap) { this.tracker.position.copy(_a); this.trSnap = false; } else this.tracker.position.lerp(_a, Math.min(1, dt * 8));
    this.tracker.rotation.set(-0.2, yaw, 0, 'YXZ');
    const go = !!this.goal; if (this.goBtn.visible !== go) { this.goBtn.visible = go; this.dirty = true; }
  }

  // ---------------------------------------------------------------- objective marker: soft light pillar + distance label
  makeMarker() {
    const grad = canvasTex(4, 128); const gg = grad.g, gr = gg.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.45)'); gr.addColorStop(0.93, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0.15)'); gg.fillStyle = gr; gg.fillRect(0, 0, 4, 128); grad.t.needsUpdate = true;
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 140, 20, 1, true).translate(0, 70, 0), new THREE.MeshBasicMaterial({ color: 0xffc84a, alphaMap: grad.t, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    pil.userData = { gazeable: true, dwell: true, dwellTime: 1.6, mission: 'go' };
    const L = canvasTex(512, 128); this.mkTex = L;
    const lab = new THREE.Sprite(new THREE.SpriteMaterial({ map: L.t, depthTest: false, fog: false, toneMapped: false, transparent: true })); lab.renderOrder = 6;
    this.marker = new THREE.Group(); this.marker.add(pil); this.marker.visible = false; this.scene.add(this.marker); this.scene.add(lab); lab.visible = false;
    this.pillar = pil; this.mkLabel = lab; this.mkText = ''; this.mkDist = -1;
  }
  setGoal(pos, label, back = 12, lift = 2.5) { this.goal = pos; this.live = null; this.goalLabel = label; this.goalBack = back; this.goalLift = lift; this.marker.position.copy(pos); this.marker.visible = true; this.mkDist = -1; }
  updateMarker(head) {
    const vis = !!this.goal && this.marker.visible; this.mkLabel.visible = vis && !this.quiet; if (!vis) return; if (this.live) this.marker.position.copy(this.goal);
    const d = Math.round(this.goal.distanceTo(head));
    const far = d > 38; if (far !== this.pillarOn) { this.pillarOn = far; this.dirty = true; } // close up, let the real objects take the gaze
    if (d !== this.mkDist && (this.t - (this.mkT || 0) > 0.4 || this.mkDist < 0)) {
      this.mkDist = d; this.mkT = this.t; const { g, t } = this.mkTex;
      g.clearRect(0, 0, 512, 128); g.textBaseline = 'alphabetic'; paintGlass(g, 512, 128, '#ffc84a', { r: 40, pad: 8, glow: 8, line: 4, alpha: 0.88 });
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; fitText(g, this.goalLabel, 256, 62, 440, 42, 800); g.fillStyle = '#ffd97a'; g.font = '700 32px Inter, system-ui, sans-serif'; g.fillText(d + ' m', 256, 102); t.needsUpdate = true;
    }
    this.pillar.material.opacity = THREE.MathUtils.clamp(d / 120, 0.08, 0.32);
    const s = THREE.MathUtils.clamp(d * 0.085, 1.0, 16);
    this.mkLabel.scale.set(s * 2, s * 0.5, 1); this.mkLabel.position.copy(this.goal); this.mkLabel.position.y += 3 + s * 0.6;
  }

  // ---------------------------------------------------------------- rescue bubble that trails beside you
  makeBubble() {
    const m = new THREE.Mesh(prop('bubble'), new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.1, emissive: 0x7cf4ff, emissiveIntensity: 0.18, depthWrite: false }));
    m.renderOrder = 4; m.scale.setScalar(1.7); m.visible = false; this.scene.add(m); this.bubble = m; this.bubbleSnap = true;
  }
  updateBubble(dt, head, dir) {
    if (!this.bubble.visible) return;
    _f.set(dir.x, 0, dir.z); if (_f.lengthSq() < 1e-4) _f.set(0, 0, -1); _f.normalize(); _r.set(-_f.z, 0, _f.x);
    _a.copy(head).addScaledVector(_f, 3.4).addScaledVector(_r, 2.4); _a.y -= 1.3;
    if (this.bubbleHold) _a.copy(this.bubbleHold);
    if (this.bubbleSnap) { this.bubble.position.copy(_a); this.bubbleSnap = false; } else this.bubble.position.lerp(_a, Math.min(1, dt * (this.bubbleHold ? 1.4 : 2.2)));
    this.bubble.rotation.y += dt * 0.3;
  }

  // ---------------------------------------------------------------- gentle confetti / sparkles (pooled)
  makeConfetti() {
    const N = 120, g = new THREE.PlaneGeometry(0.22, 0.13), m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
    const im = new THREE.InstancedMesh(g, m, N); im.frustumCulled = false; im.count = 0; this.scene.add(im);
    const cols = [0xff4f8b, 0xffd56b, 0x7cf4ff, 0x8cff6a, 0xc6a3ff, 0xffffff];
    for (let i = 0; i < N; i++) im.setColorAt(i, _c.setHex(cols[i % cols.length]));
    const P = { im, N, p: new Float32Array(N * 3), v: new Float32Array(N * 3), life: new Float32Array(N), spin: new Float32Array(N), next: 0, active: 0, dummy: new THREE.Object3D() };
    P.burst = (at, n, k = 1) => {
      const calm = settings.reduceEffects;
      for (let j = 0; j < n; j++) { const i = P.next; P.next = (P.next + 1) % N; const a = Math.random() * TAU, s = (calm ? 1.5 : 3.5) * k * (0.4 + Math.random());
        P.p[i * 3] = at.x; P.p[i * 3 + 1] = at.y; P.p[i * 3 + 2] = at.z; P.v[i * 3] = Math.cos(a) * s; P.v[i * 3 + 1] = (calm ? 1.5 : 4) * k * (0.5 + Math.random()); P.v[i * 3 + 2] = Math.sin(a) * s; P.life[i] = calm ? 3 : 5; P.spin[i] = calm ? 0 : (Math.random() - 0.5) * 8; }
      P.active = 6;
    };
    P.update = (dt) => {
      if (P.active <= 0) { im.count = 0; return; } P.active -= dt; im.count = N; const d = P.dummy;
      for (let i = 0; i < N; i++) {
        if (P.life[i] <= 0) { d.position.set(0, -9999, 0); d.scale.setScalar(0.0001); d.updateMatrix(); im.setMatrixAt(i, d.matrix); continue; }
        P.life[i] -= dt; P.v[i * 3 + 1] -= dt * 2.2; const drag = 1 - Math.min(1, dt * 1.2); P.v[i * 3] *= drag; P.v[i * 3 + 2] *= drag; if (P.v[i * 3 + 1] < -1.4) P.v[i * 3 + 1] = -1.4;
        P.p[i * 3] += P.v[i * 3] * dt; P.p[i * 3 + 1] += P.v[i * 3 + 1] * dt; P.p[i * 3 + 2] += P.v[i * 3 + 2] * dt;
        d.position.set(P.p[i * 3], P.p[i * 3 + 1], P.p[i * 3 + 2]); d.rotation.set(P.life[i] * P.spin[i], P.life[i] * P.spin[i] * 0.7, 0); d.scale.setScalar(Math.min(1, P.life[i])); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
    };
    this.confetti = P;
  }

  // a level goal finished without the mission being open still earns its medal (and fires its event)
  creditGoals(w) {
    const lv = this.ctx.levels[w]; if (!lv || !lv.goals) return;
    for (const g of lv.goals) {
      if (!g.done) continue;
      const def = MISSIONS.find(m => m.world === w && m.goal === g.id);
      if (!def || this.done(def.id) || (this.run && this.run.src.id === def.id)) continue;
      this.ctx.progress.medals.push(def.id); bus.emit('saveProgress'); bus.emit('missionComplete', def.id); if (def.emit) bus.emit(def.emit[0], def.emit[1]);
      bus.emit('toast', `Medal earned: ${def.medal}`);
    }
  }

  // ---------------------------------------------------------------- per-frame
  update(dt, t, head, dir) {
    this.t = t;
    if (t > (this.creditT || 0)) { this.creditT = t + 1; this.creditGoals(this.ctx.getWorld()); }
    const st = this.ctx.getState(), w = this.ctx.getWorld();
    // first time a hero is picked: offer the very first mission right away
    if (st === 'play' && this.lastState === 'select') {
      if (this.debug) { const id = this.debug.id; if (!this.debug.step) this.debug = null; setTimeout(() => this.start(id), 400); }
      else if (!this.run && !this.offer && !this.pending && !this.done('a1') && w === 'aurelia') setTimeout(() => { if (!this.run && !this.offer && this.ctx.getState() === 'play') this.makeOffer(MAP.a1); }, 900);
    }
    this.lastState = st;
    for (const k in this.ambient) { const a = this.ambient[k], on = k === w; a.group.visible = on; if (on) a.update(dt, t, head, dir); }
    // my own fade hop (no world events): used inside a world
    const h = this.hopS;
    if (h) {
      h.t += dt; const veil = this.ctx.way.veil, m = veil.material;
      if (h.t < 0.3) { veil.visible = true; m.opacity = h.t / 0.3; }
      else if (!h.moved) { m.opacity = 1; h.moved = true; const rig = this.ctx.rig; rig.position.copy(h.pos); rig.lookAt(h.look.x, rig.position.y, h.look.z); rig.rotateY(PI - (rig.userData.yawBias || 0)); this.ctx.flight.speed = 0; this.bubbleSnap = true; if (this.run && this.run.h.onHop) this.run.h.onHop(); if (h.cb) h.cb(); }
      else if (h.t < 0.7) m.opacity = 1 - (h.t - 0.4) / 0.3;
      else { m.opacity = 0; veil.visible = false; this.hopS = null; }
    }
    if (this.offer) { this.offer.c.update(dt); this.placeOffer(dt); }
    const gr = this.greeter; if (gr) { const near = gr.pos.distanceToSquared(head) < 14400; if (gr.g.visible !== near) gr.g.visible = near; if (near) { gr.c.update(dt); if (gr.stage.ride) gr.stage.ride(gr, dt, t); } }
    const r = this.run;
    if (r) {
      // keep the Seam raid paused while a mission runs in that world (resumes when it ends)
      const rd = this.ctx.raids; if (w !== 'aurelia' && !r.allowRaid && rd.active && rd.active.startsWith(r.raidPrefix)) { rd.clear(); rd.hideOrbs(); this.suppressed = true; }
      r.update(dt, t, head, dir);
    }
    this.updateBubble(dt, head, dir);
    this.confetti.update(dt);
    this.updateMarker(head);
    if (this.tracker.visible) this.redrawTracker();
    this.updateTracker(dt);
    if (this.board.visible) { const g = this.ctx.gaze.hit, id = g && g.userData.mission === 'tile' ? g.userData.tile : null; if (id !== this.hover) { this.hover = id; this.drawBoard(); } }
    if (this.dirty) this.rebuildTargets();
  }
  // QA: draw calls / triangles this system adds right now (visible meshes incl. ones that may be frustum-culled = upper bound)
  qaStats() {
    let calls = 0, tris = 0;
    const roots = [this.run && this.run.group, this.offer && this.offer.g, this.bubble, this.marker, this.mkLabel, this.tracker, this.confetti.im, this.board, this.ambient[this.ctx.getWorld()] && this.ambient[this.ctx.getWorld()].group].filter(Boolean);
    const vis = o => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
    for (const r of roots) r.traverse(o => { if (!(o.isMesh || o.isSprite) || !vis(o) || (o.material && o.material.visible === false)) return; if (o.isInstancedMesh && o.count === 0) return; calls++; const g = o.geometry; const n = g.index ? g.index.count / 3 : g.attributes.position.count / 3; tris += n * (o.isInstancedMesh ? o.count : 1); });
    return { calls, tris: Math.round(tris) };
  }
  rebuildTargets() {
    this.dirty = false; const G = this.gazeTargets, Pw = this.powerTargets; G.length = 0; Pw.length = 0;
    if (this.board.visible) { for (const t of this.tiles) if (t.userData.tile) G.push(t); return; }
    if (this.tracker.visible && this.goal && !this.quiet) G.push(this.goBtn);
    if (this.offer) G.push(this.offer.c.proxy);
    if (this.run) { for (const m of this.run.gaze) G.push(m); for (const p of this.run.power) Pw.push(p); }
    if (this.goal && this.pillarOn) G.push(this.pillar);
    const amb = this.ambient[this.ctx.getWorld()]; if (amb) for (const p of amb.pettables) G.push(p);
  }
}

// ============================================================== a running mission
class Run {
  constructor(sys, def, anchor) {
    this.sys = sys; this.src = def; this.def = def; this.anchor = anchor; this.L = sys.frame(anchor);
    this.group = new THREE.Group(); sys.scene.add(this.group);
    this.citizens = []; this.creatures = []; this.gaze = []; this.power = []; this.mats = []; this.signs = [];
    this.step = 0; this.won = false; this.raidPrefix = def.world + '#'; this.celebrateAt = anchor.pos.clone(); this.pal = WORLD_PAL[def.world];
    this.objective();
    const lv = def.lv && sys.ctx.levels[def.world], own = lv && lv.goals && lv.goals.find(g => g.id === def.goal);
    if (own) this.def = Object.assign({}, def, { id: 'level:' + def.id }); // the level keeps its own props out: it only hides them for a mission that brings its own
    this.real = isRealistic(def.world); this.h = own ? new LevelJob(this, own) : new (HANDLERS[def.type])(this);
  }
  spot(name, local) { // named world point from the level, else a local offset from the start view, else null
    const b = this.sys.ctx.levels[this.def.world], v = name && b && b.spots ? b.spots[name] : null;
    if (v) return (Array.isArray(v) ? v[0] : v.isVector3 ? v : v.pos).clone();
    return local ? this.L(...local) : null;
  }
  ground(x, y, z) { // local -> world, snapped to the ground in ground-based worlds
    const p = this.L(x, y, z); if (this.def.world === 'mudlark' || this.def.world === 'paradox') p.y = this.sys.groundAt(this.def.world, p.x, p.z, p.y);
    return p;
  }
  mesh(geo, mat) { const m = new THREE.Mesh(geo, mat || propMaterial()); this.mats.push(m.material); this.group.add(m); return m; }
  citizen(id, pos, state = 'idle', data) {
    const c = makeCharacter(id, this.pal, this.def.world); c.root.position.copy(pos); c.setState(state); this.group.add(c.root); this.citizens.push(c);
    if (data) { c.proxy.userData = Object.assign({ gazeable: true, dwell: true, dwellTime: 1.1 }, data); this.gaze.push(c.proxy); }
    return c;
  }
  sign(text, pos, color = this.sys.accent()) { const s = makeSign(text, color); s.position.copy(pos); this.group.add(s); this.signs.push(s); return s; }
  objective(extra = '') { const def = this.def; this.sys.setTracker(WORLD_NAME[def.world].toUpperCase() + ' · MISSION', def.title, def.steps[Math.min(this.step, def.steps.length - 1)], extra); }
  setStep(i) { this.step = i; this.objective(); }
  dirty() { this.sys.dirty = true; }
  celebrate() { if (this.h.celebrate) this.h.celebrate(); }
  update(dt, t, head, dir) { for (const c of this.citizens) c.update(dt); for (const c of this.creatures) c.update(dt); this.h.update(dt, t, head, dir); }
  dispose() {
    if (this.h.dispose) this.h.dispose();
    for (const c of this.citizens) c.dispose(); for (const c of this.creatures) c.dispose(); for (const s of this.signs) s.userData.dispose();
    for (const m of this.mats) m.dispose(); this.sys.scene.remove(this.group);
    this.sys.bubbleHold = null; this.gaze.length = 0; this.power.length = 0;
  }
}

// ============================================================== mission types
const tmpV = new THREE.Vector3();

// RESCUE: scoop stranded people into the bubble, then deliver them to a Safe Haven
class Rescue {
  constructor(run) {
    const d = run.def, L = run.L; this.run = run; this.riders = []; this.deliverT = -1;
    this.site = run.spot(d.siteSpot, d.site); this.base = this.site.clone();
    if (d.prop) this.prop = run.mesh(prop(d.prop)); else { this.prop = new THREE.Group(); run.group.add(this.prop); } // no prop: they stand on the level itself
    this.prop.position.copy(this.site); if (d.prop === 'rockcamp') this.prop.scale.setScalar(1.1); if (d.prop === 'balloon') this.prop.scale.setScalar(1.3);
    if (d.prop === 'platform') { // crumbling bits dropping off below
      this.bits = new THREE.InstancedMesh(prop('debris'), propMaterial(), 6); this.bits.frustumCulled = false; run.mats.push(this.bits.material); run.group.add(this.bits); this.bitT = [0, 0.6, 1.3, 2.1, 2.8, 3.5];
    }
    const ppl = byDiff(d.people), top = d.prop === 'balloon' ? -0.52 : d.prop === 'platform' ? 0.3 : d.prop === 'boat' ? 0.45 : 0.0;
    this.people = ppl.map((id, i) => {
      const a = (i / ppl.length) * TAU + 0.4, rr = d.prop === 'balloon' ? 0.95 : 1.8;
      const off = new THREE.Vector3(Math.cos(a) * rr, top, Math.sin(a) * rr);
      const c = run.citizen(id, tmpV.copy(this.site).add(off), 'help', { mission: 'rescue' }); c.proxy.userData.cit = c; c.off = off; c.lookAt(run.sys.ctx.rig.position);
      if (d.prop === 'balloon') { c.root.scale.setScalar(0.9); }
      return c;
    });
    this.signObj = run.sign('Help!', tmpV.copy(this.site).setY(this.site.y + 4.2), '#ff7fa8'); this.signObj.scale.multiplyScalar(2.6);
    if (d.prop === 'balloon') this.signObj.position.y += 7;
    this.haven = run.mesh(prop('haven')); this.haven.position.copy(run.spot(d.havenSpot, d.haven));
    this.havenProxy = proxy(3.4, { mission: 'haven' }); this.havenProxy.position.copy(this.haven.position); run.group.add(this.havenProxy); run.gaze.push(this.havenProxy);
    run.sys.setGoal(this.site.clone(), d.prop === 'balloon' ? 'Balloon' : 'Stranded', 14, 2.5);
    run.celebrateAt.copy(this.haven.position).y += 1.5;
    this.t = 0; run.objective(`0 / ${this.people.length}`);
  }
  scoop(c) {
    if (c.scooped) return; c.scooped = true; c.fly = 0; c.from = c.root.position.clone(); c.setState('ride');
    const i = this.riders.length; this.riders.push(c); c.slot = new THREE.Vector3(Math.cos(i * 2.2) * 0.55, -0.75, Math.sin(i * 2.2) * 0.55);
    const ix = this.run.gaze.indexOf(c.proxy); if (ix >= 0) this.run.gaze.splice(ix, 1);
    const sys = this.run.sys; sys.bubble.visible = true; if (this.riders.length === 1) sys.bubbleSnap = true;
    SFX.spark(); sys.confetti.burst(c.root.position, 10, 0.5); this.run.sys.ctx.say(['Thank you!', 'Whoa, a bubble!', 'I knew you\'d come!', 'This is the best day!'][i % 4], c.name, 2.5);
    this.run.objective(`${this.riders.length} / ${this.people.length}`);
    if (this.riders.length === this.people.length) { this.run.setStep(1); this.run.objective('All aboard'); sys.setGoal(this.haven.position.clone(), 'Safe Haven', 10, 3); this.signObj.visible = false; }
    this.run.dirty();
  }
  deliver() {
    if (this.deliverT >= 0 || this.run.step < 1) return;
    this.deliverT = 0; this.run.sys.bubbleHold = this.haven.position.clone().add(tmpV.set(0, 1.8, 0)); SFX.select();
  }
  onHit(h) { const u = h.userData; if (u.mission === 'rescue' && u.cit) this.scoop(u.cit); else if (u.mission === 'haven') this.deliver(); return true; }
  onGoalHop() { if (this.run.step === 1) this.deliver(); }
  skipTo(n) { if (n >= 1) for (const c of this.people) this.scoop(c); if (n >= 2) this.deliver(); }
  update(dt, t, head) {
    this.t += dt; const d = this.run.def, sys = this.run.sys;
    // the stranded spot drifts / wobbles (no fail: it never falls)
    if (d.prop === 'balloon') { this.site.set(this.base.x + Math.cos(t * 0.08) * 6, this.base.y + Math.sin(t * 0.3) * 0.5, this.base.z + Math.sin(t * 0.08) * 6); }
    else if (d.prop === 'rockcamp') { this.site.set(this.base.x + Math.sin(t * 0.05) * 3, this.base.y + Math.sin(t * 0.21) * 0.6, this.base.z); this.prop.rotation.y = t * 0.03; }
    else if (d.prop) { this.prop.rotation.z = Math.sin(t * 0.7) * 0.04; this.prop.rotation.x = Math.sin(t * 0.53) * 0.03; this.site.y = this.base.y + Math.sin(t * 0.9) * 0.08; }
    this.prop.position.copy(this.site);
    if (this.run.step === 0 && sys.goal) sys.goal.copy(this.site);
    if (this.bits) { const dm = sys.confetti.dummy; for (let i = 0; i < 6; i++) { let k = (this.bitT[i] += dt) % 4.2; const a = i * 1.7; dm.position.set(this.site.x + Math.cos(a) * 2.6, this.site.y - 0.4 - k * k * 0.9, this.site.z + Math.sin(a) * 2.6); dm.rotation.set(k * 2, a, k); dm.scale.setScalar(k < 3.6 ? 0.8 : 0.001); dm.updateMatrix(); this.bits.setMatrixAt(i, dm.matrix); } this.bits.instanceMatrix.needsUpdate = true; }
    for (const c of this.people) {
      if (!c.scooped) { c.root.position.copy(this.site).add(c.off); if (c.root.position.distanceToSquared(head) < 36) this.scoop(c); continue; }
      if (c.out) continue;
      const B = sys.bubble.position; tmpV.copy(B).add(c.slot);
      if (c.fly < 1) { c.fly = Math.min(1, c.fly + dt * 0.9); const k = c.fly * c.fly * (3 - 2 * c.fly); c.root.position.lerpVectors(c.from, tmpV, k); c.root.position.y += Math.sin(k * PI) * 2; c.root.scale.setScalar(1 - k * 0.55); }
      else c.root.position.copy(tmpV);
      c.lookAt(head);
    }
    if (this.run.step === 1 && this.deliverT < 0 && sys.bubble.position.distanceToSquared(this.haven.position) < 100) this.deliver();
    if (this.run.step === 1 && this.deliverT < 0 && head.distanceToSquared(this.haven.position) < 324) this.deliver();
    if (this.deliverT >= 0 && !this.run.won) {
      this.deliverT += dt;
      if (this.deliverT > 1.9) {
        this.riders.forEach((c, i) => { c.out = true; const a = i / this.riders.length * TAU; c.root.position.copy(this.haven.position).add(tmpV.set(Math.cos(a) * 1.7, 0.02, Math.sin(a) * 1.7)); c.root.scale.setScalar(1); c.lookAt(head); });
        sys.bubble.visible = false; sys.bubbleHold = null; this.run.sys.complete();
      }
    }
  }
  dispose() { this.run.sys.bubble.visible = false; }
}

// CATCH: slow-falling parcels / baby glowjellies; catch each in a bubble (pinch, dwell or power)
class Catch {
  constructor(run) {
    const d = run.def, L = run.L; this.run = run; this.need = byDiff(d.count); this.caught = 0; this.spawnT = 1.5;
    this.src = L(...d.site); this.dock = L(...d.dock);
    if (d.prop === 'mother') { const m = makeCreature('glowjelly', { scale: 7 }); m.root.position.copy(this.src); run.group.add(m.root); run.creatures.push(m); m.mat.color.setHex(0x8ff4ff); m.mat.userData.u.uGlow.value = 0.9; this.mother = m; }
    else { this.ship = run.mesh(prop(d.prop)); this.ship.position.copy(this.src); this.ship.lookAt(_a.copy(run.sys.ctx.rig.position).setY(this.src.y)); this.ship.rotateY(PI / 2 - 0.25); }
    this.dockM = run.mesh(prop('haven')); this.dockM.position.copy(this.dock);
    const N = 3; this.items = [];
    if (d.item === 'jelly') { const cm = makeCreature('glowjelly'); this.im = new THREE.InstancedMesh(cm.mesh.geometry, cm.mat, N); run.creatures.push(cm); }
    else { this.im = new THREE.InstancedMesh(prop('crate'), propMaterial(), N); run.mats.push(this.im.material); }
    this.im.frustumCulled = false; run.group.add(this.im);
    if (d.item === 'jelly') { for (let i = 0; i < N; i++) this.im.setColorAt(i, _c.setHex([0x2de2ff, 0xff4fd8, 0x3cffb0][i])); this.im.instanceColor.needsUpdate = true; }
    this.bub = new THREE.InstancedMesh(prop('bubble'), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.3, roughness: 0.05, emissive: 0x7cf4ff, emissiveIntensity: 0.2, depthWrite: false }), N); this.bub.frustumCulled = false; run.mats.push(this.bub.material); run.group.add(this.bub);
    for (let i = 0; i < N; i++) {
      const it = { i, state: 'wait', pos: new THREE.Vector3(), from: new THREE.Vector3(), k: 0, sway: Math.random() * 6, prox: proxy(1.6, { mission: 'catch' }) };
      it.prox.userData.item = it; run.group.add(it.prox); it.prox.visible = false;
      const self = this; it.pt = { pos: it.pos, alive: false, radius: 1.6, hit() { self.grab(it); } };
      this.items.push(it); run.power.push(it.pt);
    }
    this.crew = (d.crew || []).map((id, i) => { const c = run.citizen(id, tmpV.copy(this.dock).add(_a.set(i ? 1.4 : -1.4, 0, 1.2)), 'wave'); c.lookAt(run.sys.ctx.rig.position); return c; });
    run.sys.setGoal(this.src.clone().setY(this.src.y - 8), d.item === 'jelly' ? 'Babies' : 'Parcels', 16, 0);
    run.celebrateAt.copy(this.dock).y += 2; run.objective(`0 / ${this.need}`);
  }
  spawn(it) { it.state = 'fall'; it.pos.copy(this.src).add(tmpV.set((Math.random() - 0.5) * 6, -3, (Math.random() - 0.5) * 4)); it.pt.alive = true; this.addGaze(it); }
  addGaze(it) { if (!this.run.gaze.includes(it.prox)) { this.run.gaze.push(it.prox); this.run.dirty(); } }
  grab(it) {
    if (it.state !== 'fall') return; it.state = 'carry'; it.k = 0; it.from.copy(it.pos); it.pt.alive = false;
    const ix = this.run.gaze.indexOf(it.prox); if (ix >= 0) this.run.gaze.splice(ix, 1); this.run.dirty();
    SFX.spark(); this.run.sys.confetti.burst(it.pos, 8, 0.4);
  }
  onHit(h) { if (h.userData.item) this.grab(h.userData.item); return true; }
  skipTo(n) { this.caught = Math.min(this.need - 1, n); this.run.objective(`${this.caught} / ${this.need}`); }
  update(dt, t, head) {
    const dm = this.run.sys.confetti.dummy, d = this.run.def;
    if (this.ship) { this.ship.position.y = this.src.y + Math.sin(t * 0.4) * 0.4; this.ship.rotation.z = Math.sin(t * 0.3) * 0.03; }
    let falling = 0, pending = this.caught; for (const it of this.items) { if (it.state === 'fall') falling++; if (it.state !== 'wait') pending++; }
    const fallSpeed = [0.9, 1.1, 1.3, 1.5][DIFFN[settings.difficulty] ?? 1];
    this.spawnT -= dt;
    if (this.spawnT <= 0 && pending < this.need && falling < 2) { const it = this.items.find(x => x.state === 'wait'); if (it) { this.spawn(it); this.spawnT = 3.2; } }
    for (const it of this.items) {
      let vis = it.state !== 'wait', bub = false;
      if (it.state === 'fall') {
        it.sway += dt; it.pos.y -= fallSpeed * dt; it.pos.x += Math.sin(it.sway * 0.9) * dt * 0.6;
        if (it.pos.y < this.dock.y - 16) { it.pos.y = this.src.y - 3; bus.emit('toast', d.item === 'jelly' ? 'A warm current lifted it back up. Try again!' : 'The safety net bounced it back up. Try again!'); }
        if (it.pos.distanceToSquared(head) < 16) this.grab(it);
      } else if (it.state === 'carry') {
        bub = true; it.k = Math.min(1, it.k + dt * 0.45); const k = it.k * it.k * (3 - 2 * it.k);
        it.pos.lerpVectors(it.from, tmpV.copy(this.dock).add(_a.set(0, 1.2, 0)), k); it.pos.y += Math.sin(k * PI) * 3;
        if (it.k >= 1) { it.state = 'wait'; vis = false; bub = false; this.caught++; SFX.select(); this.run.objective(`${this.caught} / ${this.need}`); for (const c of this.crew) c.setState('cheer'); setTimeout(() => { if (!this.run.won) for (const c of this.crew) c.setState('wave'); }, 1600);
          if (this.caught >= this.need) { this.run.sys.complete(); } }
      }
      it.prox.position.copy(it.pos);
      dm.position.copy(it.pos); dm.rotation.set(0, it.sway * 0.3, Math.sin(it.sway) * 0.15); dm.scale.setScalar(vis ? (d.item === 'jelly' ? 1.4 : 1) : 0.0001); dm.updateMatrix(); this.im.setMatrixAt(it.i, dm.matrix);
      dm.rotation.set(0, 0, 0); dm.scale.setScalar(bub ? 1.3 : 0.0001); dm.position.y += 0.3; dm.updateMatrix(); this.bub.setMatrixAt(it.i, dm.matrix);
    }
    this.im.instanceMatrix.needsUpdate = true; this.bub.instanceMatrix.needsUpdate = true;
  }
  celebrate() { if (this.mother) this.mother.mat.userData.u.uGlow.value = 1.4; }
}

// ESCORT: a lost baby creature follows you home to its herd
class Escort {
  constructor(run) {
    const d = run.def; this.run = run; this.following = false; this.home = false;
    const amb = run.sys.ensureAmbient(d.world); this.herd = amb && amb.herd ? amb.herd : null; this.amb = amb;
    this.baby = makeCreature(d.species, { scale: (d.species === 'cloudcalf' ? 2.2 : 2.2) * 0.45 * d.babyScale }); run.creatures.push(this.baby); run.group.add(this.baby.root);
    this.pos = run.ground(...d.baby); if (d.species === 'cloudcalf') this.pos.y += 1.5; this.baby.root.position.copy(this.pos);
    this.prox = proxy(1.8, { mission: 'baby' }); run.group.add(this.prox); run.gaze.push(this.prox);
    this.vel = new THREE.Vector3(); this.goalPos = this.herd ? this.herd.center.clone() : run.L(0, 0, 80);
    this.sign = run.sign('Baa-loo?', tmpV.copy(this.pos).setY(this.pos.y + 2.2), '#7cf4ff');
    run.sys.setGoal(this.pos.clone(), 'Lost baby', 8, 1.5);
    run.celebrateAt.copy(this.goalPos).y += 3;
  }
  befriend() {
    if (this.following) return; this.following = true; SFX.spark(); this.sign.visible = false;
    const ix = this.run.gaze.indexOf(this.prox); if (ix >= 0) this.run.gaze.splice(ix, 1); this.run.dirty();
    this.run.setStep(1); this.run.sys.setGoal(this.goalPos.clone(), 'The herd', 24, 6);
    this.run.sys.ctx.say(this.run.def.species === 'cloudcalf' ? 'It bleated and bumped your hand. It\'s following you now!' : 'It sniffed your glove and leaned on you. Let\'s go!', 'Odessa', 4);
  }
  onHit(h) { if (h.userData.mission === 'baby') this.befriend(); return true; }
  onHop() { if (this.following && !this.home) { const rig = this.run.sys.ctx.rig; this.pos.copy(rig.position).add(_a.set(2, -1, 2)); } }
  skipTo(n) { if (n >= 1) this.befriend(); if (n >= 2) { this.run.sys.ctx.rig.position.copy(this.goalPos).add(_a.set(0, 5, 20)); this.onHop(); } }
  update(dt, t, head, dir) {
    const b = this.baby, sp = this.run.def.species;
    if (!this.following) { b.root.position.set(this.pos.x, this.pos.y + Math.sin(t * 2) * 0.15, this.pos.z); b.root.rotation.y = Math.sin(t * 0.7) * 1.2; this.prox.position.copy(b.root.position); this.sign.position.set(this.pos.x, this.pos.y + 2.4, this.pos.z); if (b.root.position.distanceToSquared(head) < 25) this.befriend(); return; }
    if (!this.home) {
      _f.set(dir.x, 0, dir.z).normalize(); _r.set(-_f.z, 0, _f.x);
      _a.copy(head).addScaledVector(_f, 2.6).addScaledVector(_r, -2.4); _a.y -= sp === 'cloudcalf' ? 1.2 : 2.6;
      if (sp === 'clayhorn') _a.y = Math.max(_a.y, this.run.sys.ctx.rig.position.y - 3);
      this.pos.lerp(_a, Math.min(1, dt * 1.6));
      if (this.pos.distanceToSquared(this.goalPos) < 22 * 22 || head.distanceToSquared(this.goalPos) < 26 * 26) { this.home = true; this.k = 0; this.from = this.pos.clone(); SFX.container(); }
    } else {
      this.k = Math.min(1, this.k + dt * 0.5); const k = this.k * this.k * (3 - 2 * this.k);
      this.pos.lerpVectors(this.from, tmpV.copy(this.goalPos).add(_a.set(2.5, sp === 'cloudcalf' ? 0.4 : 0, 2.5)), k);
      if (this.k >= 1 && !this.run.won) { if (this.amb) this.amb.herd.spin = 2.5; this.run.sys.complete(); }
    }
    _b.copy(b.root.position); b.root.position.set(this.pos.x, this.pos.y + Math.abs(Math.sin(t * 3)) * 0.12, this.pos.z);
    _b.subVectors(b.root.position, _b); if (_b.lengthSq() > 1e-5) { const yaw = Math.atan2(_b.x, _b.z); let dd = yaw - b.root.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); b.root.rotation.y += dd * Math.min(1, dt * 4); }
    if (this.home && this.k >= 1) b.root.rotation.y += dt * 4;
  }
}

// CALM: soothe a frightened giant by untying glowing worry-knots (power targets — soothing only)
class Calm {
  constructor(run) {
    const d = run.def; this.run = run; this.need = byDiff(d.count); this.left = this.need;
    const g = makeCreature(d.species, { scale: d.giantScale }); run.creatures.push(g); run.group.add(g.root); this.g = g;
    this.base = run.ground(...d.site); if (d.species === 'moonshell') this.base = run.L(...d.site);
    g.root.position.copy(this.base); g.root.lookAt(_a.copy(run.sys.ctx.rig.position).setY(this.base.y));
    this.u = g.mat.userData.u; this.baseHead = this.u.uHead.value.z;
    this.knots = new THREE.InstancedMesh(prop('knot'), propMaterial(), this.need); this.knots.frustumCulled = false; run.mats.push(this.knots.material); g.root.add(this.knots);
    this.k = []; const dm = run.sys.confetti.dummy;
    for (let i = 0; i < this.need; i++) {
      const lp = new THREE.Vector3(...d.knots[i % d.knots.length]); const it = { i, lp, alive: true, s: 1, wp: new THREE.Vector3() };
      dm.position.copy(lp); dm.rotation.set(i, i * 2, 0); dm.scale.setScalar(d.species === 'moonshell' ? 0.42 : 0.3); dm.updateMatrix(); this.knots.setMatrixAt(i, dm.matrix);
      it.prox = proxy(1.6, { mission: 'knot' }); it.prox.userData.knot = it; run.group.add(it.prox); run.gaze.push(it.prox);
      const self = this; it.pt = { pos: it.wp, alive: true, radius: 2.2, hit() { self.soothe(it); } }; run.power.push(it.pt);
      this.k.push(it);
    }
    this.knots.instanceMatrix.needsUpdate = true;
    run.sys.setGoal(this.base.clone(), d.species === 'moonshell' ? 'Moonshell' : 'Grand Twistail', 22, 4);
    run.celebrateAt.copy(this.base).y += 6; run.objective(`${this.need} knots`);
    this.calm = 0; this.happyT = 0;
  }
  soothe(it) {
    if (!it.alive) return; it.alive = false; it.pt.alive = false;
    const ix = this.run.gaze.indexOf(it.prox); if (ix >= 0) this.run.gaze.splice(ix, 1); this.run.dirty();
    this.left--; SFX.freeze(); this.run.sys.confetti.burst(it.wp, 14, 0.6); this.calm = 1 - this.left / this.need;
    this.run.objective(this.left ? `${this.left} left` : 'Calm!');
    if (this.left === 0) { this.happyT = 0.001; this.run.sys.complete(); }
    else bus.emit('toast', ['It\'s breathing slower…', 'Its eyes are opening…', 'Almost there. So gentle.', 'It trusts you a little more.'][(this.need - this.left - 1) % 4]);
  }
  onHit(h) { if (h.userData.knot) this.soothe(h.userData.knot); return true; }
  skipTo(n) { for (let i = 0; i < Math.min(n, this.need - 1); i++) this.soothe(this.k[i]); }
  update(dt, t) {
    const g = this.g, fear = 1 - this.calm, moon = this.run.def.species === 'moonshell';
    g.speed = 0.4 + this.calm * 0.8;
    this.u.uHead.value.z = moon ? -0.55 * fear : 0; this.u.uHead.value.x = moon ? 0.05 : 0.02 + fear * 0.03;
    if (this.happyT > 0) { this.happyT += dt; const a = this.happyT * 0.35; if (moon) { g.root.position.set(this.base.x + Math.sin(a) * 10, this.base.y + Math.sin(a * 2) * 3, this.base.z + (1 - Math.cos(a)) * 6); g.root.rotation.z = Math.sin(a * 2) * 0.25; } else { g.root.position.y = this.base.y + Math.abs(Math.sin(this.happyT * 3)) * 1.2; } }
    else { g.root.position.set(this.base.x + Math.sin(t * 23) * 0.04 * fear, this.base.y + Math.sin(t * 0.6) * 0.4, this.base.z); }
    g.root.updateMatrixWorld();
    const dm = this.run.sys.confetti.dummy;
    for (const it of this.k) {
      it.wp.copy(it.lp).applyMatrix4(g.root.matrixWorld); it.prox.position.copy(it.wp);
      if (!it.alive && it.s > 0) { it.s = Math.max(0, it.s - dt * 1.5); dm.position.copy(it.lp); dm.position.y += (1 - it.s) * 0.4; dm.rotation.set(t * 4, t * 3, 0); dm.scale.setScalar((moon ? 0.42 : 0.3) * it.s + 0.0001); dm.updateMatrix(); this.knots.setMatrixAt(it.i, dm.matrix); this.knots.instanceMatrix.needsUpdate = true; }
      else if (it.alive) { dm.position.copy(it.lp); dm.rotation.set(t * 0.8 + it.i, t * 0.5, 0); dm.scale.setScalar((moon ? 0.42 : 0.3) * (1 + Math.sin(t * 1.4 + it.i) * 0.08)); dm.updateMatrix(); this.knots.setMatrixAt(it.i, dm.matrix); this.knots.instanceMatrix.needsUpdate = true; }
    }
  }
}

// REPAIR: seal cracks in order, then the waiting people walk across and cheer
class Repair {
  constructor(run) {
    const d = run.def; this.run = run; this.need = byDiff(d.count); this.cur = 0;
    this.site = run.L(...d.site); this.br = run.mesh(prop(d.prop)); this.br.position.copy(this.site); this.br.lookAt(_a.copy(run.sys.ctx.rig.position).setY(this.site.y));
    this.br.updateMatrixWorld();
    this.cracks = new THREE.InstancedMesh(prop('crack'), propMaterial(), this.need); this.cracks.frustumCulled = false; run.mats.push(this.cracks.material); this.br.add(this.cracks);
    const dm = run.sys.confetti.dummy; this.cw = [];
    for (let i = 0; i < this.need; i++) { const x = -12 + (24 / Math.max(1, this.need - 1)) * i; dm.position.set(x, 0.13, (i % 2 ? 0.5 : -0.5)); dm.rotation.set(0, i * 1.3, 0); dm.scale.setScalar(1.5); dm.updateMatrix(); this.cracks.setMatrixAt(i, dm.matrix); this.cw.push(new THREE.Vector3(x, 0.15, (i % 2 ? 0.5 : -0.5)).applyMatrix4(this.br.matrixWorld)); }
    this.cracks.instanceMatrix.needsUpdate = true; this.paint();
    this.prox = proxy(1.8, { mission: 'crack' }); run.group.add(this.prox); run.gaze.push(this.prox);
    const self = this; this.pt = { pos: new THREE.Vector3(), alive: true, radius: 1.8, hit() { self.seal(); } }; run.power.push(this.pt);
    this.num = run.sign('1', this.cw[0], '#ffb000'); this.num.scale.set(1.6, 1.6, 1);
    this.ends = [new THREE.Vector3(-17, 0.12, 0).applyMatrix4(this.br.matrixWorld), new THREE.Vector3(17, 0.12, 0).applyMatrix4(this.br.matrixWorld)];
    this.walkers = (d.walkers || []).map((id, i) => { const c = run.citizen(id, tmpV.copy(this.ends[0]).add(_b.set(0, 0, i ? 1 : -1)), 'wave'); c.lookAt(run.sys.ctx.rig.position); c.start = c.root.position.clone(); return c; });
    this.place(); run.sys.setGoal(this.site.clone(), 'Bridge', 18, 4); run.celebrateAt.copy(this.ends[1]).y += 2; run.objective(`Crack 1 of ${this.need}`);
    this.walkT = -1;
  }
  paint() { for (let i = 0; i < this.need; i++) this.cracks.setColorAt(i, _c.setHex(i < this.cur ? 0x9fe8ff : i === this.cur ? 0xffd040 : 0xff7a5c)); this.cracks.instanceColor.needsUpdate = true; }
  place() { const p = this.cw[Math.min(this.cur, this.need - 1)]; this.prox.position.copy(p); this.pt.pos.copy(p); this.num.position.copy(p); this.num.position.y += 2.2; }
  seal() {
    if (this.cur >= this.need) return; SFX.freeze(); this.run.sys.confetti.burst(this.cw[this.cur], 14, 0.6); this.cur++; this.paint();
    if (this.cur >= this.need) { this.pt.alive = false; const ix = this.run.gaze.indexOf(this.prox); if (ix >= 0) this.run.gaze.splice(ix, 1); this.run.dirty(); this.num.visible = false; this.walkT = 0; this.run.objective('Bridge sealed!'); for (const c of this.walkers) c.setState('idle'); return; }
    this.place(); this.num.userData.dispose(); this.run.signs.splice(this.run.signs.indexOf(this.num), 1); this.run.group.remove(this.num);
    this.num = this.run.sign(String(this.cur + 1), this.cw[this.cur], '#ffb000'); this.num.scale.set(1.6, 1.6, 1); this.place();
    this.run.objective(`Crack ${this.cur + 1} of ${this.need}`);
  }
  onHit(h) { if (h.userData.mission === 'crack') this.seal(); return true; }
  skipTo(n) { for (let i = 0; i < Math.min(n, this.need - 1); i++) this.seal(); }
  update(dt, t) {
    if (this.walkT < 0) { const k = 1 + 0.1 * Math.sin(t * 2.5); this.num.scale.set(1.6 * k, 1.6 * k, 1); return; }
    this.walkT += dt; const k = Math.min(1, this.walkT / 7);
    this.walkers.forEach((c, i) => { c.root.position.lerpVectors(c.start, _a.copy(this.ends[1]).add(_b.set(0, 0, i ? 1 : -1)), k); c.root.position.y += Math.abs(Math.sin(this.walkT * 6 + i)) * 0.06; c.lookAt(this.ends[1]); });
    if (k >= 1 && !this.run.won) { for (const c of this.walkers) c.lookAt(this.run.sys.ctx.rig.position); this.run.sys.complete(); }
  }
}

// FIND: follow a Burrowbean's hints to the right mound, then return the lost thing
class Find {
  constructor(run) {
    const d = run.def; this.run = run; this.n = byDiff(d.count); this.right = (this.n * 7 + 2) % this.n; this.found = false; this.hintT = 1;
    this.spots = d.spots.slice(0, this.n).map(([x, z]) => run.ground(x, 0, z));
    this.mounds = new THREE.InstancedMesh(prop('digspot'), propMaterial(), this.n); this.mounds.frustumCulled = false; run.mats.push(this.mounds.material); run.group.add(this.mounds);
    const dm = run.sys.confetti.dummy; this.px = [];
    this.spots.forEach((p, i) => { dm.position.copy(p); dm.rotation.set(0, i, 0); dm.scale.setScalar(2.2); dm.updateMatrix(); this.mounds.setMatrixAt(i, dm.matrix); const pr = proxy(1.3, { mission: 'spot', spot: i }); pr.position.copy(p); pr.position.y += 0.4; run.group.add(pr); run.gaze.push(pr); this.px.push(pr); });
    this.mounds.instanceMatrix.needsUpdate = true;
    this.bean = makeCreature('burrowbean', { scale: 1.4 }); run.creatures.push(this.bean); run.group.add(this.bean.root); this.beanUp = 0;
    this.item = run.mesh(prop('whistle')); this.item.visible = false; this.item.scale.setScalar(1.6);
    const op = run.ground(d.owner[0], 0, d.owner[1]); this.owner = run.citizen('oduya', op, 'idle', { mission: 'owner' }); this.owner.lookAt(run.sys.ctx.rig.position);
    run.sys.setGoal(this.spots[this.right].clone().lerp(this.spots[0], 0.5), 'Search area', 16, 5);
    run.celebrateAt.copy(op).y += 2;
  }
  dig(i) {
    if (this.found) return;
    const p = this.spots[i]; this.run.sys.confetti.burst(p, 8, 0.4);
    if (i !== this.right) { SFX.select(); bus.emit('toast', 'Just pebbles here. Watch where the Burrowbean pops up!'); this.hintT = 0.2; return; }
    this.found = true; SFX.container(); this.item.visible = true; this.item.position.copy(p); this.itemK = 0;
    for (const pr of this.px) { const ix = this.run.gaze.indexOf(pr); if (ix >= 0) this.run.gaze.splice(ix, 1); } this.run.dirty();
    this.run.setStep(1); this.run.sys.setGoal(this.owner.root.position.clone(), 'Grandpa Odu', 8, 2); this.owner.setState('wave');
    this.run.sys.ctx.say('You found it! The Burrowbean is doing a proud little spin.', 'Odessa', 4);
  }
  giveBack() { if (!this.found || this.run.won) return; this.item.position.copy(this.owner.root.position).add(_a.set(0.3, 1.3, 0.3)); this.run.sys.complete(); }
  onHit(h) { const u = h.userData; if (u.mission === 'spot') this.dig(u.spot); else if (u.mission === 'owner') { if (this.found) this.giveBack(); else this.run.sys.ctx.say('My whistle is out there somewhere. Watch the Burrowbeans!', 'Grandpa Odu', 3.5); } return true; }
  onGoalHop() { if (this.found) this.giveBack(); }
  skipTo(n) { if (n >= 1) this.dig(this.right); if (n >= 2) this.giveBack(); }
  update(dt, t, head, dir) {
    const b = this.bean, p = this.spots[this.right];
    // the hint: a Burrowbean pops up beside the right mound, chirps, looks at you, then ducks
    if (!this.found) {
      this.hintT -= dt; if (this.hintT <= 0) { this.hintT = settings.difficulty === 'easy' ? 4 : 6.5; this.popT = 0; SFX.spark(); }
      this.popT = (this.popT ?? 9) + dt; const up = this.popT < 3.2 ? Math.min(1, this.popT * 3) * Math.min(1, (3.2 - this.popT) * 3) : 0;
      b.root.position.set(p.x + 1.3, p.y - 1.4 + up * 1.4, p.z + 0.4); b.root.rotation.y = Math.atan2(head.x - p.x, head.z - p.z) + Math.sin(t * 3) * 0.3; b.root.visible = up > 0.02;
    } else {
      b.root.visible = true; b.root.position.set(p.x + 1.3, p.y, p.z + 0.4); b.root.rotation.y += dt * 4;
      if (!this.run.won) { this.itemK = Math.min(1, this.itemK + dt * 0.8); _f.set(dir.x, 0, dir.z).normalize(); _a.copy(head).addScaledVector(_f, 1.6); _a.y -= 0.5; this.item.position.lerp(_a, Math.min(1, dt * 3)); this.item.rotation.y += dt * 2;
        if (head.distanceToSquared(this.owner.root.position) < 36) this.giveBack(); }
    }
  }
  celebrate() { this.owner.setState('cheer'); if (this.run.sys.ambient.mudlark && this.run.sys.ambient.mudlark.herd) this.run.sys.ambient.mudlark.herd.spin = 2; }
}

// RELAY: carry a light / letter through rings — forgiving timer, failure just means "try again"
class Relay {
  constructor(run) {
    const d = run.def; this.run = run; this.per = byDiff(d.time); this.cur = 0; this.timer = this.per + 10; this.started = false;
    const named = (d.ringSpots || []).map(n => run.spot(n)).filter(Boolean); // the level may place the rings itself
    this.pts = named.length >= 3 ? named : d.rings.slice(0, byDiff(d.count)).map(r => run.L(...r)); this.n = this.pts.length;
    this.rings = new THREE.InstancedMesh(prop(run.real ? 'gate' : 'ring'), propMaterial(), this.n); this.rings.frustumCulled = false; run.mats.push(this.rings.material); run.group.add(this.rings);
    const last = this.pts[this.n - 1]; this.dest = last.clone().add(_a.subVectors(last, this.pts[Math.max(0, this.n - 2)]).setY(0).normalize().multiplyScalar(12));
    if (!run.real) { this.tower = run.mesh(prop('tower')); this.tower.position.copy(this.dest); }
    this.rcv = run.citizen(d.receiver, this.dest, 'wave'); this.rcv.lookAt(this.pts[this.n - 1]);
    if (d.world === 'ocean') { // a moored work platform with the receiver on deck
      const b = run.sys.ctx.levels.ocean, deck = this.deck = new THREE.Group(); deck.position.copy(this.dest); run.group.add(deck); this.deckY = b.groundAt(this.dest.x, this.dest.z);
      import('./levels/ocean/props.js').then(m => { if (deck.parent && deck.parent.parent) deck.add(m.pontoon()); }).catch(e => console.info('work platform not available', e && e.message));
    }
    this.cargo = run.mesh(prop(d.cargo)); this.cargo.scale.setScalar(run.real ? 0.32 : 1.4); // real worlds: hand sized, low on your left
    this.prox = proxy(3.4, { mission: 'ring' }); run.group.add(this.prox); run.gaze.push(this.prox);
    this.paint(); this.focus(); run.celebrateAt.copy(this.dest).y += 3;
  }
  paint() {
    const dm = this.run.sys.confetti.dummy;
    for (let i = 0; i < this.n; i++) { const p = this.pts[i], q = this.pts[Math.min(this.n - 1, i + 1)]; dm.position.copy(p); dm.lookAt(i === this.n - 1 ? this.dest : q); dm.scale.setScalar(i === this.cur ? 1.15 : i < this.cur ? 0.0001 : 0.8); dm.updateMatrix(); this.rings.setMatrixAt(i, dm.matrix);
      this.rings.setColorAt(i, _c.setHex(i === this.cur ? 0xffd040 : 0x9fd8ff)); }
    this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true;
  }
  focus() {
    const done = this.cur >= this.n, p = done ? this.dest : this.pts[this.cur];
    this.prox.position.copy(p); this.run.sys.setGoal(p.clone(), done ? this.run.def.destName || (this.run.def.receiver === 'lumi' ? 'Bell Tower' : 'Rooftop') : `Ring ${this.cur + 1}`, 9, 0);
    if (done) this.run.setStep(0), this.run.sys.setTracker('ALMOST THERE', this.run.def.title, `Deliver it: look at ${ROSTER[this.run.def.receiver].name} and pinch, or fly close`, '');
  }
  pass() {
    if (this.run.won) return;
    if (this.cur >= this.n) { this.deliver(); return; }
    SFX.spark(); this.run.sys.confetti.burst(this.pts[this.cur], 10, 0.5); this.cur++; this.started = true; this.timer = Math.min(this.timer + this.per, this.per + 12); this.paint(); this.focus();
  }
  deliver() { if (this.run.won) return; this.cargo.position.copy(this.dest).add(_a.set(1.6, 0.9, -1.4)); this.delivered = true; this.run.sys.complete(); }
  onHit(h) { if (h.userData.mission === 'ring') this.pass(); return true; }
  onGoalHop() { this.pass(); }
  skipTo(n) { for (let i = 0; i < Math.min(n, this.n); i++) this.pass(); }
  update(dt, t, head, dir) {
    if (this.deck) { const b = this.run.sys.ctx.levels.ocean; if (b) this.deckY += (b.groundAt(this.dest.x, this.dest.z) - this.deckY) * Math.min(1, dt * 1.6); this.deck.position.y = this.deckY; this.rcv.root.position.set(this.dest.x, this.deckY + 0.77, this.dest.z - 1.6); }
    if (this.run.won) { this.rcv.setState('cheer'); return; }
    if (!this.delivered) { _f.set(dir.x, 0, dir.z).normalize(); _r.set(-_f.z, 0, _f.x); const w = this.run.real ? 0.5 : 1; _a.copy(head).addScaledVector(_f, 2.2 * w).addScaledVector(_r, -1.5 * w * 1.15); _a.y -= this.run.real ? 0.62 : 0.9; this.cargo.position.lerp(_a, Math.min(1, dt * 4)); this.cargo.rotation.y += dt; }
    const target = this.cur >= this.n ? this.dest : this.pts[this.cur];
    if (head.distanceToSquared(target) < (this.cur >= this.n ? 100 : 30)) this.pass();
    if (this.started && this.cur < this.n) {
      this.timer -= dt;
      if (this.timer <= 0) { this.cur = 0; this.started = false; this.timer = this.per + 10; this.paint(); this.focus(); bus.emit('toast', 'The light flickered. No problem: back to the first ring!'); this.run.sys.ctx.say('Close one! Let\'s try again from the first ring. Take your time.', 'Odessa', 4); this.run.sys.goToGoal(); }
    }
    const sec = Math.max(0, Math.ceil(this.timer));
    if (sec !== this.lastSec || this.cur !== this.lastCur) { this.lastSec = sec; this.lastCur = this.cur; if (this.cur < this.n) this.run.objective(this.started ? `Ring ${this.cur + 1}/${this.n} · ${sec}s` : `Ring ${this.cur + 1}/${this.n}`); }
  }
}

// LEVEL JOB: the level runs this one itself, with its own props (its goal ticks when done). We point the way and award the medal.
// FIND[id](b, out, head, job) puts the next thing to do in out (world space) and returns the phase (index into def.lvs), or -1 if there is nothing to show.
const nearest = (b, kind, out, head) => { let best = Infinity, hit = -1; const T = b.targets || []; for (let i = 0; i < T.length; i++) { const t = T[i]; if (t.kind !== kind || !t.alive || !t.pos) continue; const d = t.pos.distanceToSquared(head); if (d < best) { best = d; out.copy(t.pos); hit = 0; } } return hit; };
const FIND = {
  'metro-fire': (b, out, head) => nearest(b, 'blaze', out, head),
  'metro-robbery': (b, out, head, job) => { let best = Infinity, hit = -1; for (const f of job.run.sys.ctx.raids.list) { if (!f.alive) continue; const d = f.pos.distanceToSquared(head); if (d < best) { best = d; out.copy(f.pos); hit = 0; } } return hit; },
  'metro-crime': (b, out, head, job) => { // the level counts a clue when you study it from close by; keep the same rule to know which are left
    const seen = job.seen || (job.seen = [0, 0, 0]), gz = job.run.sys.ctx.gaze.hit; let best = Infinity, hit = -1;
    for (let i = 0; i < 3; i++) { const p = b.spots[CLUE[i]]; if (seen[i] > 0.9) continue; const d = p.distanceTo(head); if (d < 7 && ((b.clues && gz === b.clues[i]) || d < 2.6)) { seen[i] += job.dt; if (seen[i] > 0.9 && b.findClue) b.findClue(i); } if (d < best) { best = d; out.copy(p); hit = 0; } } return hit; },
  'metro-tower': (b, out) => { out.copy(b.spots.tower); return 0; },
  'ocean-boat': (b, out, head) => nearest(b, 'leak', out, head),
  'ocean-rig': (b, out, head) => nearest(b, 'fire', out, head),
  'ocean-whirlpool': (b, out, head) => nearest(b, 'core', out, head),
  'ocean-raft': (b, out, head) => { const n = nearest(b, 'water', out, head); if (n < 0) out.copy(b.spots.raft); return 0; },
  'ocean-cleanup': (b, out, head) => { // the nearest container still in the lane (small floating bits do not count)
    const c = b.spots.freight; let best = Infinity, hit = -1; for (const g of b.grabbables) { if (!g.obj || !(g.radius > 1) || g.alive === false) continue; g.obj.getWorldPosition(tmpV); if (Math.hypot(tmpV.x - c.x, tmpV.z - c.z) > 62) continue; const d = tmpV.distanceToSquared(head); if (d < best) { best = d; out.copy(tmpV); hit = 0; } } return hit; },
  'summit-climbers': (b, out) => { const go = b.sites.cl.st === 'carry'; out.copy(go ? b.spots.camp : b.spots.climbers); return go ? 1 : 0; },
  'summit-avalanche': (b, out) => { const a = b.sites.av; if (a.st === 'run') out.copy(a.pos).add(b.root.position); else out.copy(b.spots.avalanche); return 0; },
  'summit-cablecar': (b, out) => { const st = b.sites.cc.st, go = st === 'held' || st === 'free' || st === 'land'; out.copy(go ? b.spots.dock : b.spots.cableCar); return go ? 1 : 0; },
  'summit-forest': (b, out, head) => { if (b.sites.mT.alive) { out.copy(b.sites.mT.pos); return 0; } let best = Infinity, hit = -1; for (const p of b.sites.plots) { if (p.on) continue; const x = p.x + b.root.position.x, y = p.y + b.root.position.y, z = p.z + b.root.position.z, d = (x - head.x) ** 2 + (z - head.z) ** 2; if (d < best) { best = d; out.set(x, y, z); hit = 1; } } return hit; },
  'summit-stream': (b, out, head) => { let best = Infinity, hit = -1; for (const l of b.sites.dam.list) { if (l.out) continue; l.o.getWorldPosition(tmpV); const d = tmpV.distanceToSquared(head); if (d < best) { best = d; out.copy(tmpV); hit = 0; } } return hit; },
  'orbit-satellite': (b, out, head) => nearest(b, 'panel', out, head),
  'orbit-junk': (b, out, head) => nearest(b, 'junk', out, head),
  'orbit-astronaut': (b, out, head) => { let best = Infinity, hit = -1; for (const o of b.root.children) { if (o.name !== 'astronaut' || !o.visible) continue; o.getWorldPosition(tmpV); const d = tmpV.distanceToSquared(head); if (d < best) { best = d; out.copy(tmpV); hit = 0; } } return hit; },
  'orbit-hauler': (b, out, head, job) => { const M = job.boss(), g = M && M.g; if (g) { out.copy(g.position); out.y += 6; } else out.copy(b.miniBoss.center); return 0; }
};
const CLUE = ['clue1', 'clue2', 'clue3'];
class LevelJob {
  constructor(run, goal) {
    const d = run.src, sys = run.sys; this.run = run; this.goal = goal; run.allowRaid = true; this.b = sys.ctx.levels[d.world]; this.find = FIND[d.id]; this.at = new THREE.Vector3(); this.prev = new THREE.Vector3(); this.dir = new THREE.Vector3(0, 0, 1); this.phase = -2; this.dt = 0; this.t = 0; this.wait = -1;
    const S = this.b.spots, v = [d.at, d.from, d.siteSpot, d.needs && d.needs[0]].map(k => k && S[k]).find(Boolean); this.liveSpot = v && v.isVector3 ? v : null; if (v) this.at.copy(Array.isArray(v) ? v[0] : v);
    this.prev.copy(this.at); run.celebrateAt.copy(this.at).y += 3;
    const wr = sys.ctx.getRun();
    if (wr && d.raid && !(sys.ctx.raids.active && sys.ctx.raids.alive)) wr.startZone();
    if (wr && d.boss && !wr.ctx.miniBoss.active) { sys.ctx.raids.clear(); sys.ctx.raids.hideOrbs(); wr.bossDone = false; wr.startMiniBoss(); }
    this.seek(sys.ctx.rig.position);
  }
  boss() { const wr = this.run.sys.ctx.getRun(); return wr && wr.ctx.miniBoss; }
  onHit() { return true; }
  skipTo() { this.goal.done = true; }
  seek(head) {
    const d = this.run.src, sys = this.run.sys; let n = 0;
    try { if (this.find) n = this.find(this.b, this.at, head, this); else if (this.liveSpot) this.at.copy(this.liveSpot); } catch (e) { if (!this.warned) { this.warned = true; console.warn('mission marker', d.id, e); } }
    if (n === this.phase) return; this.phase = n;
    if (n < 0) { sys.goal = null; sys.marker.visible = false; return; }
    const pick = (a, one) => (a && a[n] !== undefined ? a[n] : one);
    sys.setGoal(this.at, pick(d.marks, d.mark || d.title), pick(d.backs, d.back ?? 14), d.lift ?? 4); sys.live = this.at; sys.dirty = true;
    sys.setTracker(WORLD_NAME[d.world].toUpperCase() + ' · MISSION', d.title, pick(d.lvs, d.lv), '');
  }
  hopSpot(g) { // things that move: land in front of them, on their way
    if (this.run.src.id === 'ocean-boat') { // always on the side of the hull where this leak is
      const p = g.clone().sub(this.b.spots.boat).setY(0); if (p.lengthSq() < 0.01) return null; p.normalize().multiplyScalar(11).add(g); p.y = g.y + 3; return p;
    }
    if (this.run.src.id !== 'metro-tram') return null;
    const p = g.clone().addScaledVector(this.dir, 21); p.y = g.y + 1.2; return p;
  }
  update(dt, t, head) {
    this.dt = dt;
    if (this.goal.done) { if (this.wait < 0) { this.wait = this.run.src.wait || 0; this.run.sys.goal = null; this.run.sys.live = null; this.run.sys.marker.visible = false; } this.wait -= dt; if (this.wait <= 0 && !this.run.won) { this.run.celebrateAt.copy(this.at).y += 3; this.run.sys.complete(); } return; }
    this.seek(head); _a.subVectors(this.at, this.prev); if (_a.lengthSq() > 0.25) { this.dir.copy(_a.setY(0)).normalize(); this.prev.copy(this.at); }
  }
}

// shared base for the spot missions: N things you aim at (gaze + pinch, any power, or fly close)
class Points {
  constructor(run, kind, n, mat) {
    this.run = run; this.items = [];
    this.im = new THREE.InstancedMesh(prop(kind), mat || propMaterial(), n); this.im.frustumCulled = false; run.mats.push(this.im.material); run.group.add(this.im);
  }
  item(pos, radius, hitFn) {
    const it = { i: this.items.length, pos: pos.clone(), alive: true, cd: 0, prox: proxy(radius, { mission: 'point' }) };
    it.prox.userData.item = it; it.prox.position.copy(pos); this.run.group.add(it.prox); this.run.gaze.push(it.prox);
    const self = this; it.pt = { pos: it.pos, alive: true, radius, hit(power, info) { if (!it.alive || it.cd > 0) return; it.cd = 0.3; hitFn.call(self, it, kindOf(power, info)); } };
    this.run.power.push(it.pt); this.items.push(it); return it;
  }
  drop(it) { it.alive = false; it.pt.alive = false; const g = this.run.gaze.indexOf(it.prox); if (g >= 0) this.run.gaze.splice(g, 1); this.run.dirty(); }
  put(i, pos, scale, ry = 0, rx = 0) { const dm = this.run.sys.confetti.dummy; dm.position.copy(pos); dm.rotation.set(rx, ry, 0); dm.scale.setScalar(Math.max(0.0001, scale)); dm.updateMatrix(); this.im.setMatrixAt(i, dm.matrix); this.im.instanceMatrix.needsUpdate = true; }
  onHit(h) { const it = h.userData.item; if (it && it.alive) { it.cd = 0; it.pt.hit(); } return true; }
  tick(dt) { for (const it of this.items) if (it.cd > 0) it.cd -= dt; }
  left() { let n = 0; for (const it of this.items) if (it.alive) n++; return n; }
  skipTo(n) { for (let i = 0; i < Math.min(n, this.items.length - 1); i++) { const it = this.items[i]; let k = 0; while (it.alive && k++ < 4) { it.cd = 0; it.pt.hit(); } } }
}
const ringPos = (c, i, n, r, y = 0) => new THREE.Vector3(c.x + Math.cos(i / n * TAU + 0.6) * r, c.y + y, c.z + Math.sin(i / n * TAU + 0.6) * r);

// DOUSE: smother a ring of flames
class Douse extends Points {
  constructor(run) {
    const d = run.def, n = byDiff(d.count); super(run, 'flame', n, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    const c = run.spot(d.at, d.atLocal);
    for (let i = 0; i < n; i++) this.item(ringPos(c, i, n, 3.5, 0.3 + (i % 3) * 0.9), 1.5, this.blast).heat = 2;
    this.smokeT = 0; run.sys.setGoal(c.clone(), 'Fire', 14, 4); run.celebrateAt.copy(c).y += 3; run.objective(`${n} flames`);
  }
  blast(it, kind) {
    it.heat -= kind === 'freeze' || kind === 'slime' ? 2 : 1; SFX.freeze(); const fx = getFx(); fx?.smoke?.(it.pos, { size: 1.2, life: 2, rise: 1.5 });
    if (it.heat > 0) return;
    this.drop(it); react('freeze', it.pos, 0.6); const n = this.left(); this.run.objective(n ? `${n} left` : 'Fire out!'); if (!n) this.run.sys.complete();
  }
  update(dt, t) {
    this.tick(dt); const fx = getFx(); this.smokeT -= dt; const puff = this.smokeT <= 0 && !settings.reduceEffects; if (puff) this.smokeT = 0.7;
    for (const it of this.items) {
      this.put(it.i, it.pos, it.alive ? (0.55 + it.heat * 0.4) * (1 + Math.sin(t * 7 + it.i * 2.1) * 0.12 + Math.sin(t * 11 + it.i) * 0.08) : 0, t * 2 + it.i);
      if (puff && it.alive && fx && fx.smoke) fx.smoke(it.pos, { size: 1, life: 2.5, rise: 2, dark: true });
    }
  }
}

// FIX: reconnect / freeze / repair glowing points (in order when d.order)
class Fix extends Points {
  constructor(run) {
    const d = run.def, n = byDiff(d.count); super(run, d.fixKind === 'freeze' ? (run.real ? 'fissure' : 'crack') : 'node', n);
    const c = run.spot(d.at, d.atLocal), r = d.spread || 4; this.cur = 0;
    for (let i = 0; i < n; i++) this.item(ringPos(c, i, n, r, d.fixKind === 'freeze' ? 0 : (i % 2) * 1.6), 1.4, this.seal);
    if (run.real && d.fixKind === 'freeze') { const b = run.sys.ctx.levels[d.world]; for (const it of this.items) { const y = b.groundAt(it.pos.x, it.pos.z, it.pos.y); if (Number.isFinite(y)) it.pos.y = y + 0.32; } }
    this.num = null; this.paint(); run.sys.setGoal(c.clone(), 'Repairs', 14, 4); run.celebrateAt.copy(c).y += 3; run.objective(`${n} to fix`);
  }
  paint() {
    for (const it of this.items) this.im.setColorAt(it.i, _c.setHex(!it.alive ? 0x5cff9a : this.run.def.order && it.i !== this.cur ? 0xff7a5c : 0xffd040));
    this.im.instanceColor.needsUpdate = true;
  }
  seal(it) {
    if (this.run.def.order && it.i !== this.cur) { bus.emit('toast', 'Fix the yellow one first'); return; }
    this.drop(it); this.cur++; this.paint(); SFX.freeze(); this.run.sys.confetti.burst(it.pos, 14, 0.6); react(this.run.def.fixKind || 'laser', it.pos, 0.8);
    const n = this.left(); this.run.objective(n ? `${n} left` : 'All fixed!'); if (!n) this.run.sys.complete();
  }
  update(dt, t) { this.tick(dt); for (const it of this.items) this.put(it.i, it.pos, 1.2 * (it.alive ? 1 + Math.sin(t * 2.4 + it.i) * 0.07 : 1), Math.sin(t * 0.5 + it.i) * 0.4); }
}

// COLLECT: scoop floating things and send each to the drop-off
class Collect extends Points {
  constructor(run) {
    const d = run.def, n = byDiff(d.count); super(run, d.item, n);
    const c = run.spot(d.at, d.atLocal); this.done = 0;
    this.dock = run.spot(d.to, d.toLocal) || c.clone().add(_a.set(12, 3, 0));
    for (let i = 0; i < n; i++) { const it = this.item(ringPos(c, i, n, 6 + (i % 3) * 2.5, (i % 2) * 0.8), 1.6, this.grab); it.base = it.pos.clone(); it.k = -1; }
    const pad = run.mesh(prop('haven')); pad.position.copy(this.dock); pad.scale.setScalar(0.6);
    run.sys.setGoal(c.clone(), 'Cleanup', 14, 4); run.celebrateAt.copy(this.dock).y += 2; run.objective(`0 / ${n}`);
  }
  grab(it) { this.drop(it); it.k = 0; it.from = it.pos.clone(); SFX.spark(); this.run.sys.confetti.burst(it.pos, 8, 0.4); }
  update(dt, t, head) {
    this.tick(dt);
    for (const it of this.items) {
      if (it.alive) { it.pos.copy(it.base); it.pos.y += Math.sin(t * 0.8 + it.i * 1.7) * 0.35; it.prox.position.copy(it.pos); if (it.pos.distanceToSquared(head) < 16) this.grab(it); this.put(it.i, it.pos, 1, t * 0.3 + it.i, Math.sin(t * 0.5 + it.i) * 0.2); }
      else if (it.k >= 0 && it.k < 1) {
        it.k = Math.min(1, it.k + dt * 0.6); const k = it.k * it.k * (3 - 2 * it.k); it.pos.lerpVectors(it.from, this.dock, k); it.pos.y += Math.sin(k * PI) * 5; this.put(it.i, it.pos, 1 - k * 0.6, k * 7, k * 5);
        if (it.k >= 1) { this.put(it.i, it.pos, 0); SFX.select(); this.done++; this.run.objective(`${this.done} / ${this.items.length}`); if (this.done === this.items.length) this.run.sys.complete(); }
      }
    }
  }
}

// HEIST: switch off the robot crew, then return every gold crate to the vault (they never escape: they loop back)
class Heist extends Points {
  constructor(run) {
    const d = run.def, n = byDiff(d.count); super(run, 'gold', n);
    this.vault = run.spot(d.from, d.fromLocal); this.exit = run.spot(d.to, d.toLocal) || this.vault.clone().lerp(run.anchor.pos, 0.45).setY(this.vault.y);
    this.bots = []; this.returned = 0;
    _f.subVectors(this.exit, this.vault).setY(0).normalize(); this.side = new THREE.Vector3(-_f.z, 0, _f.x);
    for (let i = 0; i < n; i++) {
      const mesh = run.mesh(prop('bot')); const it = this.item(this.vault, 1.3, this.zap);
      it.mesh = mesh; it.phase = i / n; it.off = false; it.lane = (i - (n - 1) / 2) * 1.6; it.sink = 0; this.bots.push(it);
    }
    this.speed = 1 / Math.max(14, this.vault.distanceTo(this.exit) / 1.6);
    run.sys.setGoal(this.vault.clone().lerp(this.exit, 0.5), 'Robot crew', 14, 4); run.celebrateAt.copy(this.vault).y += 3; run.objective(`0 / ${n} switched off`);
  }
  zap(it, kind) {
    if (it.off) { this.give(it); return; }
    it.off = true; SFX.freeze(); react(kind, _b.copy(it.pos), 1.1); this.run.sys.confetti.burst(it.pos, 10, 0.4);
    const n = this.bots.filter(b => b.off).length; this.run.objective(`${n} / ${this.bots.length} switched off`);
    if (n === this.bots.length) { this.run.setStep(1); this.run.objective(`${this.returned} / ${this.bots.length} crates back`); this.run.sys.setGoal(this.vault.clone(), 'Vault', 12, 3); }
  }
  give(it) { this.drop(it); it.k = 0; it.from = it.gold.clone(); SFX.spark(); }
  skipTo(n) { if (n >= 1) for (const b of this.bots) { b.cd = 0; if (!b.off) b.pt.hit(); } if (n >= 2) for (const b of this.bots) this.give(b); }
  update(dt, t) {
    this.tick(dt);
    for (const b of this.bots) {
      const m = b.mesh;
      if (!b.off) {
        b.phase = (b.phase + dt * this.speed) % 1; m.position.lerpVectors(this.vault, this.exit, b.phase).addScaledVector(this.side, b.lane);
        m.position.y += Math.abs(Math.sin(t * 5 + b.i)) * 0.05; m.rotation.set(0, Math.atan2(this.exit.x - this.vault.x, this.exit.z - this.vault.z), Math.sin(t * 5 + b.i) * 0.03);
        b.pos.copy(m.position).y += 1.3; b.gold = b.gold || new THREE.Vector3(); b.gold.copy(m.position).y += 2.9;
      } else {
        b.sink = Math.min(1, b.sink + dt * 1.5); m.rotation.x = b.sink * 0.5; // powered down: slumps forward
        if (b.alive) { _a.copy(m.position); _a.y += 0.5; _a.addScaledVector(this.side, 1.2); b.gold.lerp(_a, Math.min(1, dt * 4)); b.pos.copy(b.gold); }
        else if (b.k < 1) {
          b.k = Math.min(1, b.k + dt * 0.7); const k = b.k * b.k * (3 - 2 * b.k); b.gold.lerpVectors(b.from, this.vault, k); b.gold.y += Math.sin(k * PI) * 3;
          if (b.k >= 1) { this.returned++; SFX.container(); this.run.objective(`${this.returned} / ${this.bots.length} crates back`); if (this.returned === this.bots.length) this.run.sys.complete(); }
        }
      }
      b.prox.position.copy(b.pos);
      this.put(b.i, b.gold, b.alive || b.k < 1 ? 1 : 0, b.i);
    }
  }
}

// HALT: something heavy is rolling; push back until it stops (if it reaches the end it simply starts over)
class Halt extends Points {
  constructor(run) {
    const d = run.def, n = byDiff(d.count); super(run, d.model, 1);
    this.a = run.spot(d.from, d.fromLocal); this.b = run.spot(d.to, d.toLocal) || this.a.clone().add(_a.set(26, 0, 0));
    this.need = n; this.left_ = n; this.u = 0; this.dur = Math.max(30, this.a.distanceTo(this.b) / 2); this.spin = 0;
    this.it = this.item(this.a, 3.4, this.push);
    run.sys.setGoal(this.a.clone(), run.def.model === 'tram' ? 'Tram' : 'Incoming', 16, 5); run.celebrateAt.copy(this.a).y += 4; run.objective(`Push ${n} more`);
  }
  push(it, kind) {
    this.left_--; SFX.freeze(); react(kind === 'shot' ? 'impact' : kind, it.pos, 2); this.u = Math.max(0, this.u - 0.05);
    if (this.left_ > 0) { this.run.objective(`Push ${this.left_} more`); return; }
    this.drop(it); this.run.objective('Stopped!'); this.run.celebrateAt.copy(it.pos).y += 3; this.run.sys.complete();
  }
  skipTo(n) { for (let i = 0; i < Math.min(n, this.need - 1); i++) { this.it.cd = 0; this.it.pt.hit(); } }
  update(dt) {
    this.tick(dt);
    const v = this.left_ / this.need; this.u += dt / this.dur * v; this.spin += dt * 2.4 * v;
    if (this.u >= 1) { this.u = 0; bus.emit('toast', 'It rolled around again. Keep pushing!'); }
    this.it.pos.lerpVectors(this.a, this.b, this.u); this.it.prox.position.copy(this.it.pos);
    const tram = this.run.def.model === 'tram';
    this.put(0, this.it.pos, 1, tram ? Math.atan2(this.b.x - this.a.x, this.b.z - this.a.z) : this.spin * 0.4, tram ? 0 : this.spin);
    if (this.run.sys.goal && v > 0) this.run.sys.goal.copy(this.it.pos);
  }
}

// CLUES: study three clues, then choose the explanation that fits all of them (a wrong pick teaches, never fails)
class Clues extends Points {
  constructor(run) {
    super(run, 'magnifier', 3); const d = run.def; this.found = 0; this.choices = [];
    for (let i = 0; i < 3; i++) this.item(run.spot('clue' + (i + 1)), 1.5, this.study);
    this.goalNext(); run.celebrateAt.copy(this.items[2].pos).y += 3; run.objective('0 / 3 clues');
  }
  goalNext() { const it = this.items.find(x => x.alive); if (it) this.run.sys.setGoal(it.pos.clone(), 'Clue', 8, 1.5); }
  study(it) {
    this.drop(it); this.found++; SFX.select(); this.run.sys.confetti.burst(it.pos, 8, 0.4); this.run.sys.ctx.say(this.run.def.clues[it.i], 'Odessa', 8);
    this.run.objective(`${this.found} / 3 clues`);
    if (this.found < 3) this.goalNext(); else this.ask();
  }
  ask() {
    const run = this.run, sys = run.sys, rig = sys.ctx.rig, cam = sys.ctx.camera; run.setStep(1); run.objective('Choose');
    sys.goal = null; sys.marker.visible = false;
    cam.getWorldDirection(_f); _f.y = 0; _f.normalize(); _r.set(-_f.z, 0, _f.x); cam.getWorldPosition(_a);
    run.def.suspects.forEach((s, i) => {
      const pos = _a.clone().addScaledVector(_f, 5).addScaledVector(_r, (i - 1) * 2.7); pos.y -= 0.3;
      const sign = run.sign(s.label, pos, '#5b6cff'); const pr = proxy(0.95, { mission: 'suspect', pick: i }); pr.position.copy(pos); run.group.add(pr); run.gaze.push(pr);
      this.choices.push({ sign, pr });
    });
    run.dirty();
  }
  onHit(h) {
    const u = h.userData; if (u.item) return super.onHit(h);
    if (u.pick === undefined || this.run.won) return true;
    const s = this.run.def.suspects[u.pick], c = this.choices[u.pick];
    this.run.sys.ctx.say(s.why, 'Odessa', 8);
    if (u.pick === this.run.def.answer) this.run.sys.complete();
    else { c.sign.visible = false; const g = this.run.gaze.indexOf(c.pr); if (g >= 0) this.run.gaze.splice(g, 1); this.run.dirty(); SFX.select(); }
    return true;
  }
  skipTo(n) { if (n >= 1) for (const it of this.items) { it.cd = 0; if (it.alive) it.pt.hit(); } if (n >= 2) this.onHit({ userData: { pick: this.run.def.answer } }); }
  update(dt, t) { this.tick(dt); for (const it of this.items) this.put(it.i, it.pos, it.alive ? 1 + Math.sin(t * 2 + it.i) * 0.08 : 0, Math.sin(t * 0.8 + it.i) * 0.6); }
}

const HANDLERS = { rescue: Rescue, catch: Catch, escort: Escort, calm: Calm, repair: Repair, find: Find, relay: Relay, race: Relay, douse: Douse, fix: Fix, collect: Collect, heist: Heist, halt: Halt, clues: Clues };
