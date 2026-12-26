# LAST POST: one look for everything

(working title)

**In one line:** a 1970s civil-defence poster that came to life and got dirty.

Every model, screen, sound and word follows this page. If something does not fit it, change the thing, not the page.

## The world

A small northern town, cold autumn, early 1980s. No phones, no flat screens, nothing futuristic. Petrol stations, buses, brick houses, telephone boxes, orange street lamps. The authorities left. You run Post 7, a petrol station at a crossroads.

**Day** feels calm and hands-on, like moving pieces on a table. **Night** is loud, close and fast, and then suddenly quiet.

The rocket of act three is the one big exception, and it looks the way the seventies thought of it: white steel, rivets, a red tower beside it, switches and lamps, no screens.

## Colour: eight inks, and three of them mean something

| Ink | Hex | Used for |
|---|---|---|
| INK | `#12161C` | shadows, outlines, text |
| NIGHT | `#1C313D` | night sky and far shapes |
| MIST | `#4F7C84` | night fog, moonlight |
| BONE | `#E8DCC0` | paper, UI, pale highlights, day haze |
| **SIGNAL** red | `#D63B26` | **danger only:** infected eyes, blood, alarms, damage |
| **LAMP** amber | `#F4A62A` | **ours:** lamps, windows, muzzle flash, the thing you selected |
| **MOSS** green | `#6F7F4B` | **life:** food, healing, plants |
| RUST | `#8C4A2F` | brick, rust, old paint |

Quiet mixes for materials: DENIM `#3F5872`, CLAY `#B08A63`, WOOD `#8A6240`, ASPHALT `#3A3F42`, CONCRETE `#9A9787`, STEEL `#6C7679`, OLIVE `#5B5F3E`, WOOL `#7A6A58`. Skin of the living is warm (`#C08A66`, `#8B5A3C`, `#E0B08C`). Skin of the infected is cold grey-green to grey-violet (`#8E9A86`, `#7C8480`, `#9A8F94`).

Never use red or amber as decoration. A red coat on a survivor is wrong, because red means danger. Clothes stay in DENIM, OLIVE, WOOL, RUST-brown, BONE and grey.

## Shapes

- **Carved, not inflated.** Big clear planes with bevelled edges, as if cut from wood with a knife. No balls, no balloons, no noodles.
- **Chunky.** Heads, hands and boots about 15% bigger than real. Nothing thinner than 3 cm. A figure must be readable as a silhouette from 40 m, from above, and in fog.
- **One story per model.** A bus driver's cap, a torn dressing gown, one missing shoe. One clear idea instead of ten small ones.
- **Wear.** Edges are a bit lighter, corners near the ground a bit darker and dirtier. Repairs are visible: mismatched planks, patches, rope.
- **Level of detail is the same everywhere.** A gun in your hands may have more planes than a house, but never photo-like detail beside a plain box.

## Light

- Three tones: light, middle, shadow, with a soft step between them. Shadows are tinted blue-green, never grey or pure black.
- Night: cold MIST fog in flat layers, far houses are plain silhouettes. Anything warm is ours. Figures get a thin pale rim so the crowd reads against the dark. Infected eyes are small red points.
- Day: low sun, long soft shadows, and the edge of the world fades into BONE like unprinted paper.
- Thin ink lines on near edges, none far away. Paper grain over the whole picture. Glow only on lamps, flashes, fire and eyes.

## The infected

They were the townspeople. They sprint, stumble, climb over each other and never pose. Arms reach, heads push forward, mouths hang open. No spikes, no monsters from space. Armour only on those who wore it when they were alive.

| Name | Idea | Silhouette |
|---|---|---|
| Infected | townspeople in torn everyday clothes | lean, leaning forward, reaching |
| **Crier** | stands still and screams the crowd to your position | very thin, long neck, head thrown back, nightgown |
| **Vaulter** | jumps your walls and pins one person | low, on all fours, long arms, track suit |
| **Gasser** | swollen, bursts into gas that eats wood | wide as a barrel, tiny head, tight butcher's apron |
| **Wrecker** | breaks walls and throws people around | twice as wide, one huge arm, torn road-worker overalls |
| **Fast one** | a runner who never stopped: quick, weak, bites hard | thin, bare arms and legs, vest and shorts |
| **Armoured one** | the riot police: slow, bullets ring on the helmet | helmet, half a visor, thick vest and knee pads, legs free |
| **Rammer** | runs through a wall and then stumbles | one shoulder as big as the head and chest together, striped rugby shirt, shorts |
| **Spitter** | coughs, then hits from far whoever stands still | long yellow raincoat, throat swollen like a sack |
| **Clogger** | throws tar on a sentry gun | dungarees, flat cap, arms black to the elbow, a bucket |

## Our people

Warm skin, practical layers, rolled sleeves, boots, wool hats, satchels. Tired but upright. They hold their weapons properly.

## Things we build

Made from what a petrol station and a small town have: planks, doors, road signs, tyres, corrugated steel, sandbags, oil drums, shopping trolleys. Lamps glow amber. Every building has one thing on top that names it from above: a red cross painted on a sheet is not allowed (red is danger), so the clinic has a white sheet with a MOSS cross.

## Screens

- **Day: printed forms.** BONE paper cards with INK rules, hard corners, small perforations, file tabs, rubber stamps set at a slight angle. Amber marks what you selected. Red only for "not enough", wounded, danger. Hazard stripes (amber and ink) only for warnings.
- **Night: no paper.** Only BONE numbers and marks straight on the picture, small, in the lower corners. Red for danger. The middle of the picture stays free. A countdown that ends something for the player is the only big thing: on top, with what happens at zero in four words, and never the only warning. A sign shows where to go.
- Type: `Bahnschrift` (the DIN road-sign letters that come with Windows), condensed and bold for titles and numbers, normal width for text. Fallbacks: `"DIN Condensed", "Arial Narrow", sans-serif`. Never smaller than 14 px at 1080p. Titles and stamps may be capitals, sentences are not.
- Icons: solid ink pictograms like road signs, drawn as SVG on a 24 px grid. No emoji. No gradients, no glows, no round pills, no glass.
- **The small card** (`uiTip`): paper, a dark square with the icon, rows of icons with a number, at most one short sentence. It comes after 120 ms beside what the mouse is over, never on it, and is gone while something is dragged, with a tool, under an open sheet and at night. What the card says the big sheet does not say again. Without a mouse there is no card, so the sheets keep those texts there (`.ui-ontap`).
- What comes into the stores flies up where it came from: amber, icon and number (`.ui-flyup`).
- How far a big thing is, like the rocket, is one drawing that fills up. A part is an icon with a button, and a tick when it is there. No sentences.
- The loading screen has the logo and a bar and no words. Words come only when something is wrong. Then they say what happened and what to do.
- Motion: 120 to 180 ms, things slide like cards on a table, stamps land with a small overshoot.

## Places and trips

For everybody who builds a new place for the story (`src/places.ts`, `src/launch.ts`) or a new trip (`src/quests.ts`).

- A place may have `live(R, now)`. It draws what moves or shines there by itself, by day, at night, on trips and in films. `now.dark` goes from 0 by day to 1 at night, `now.part(id)` says how far a job of the trip is, at the base 1 for what the rocket has on board, `now.steam` is one puff of vapour. It keeps nothing that matters: a friend who comes later has to see the same.
- Walls only count as closed if they meet within 29 m of the middle (cells 99 to 157). A block further out leaves "1 gap in the wall" for ever.
- A job of a trip can have `fast` (another job makes this machine run twice as fast), `till` (nobody needs it any more after that job), `waves` (holding the button is as loud as a machine), `sign` (its sign is there from the start) and `high` (it lies on a table). A mark `look_` with the name of the part turns the first look there.
- Half of the maps are mirrored. A fixed text never says left, right, east or west.
- `PARTS=switch:1,crane:0.6 node tools/look-place.mjs launch` shows a place as it is during a trip.

## Feel

- Every shot: a hard kick, an amber flash that lights the street, a real recorded bang, a shell case. Every hit: the body jerks. Every kill: the body is thrown the way the bullet went and stays on the ground until morning.
- Walls shake and lose planks when they are hit. A wall that breaks is heard everywhere.
- The horde announces itself: many throats at once, from the side it comes from. Then you feel it in the ground, then you see it. Nothing of ours calls them, so there is no siren.
- After a wave: wind, one dog, dripping water. The quiet is part of the game.

## Sound

Real recordings first. What the computer makes stands in `audio/CREDITS.md`: the sounds of act two, the gate that shuts and opens a night, the rocket, and the voices. Close sounds are dry and short, far sounds are dull. Our own messages come through a small radio speaker. Our people say what they see in a few words, near ones through the air, far ones over the radio, and nobody talks for the sake of talking (`src/lines.ts`). Music is played by real instruments, low and slow, and by day it comes out of an old radio in the post.

## Words

Short and calm, like a radio operator. "North wall is down." "Horde from the east." "Post 7 holds." No jokes, no exclamation marks, no lore dumps.
