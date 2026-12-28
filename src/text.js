// Every word the player reads.
import { CAPITALS } from './core.js';
const N = '', C = 'cutter', F = 'finn', M = 'meryem', A = 'admiral';
export const WHO = { cutter: 'Cutter, first mate', finn: 'Old Finn, harbourmaster', meryem: 'Captain Meryem', admiral: 'The Drowned Admiral' };
// dialogue id -> lines: [who, sound file, text]
export const DLG = {
  intro: [[N, 'intro', "They say the sea forgets. It doesn't. Three nights ago, the Black Tide rose out of a calm sea, and took Captain Meryem, her ship, and every soul aboard. Every soul... but yours. You've a half-drowned sloop, five hungry hands, and the wind. It'll have to do."], [C, 'intro2', "Captain! There's wreckage all around us. Haul in whatever floats. We'll be needing every plank of it."]],
  late: [[C, 'late', "Welcome aboard, Captain. There's a crew already carving up this sea. Find them... or fight them. Your choice."]],
  s1: [[C, 's1', "That'll keep her afloat. Now we need water and timber. Put in close to any island, drop the sails, and I'll send a boat ashore."]],
  s2: [[C, 's2', "Good. The barrels are full. Make for Port Hope. There's a harbourmaster there who owes the old captain a favour. A big one."]],
  s3: [[F, 's3', "Well now. I know those sails. So Meryem's gone, and you've come to me with empty pockets. Bolt some iron to that hull, then go and take yourself a prize. Come back with powder on your hands, and I'll tell you what she was chasing."]],
  s4: [[C, 's4', "Ha! She's ours! That's how it's done! Back to Port Hope, Captain. Let's hear what the old man has to say."]],
  s5: [[F, 's5', "She was hunting the Tide Compass. Broken in four, it was, and each shard sunk in waters somebody else rules. Mist. Fire. Ice. And the deep. You'll not sneak in, friend. You'll have to take those borders... one war at a time."]],
  s6: [[N, 's6', "Four shards, and the needle wakes. It doesn't point north. It points down. At the centre of the chart, the sea has opened... like a mouth."]],
  s7: [[A, 's7', 'The tide... is yours now. Break the compass, and we sleep. Keep it... and we sail for you.']],
  border: [[C, 'border', "Their colours are down! These waters are ours now, Captain. But borders don't hold themselves. Fit her out again, and keep your powder dry. They'll want this back."]],
  shard_mist: [[M, 'shard_mist', "You found me... or a piece of me. I didn't drown. The Tide keeps us. All of us. Don't stop now."]],
  shard_fire: [[M, 'shard_fire', "The fire couldn't keep it. Good. He was a cruel man, and he was afraid. Ask yourself... what of?"]],
  shard_ice: [[M, 'shard_ice', 'So cold, down here. The compass is remembering the way. And so am I.']],
  shard_deep: [[M, 'shard_deep', 'The old thing in the deep is gone. It was never guarding the shard, Captain. It was guarding you... from what comes next.']],
  final: [[A, 'final', 'Another captain. Another little flag. I have ten thousand beneath me... and there is always room for one more crew.']],
  final1: [[A, 'final1', 'Rise. RISE! And show them how the drowned keep their watch!']],
  final2: [[A, 'final2', 'You want her back? Then come DOWN and GET her!']],
  end_break: [[M, 'end_break', 'Listen. Nothing. Just water. We can rest now. Take care of my sea, Captain.']],
  end_keep: [[N, 'end_keep', 'So... you kept it. And on quiet nights, when your lanterns burn, a second fleet sails beneath yours... and waits for your word.']],
  reborn: [[N, 'reborn', "The sea spat you back. It does that... with the ones it isn't finished with."]],
};
export const FACN = ['Your crew', 'Merchants', 'Navy', 'Pirates', 'The Drowned'];
export const SHIPN = ['Sloop', 'Brig', 'Frigate', 'Galleon', 'Fort', 'Corsair', 'Man of war', 'Turtle ship', 'Steam frigate', 'Leviathan'];
export const SHIPD = ['Quick and small. Turns inside anything.', 'Two masts, eight guns, room to breathe.', 'A warship. Ten guns and a long reach.', 'A floating fortress. Slow to turn, terrible to face.', '', 'Long, lean and shameless. The fastest thing on this sea.', 'Eight guns a side. Admirals change course for her.', 'An iron shell with spikes, and a dragon that breathes fire.', 'Paddle wheels and a boiler. She does not care where the wind blows.', 'Built from the bones of the thing that ate her last captain.'];
export const BIO = ['The Trade Isles', 'The White Reach', 'The Cinder Sea', 'The Mist', 'The Deep'];
export const MOD = {
  cannon: ['Cannon', 'One more gun in the broadside.'], heavy: ['Heavy gun', 'Hits almost twice as hard. Shorter reach, slower to load.'], armor: ['Iron plating', 'Shields that part of the side.'], mast: ['Mast', 'Speed. Big hulls need more than one.'], hold: ['Cargo hold', 'Carry 40% more of everything.'],
  quarters: ['Crew quarters', 'More hands aboard.'], mortar: ['Mortar', 'Lobs a shell on any side. Right click.'], workshop: ["Carpenter's shop", 'Repairs her slowly when no one is shooting.'], chaser: ['Chase gun', 'Fires straight ahead or behind.'], ram: ['Iron ram', 'Drive the bow into them.'],
  dragon: ["Dragon's head", 'Breathes fire over whatever is close ahead.'], rockets: ['Rocket rack', 'Six rockets at once. Loud, wild and wide. Right click.'], engine: ['Steam engine', 'Paddle wheels. Full speed in any wind, even without sails.'],
};
export const MONN = ['Kraken', 'Sea serpent', 'Great shark', 'Whale'];
export const cap = (i) => (i === -1 ? 'The Maelstrom' : CAPITALS[i]?.name || '');
export const EVT = { // what is it, what do I do
  salvage: ['Salvage rush', 'Sail over the floating chests. Most chests wins.'], race: ['Race', 'Through every gate in order. First home wins.'], hoard: ['Treasure ship', 'Sink her before she gets away. More damage, more gold.'],
  beast: ['Monster hunt', 'Kill it together. More damage, more gold.'], crown: ['The Drowned Crown', 'Grab it and keep it for 90 seconds. Anyone may attack whoever wears it.'],
};
export const PERKN = { guns: ['Gun drill', 'Reload 9% faster'], eye: ['Keen eye', 'Guns reach 8% further'], helm: ['Steady hand', 'Turn 8% faster'], wind: ['Second wind', 'Bursts of speed last 25% longer'], hands: ['Good bosun', 'Repairs 35% faster, 10% more hold'], purse: ['Silver tongue', '20% more gold from everything'] };
export const TUNEN = { hull: ['Oak planking', '14% more hull'], iron: ['Heavier shot', '10% more damage'], sails: ['Fine canvas', '4.5% more speed'], rudder: ['Deep rudder', '8% faster turning'] };
export const SKINN = ['Old oak', 'Black tide', 'Deep blue', 'Red lady', 'Green isle', 'White lady', 'Midnight gold', '', 'Beast bones', 'The Drowned', 'Ironclad', 'Golden sun'];
export const STARTN = [['Rover', 'Four guns and a hold. Good at everything.'], ['Fighter', 'Six guns and spare shot, but no hold and little gold.'], ['Runner', 'Two masts and a chase gun. Hard to catch, light in a fight.'], ['Trader', 'Two holds and goods to sell. Rich early, easy prey.']];
export const LMN = { lighthouse: 'the lighthouse', wreck: 'the wreck', temple: 'the drowned temple', arch: 'the stone arch', fort: 'the broken fort' };
export const WORKN = { dock: ['Dock', 'Mends your ship and fills her water when she lies here'], house: ['House', 'Pays rent in gold'], farm: ['Farm', 'Grows food for the store'], store: ['Storehouse', 'Makes room for 120 more of everything'], tower: ['Cannon tower', 'Shoots at your enemies near the island'] };
export const RICHN = { wood: 'timber', stone: 'stone', food: 'fruit and game', gold: 'gold' };
export const SITE = { far: 'Too far from the island', shore: 'A dock must stand at the shore', wet: 'The ground is too low here', steep: 'The ground is too steep here', full: 'Something is in the way', man: 'Someone is standing there' };
export const TOAST = {
  ...Object.fromEntries(Object.entries(SITE).map(([k, t]) => ['site_' + k, () => t])), nostone: () => 'Not enough stone', wet: () => 'Walk up to dry ground first', maxisles: (a) => `You hold ${a.n} islands already. That is all one captain can rule.`, manybuilt: () => 'This island is full', shipback: () => 'Your ship is back at the island',
  toofar: (a) => `Get closer to ${a.n} first`, crewfirst: (a) => `${a.n} has friends aboard. They go back first.`, askedjoin: (a) => `Asked ${a.n} for permission to come aboard`, askedbring: (a) => `Invited ${a.n} aboard`, askedduel: (a) => `Challenged ${a.n}`, refusedyou: (a) => `${a.n} said no`, noanswer: (a) => `No answer from ${a.n}`,
  alongside: (a) => `${a.n} comes alongside ${a.c}`, return: (a) => `${a.n}'s ship comes to fetch them`, parted: () => 'The ships drift apart again', cannot: () => 'Could not get alongside. Try again in open water.',
  duel: (a) => `${a.n} and ${a.c} fight a duel`, duelwon: (a) => `${a.n} beat ${a.c} in a duel`, dueldraw: () => 'The duel ends without a winner', level: (a) => `${a.n} is now level ${a.l}`, prizewon: (a) => `Your share: ${a.g} gold, ${a.f} fame`,
  crowned: (a) => `${a.n} wears the Drowned Crown`, crownfell: () => 'The crown is in the water again', hunted: () => 'Raiders want your crown', finish: (a) => `${a.n} comes in ${['first', 'second', 'third'][a.i - 1] || `number ${a.i}`}`,
  joined: (a) => `${a.n} is on the water`, left: (a) => `${a.n} left the sea`, crewed: (a) => `${a.n} joined ${a.c}'s ship`, noshot: () => 'No shot left', broke: (a) => `${MOD[a.m]?.[0]} knocked out`, lost: (a) => `${a.n} went down`, nowood: () => 'Not enough wood',
  thirst: () => 'A sailor died of thirst', hunger: () => 'A sailor starved', 'rep-1': (a) => `${FACN[a.f]} now hunt you`, rep0: (a) => `${FACN[a.f]} will leave you be`, rep1: (a) => `${FACN[a.f]} call you a friend`, war: (a) => `War for ${cap(a.c)}`, lull: () => 'The wave is broken. Refit now, you have 40 seconds.',
  warlost: (a) => `You left the battle. ${cap(a.c)} holds.`, warwon: (a) => `${cap(a.c)} is yours`, raid: (a) => `${FACN[a.f]} are raiding ${cap(a.c)}. Sail there to defend it.`, raidwon: (a) => `Raid beaten back at ${cap(a.c)}`, raidheld: (a) => `The fort at ${cap(a.c)} held without you`, raidlost: (a) => `${cap(a.c)} was taken back`,
  fought: (a) => `${a.n} of your crew fell taking her`, noprize: () => 'You need 4 crew and a free place in the fleet (3 at most)', prize: (a) => `${a.n} sails with you now`, hired: (a) => `${a.n} joins your fleet`, poor: () => 'Not enough gold', thanks: (a) => `${a.n} will remember that`, empty: () => 'They have nothing for you', refused: (a) => `${a.n} runs out the guns`,
  quest: (a) => `Contract paid: ${a.g} gold`, income: (a) => `Your ports pay ${a.g} gold`, nofit: () => 'Stop the ship and lose your enemies first',
};
export const LOOT = { food: 'food', water: 'water', wood: 'wood', shot: 'shot', gold: 'gold', goods: 'goods' };
export const BARK = { fire: 'FIRE!', broadside: 'Give them the broadside!', hit: "She's hit! Good shooting!", sinking: "She's going down!", yield: "They're striking their colours!", taking: "We're hit! We're taking on water!", hull: "She's breaking up! Repairs, now!", enemy: 'Enemy sail! To the guns!', under: "Something's moving, under us.", kraken: 'KRAKEN! Hard over!', serpent: 'Serpent off the bow!', storm: 'Storm coming. Hold on to something.', land: 'Land ho!', water: "We're low on water, Captain.", food: "The food's running out.", shot: 'Powder and shot are nearly gone.', fish: 'Fish! Bring her alongside.', border: "This border's theirs. Let's change that.", wave: 'Here they come! Next wave!', breather: "That's bought us a breather. Refit her, quick!", raid: "Captain! They're raiding our waters!", lostborder: "We've lost that border, Captain.", gold: "Gold! That'll do nicely.", map: 'A map! X marks the spot, they say.', man: 'Man in the water! Pull him in!', wheel: 'Take the wheel, friend.' };
