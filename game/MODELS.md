# Making models for LAST POST

Models are written as small programs in `models/*.mjs` and saved by `tools/kit.mjs` into `assets/models/*.json`. No downloads, no other programs. Read `STYLE.md` first: it decides what things look like.

    cd game
    node models/infected.mjs                       makes assets/models/infected.json
    node tools/look.mjs shots.mjs outFolder        makes pictures in the real light of the game (all files in assets/models)
    MODELS_DIR=other/folder node tools/look.mjs shots.mjs outFolder [file names]
    node models/town.mjs other/folder hill_farm    one model of the town into a folder of your own, to try things out
    node models/base.mjs other/folder ^armoury     the same for the base, with a pattern

`models/example.mjs` is a complete example with a man, three movements and a barricade. Its result is the lowest level we accept, not the goal.

## Space

Metres. y is up, the ground is y = 0. **Everything faces +z, and its own left side is +x** (so a right hand is on -x). Figures stand with the middle of the hips over x = 0, z = 0. Things stand with the middle of their footprint on 0, 0 and must not leave the footprint by more than 10 cm.

## Figures: `figure(rig)`

Soft shapes melt together, so there are no gaps at the joints. All shapes are given in the bind pose (arms a bit out, legs a bit apart). Take the places from `rig.at.<bone>` (for example `rig.at.foreL` is the left elbow, `rig.at.handL` the left wrist, `rig.at.shinL` the knee, `rig.at.footL` the ankle), `rig.dir('foreL')` is the direction down that limb, `rig.bindRot('handL')` its rotation (use `rot(m, v)`).

| Shape | |
|---|---|
| `slab(a, b, { w, dp, mw, md, r, cut, front })` | the main tool: a carved limb or trunk from a to b. `w` width and `dp` depth, one number or [start, end], `mw` / `md` in the middle, `r` rounding, `cut` 0 to 1 how much the long edges are cut off (0.5 to 0.7 looks carved) |
| `block(centre, [w, h, d], { r, rot, top: [sx, sz], cut })` | head, boots, hats, pockets, bags |
| `capsule(a, b, ra, rb)`, `ball(c, r or [rx, ry, rz])`, `ring(c, axis, R, r)` | fingers, eyes, collars, straps |

- `f.add(shape, { mat, bone, k })`: `k` = how softly it melts in (0.03 to 0.05 for the body, 0.005 to 0.015 for small parts, 0 for a hard seam such as a belt or a jacket edge).
- `f.cut(shape, { mat, k })`: takes away: eye sockets, mouth, a torn hole. `mat` colours the cut.
- `f.paint(shape, { mat, tone, only: ['top'] })`: changes only the material or the brightness inside a shape.
- `f.mesh({ step: 0.0105, tris: [3200, 900, 280, 90], facet: 0.5 })`: four versions for four distances.
- Cloth looks like cloth when it is its own piece: a jacket front is two extra slabs that stand 1 to 2 cm off the shirt with `k: 0` to 0.01, a sleeve ends in a wider cuff, trousers sit over the boot. Painted-on clothes look cheap.
- Materials: `skin` `top` `legs` `hair` `shoes` `flesh` `eyes` `metal` `extra` `extra2` `bone` `dark` `skin2` `strap` `under` `spare`. Colours come from `looks`, a list of variants of the same body: `{ skin: '#8E9A86', top: 'DENIM', eyes: ['SIGNAL', 0.55] }` (the second value is glow). More looks cost nothing, so give each body 6 to 10.
- When a limb is shot off, the game hides its bones and closes the hole with the material `flesh`. You do not have to do anything for that.

## Bones and movement

`personRig({ arm, leg, shoulder, hip, spine, bones })` gives: hips, spine, chest, neck, head, jaw, armL, foreL, handL, armR, foreR, handR, legL, shinL, footL, legR, shinR, footR. Extra bones: `bones: [['gun', 'handR', [0, -0.08, 0]]]`. At most 28 bones: what is in the hand is hidden by a bit mask in a float. Other bodies: `makeRig([...])`.

`rig.clip('run', { dur: 0.58, loop: true, pose(t, P) { ... } })`, t from 0 to 1. Angles in radians, all zero = standing straight with arms hanging down.

- `x` positive: trunk and head bend forward, arm and leg swing **back**, knee bends (`shinL.x` 0 to 2.3). An elbow bends with **negative** `x` (`foreL.x` 0 to -2.4).
- `y` turns to its own left, `z` positive moves the lower end of a limb toward +x (left arm out = positive, right arm out = negative).
- `P.hips.px, py, pz` moves the whole body. A walking or running clip stays in place, the game moves the figure.
- `P.reach('legL', 'shinL', 'footL', [x, y, z], [0, 0, 1])` puts the ankle at a point, with the knee pointing to the last value (arms: `P.reach('armR', 'foreR', 'handR', point, [0, -1, -0.3])`). Set the hips and the trunk first. `P.where('chest').t` tells where a bone is now.
- `wave(t, [[0, a], [0.25, b], ...])` for things that go round, `curve(t, [[0, a], [1, b]])` for things that happen once.
- Good movement: feet on the ground stay on the ground and do not slide in their clip, weight goes down before it goes up, chest and hips turn against each other, the head arrives last, left and right are never exact mirrors, and a loop has no jump.

## Things: `thing()`

`box([w, h, d], { at, rot, color, bevel, top, cells, glow, edge })`, `prism(outline, depth, {...})`, `lathe(profile, sides, { bands, smooth })`, `tube(points, radius, sides)`, `tris(list)`, `add(otherThing, { at, rot, scale, mirror })`, `tint(fn)`, then `mesh({ lods: 3, ground: true })`.

- Bevels catch the light and get a lighter edge by themselves. Use 1 to 2 cm on hand-sized parts, 3 to 6 cm on big ones.
- Faces longer than 2 m need `cells` (0.5 to 1), so that the baked shading has places to live.
- Colours: ink names from STYLE.md or `'#rrggbb'`, mixed with `blend(a, b, t)`, `lighter(c, k)`, `darker(c, k)`. Give neighbouring planks slightly different ones.
- `glow` 0 to 1 is for lamps and lit windows only.
- Small pieces disappear with distance by themselves. `keep: true` holds on to a piece that matters.
- Extra facts for the game go into `meta`: `{ ...t.mesh(), meta: { muzzle: [0, 0.1, 0.4] } }`.

## Buildings, and the nine places of the town

What blocks people comes from the mesh itself: everything between 0.35 and 1.75 m above the ground. So walls are closed, a door nobody can use is shut, nothing thin sticks out at chest height, and a way through is either at least 1.2 m wide (the gate of a yard 2 m) or clearly closed.

The nine places in `SITES` (`src/data.ts`) are seen by torch from 3 m, by day from 50 m, and on the picture of the whole town from 170 m above. So each of them has one idea and a roof that says what it is. Helpers for this are in `models/town.mjs`:

- `word(f, 'SHOP', { h, s, put: lying(x, y, z, yaw) })` paints a word on a flat roof so that it stands upright on that picture. On a round or sloping roof give `word` a `bent(f, map)` instead of `f`, as `garage_hall` does. `yaw` is the one in `SITES`: whoever turns a place there has to turn its word too. Letters from 2 m up with strokes from 0.35 m can be read, and the paint has to lie at least 2 cm above the roof, or it flickers from up there.
- `deck` = flat roof behind a low wall, `floorOf` = floor of a yard, `lighterOf(thing)` = a car or a tractor that is only one part of a place, with fewer triangles.
- Try each place in the game as well: a word that is right in the model can be hidden by its own chimney from the south.

## Budgets (triangles near / middle / far)

Infected and people 3,000 / 900 / 280 / 90. Special infected up to 5,000. Weapons in the hands up to 6,000 together. A 1 m wall piece up to 500. A building or vehicle up to 3,500, one of the nine places up to 4,700 (each stands once in a town). Small things up to 400. Each file at most about 4 MB; `town` (8.1) and `base` (6.1) are over it, so new models for them have to be worth it.

## Pictures

A shots file is `export default [ {...}, ... ]`. Each picture: `name, w, h, hour` (12 = noon, 18.5 = sunset, 23 = night), `eye, at, fov, torch: true`, `chars: [{ m, clip, t, x, z, y, yaw, look, hide: ['head'], scale }]`, `props: [{ m, x, z, y, yaw, scale, tint, ghost }]`, `lights: [{ x, y, z, r, color: 'LAMP', k: 3, dir, outer, inner, beam }]`, `guns: [{ m, at: [left, up, forward], fov: 54 }]`. Shortcuts: `turn: { m, n: 6 }` shows a figure from all sides (`turn: { prop: true, m, n: 6, gap: 4 }` for things), `sheet: { m, clips: ['run', 'die'], frames: 8, yaw: 90 }` shows movements as rows of poses, `crowd: { models: [...], n: 400, r: 25, z: -25, clips: ['run'] }`, `measure: true` measures time.

Look at every picture yourself: near, far, from above (this is how the day looks), at noon, at night with `torch`, and in a crowd. Then make it better. Do that several times.
