// What the story tells between its parts: the cards, the map of the roads, the sheet of the ship and the last poster. Only words and numbers, storyui.ts draws them.
import type { GameState, Person, StopId } from './types.ts';
import type { ShipView, StoryChapter, StoryEnd, StoryRoutes } from './storyui.ts';
import { HURT_LIMIT, ROLES } from './data.ts';
import { PART_NAMES, SHIP_CAP, SHIP_PARTS, shipDone, shipHelpers, shipHours, shipLead, shipRate, shipStage, shipStill } from './ship.ts';
import { fetchWhy, helisFor, partText, STOP_NAMES, teamMost } from './story.ts';

const KIT_NAMES = { engineer: 'Engineer', pilot: 'Pilot', trooper: 'Trooper' };
/** What somebody is, in one or two words. */
export const tradeOf = (p: Person): string => p.kit ? KIT_NAMES[p.kit] : ROLES[p.role].name;
const chCount = (n: number, one: string, many: string): string => n + ' ' + (n === 1 ? one : many), chMan = (p: Person, what = tradeOf(p)): { name: string; what: string; icon: string } => ({ name: p.name, what, icon: p.role });

/** Before the flight. After ten nights at the post, or right at the start of a game that begins with act 2. */
export const flightCard = (s: GameState): StoryChapter => {
  const own = s.people.filter(p => !p.kit).length, many = helisFor(own), fresh = !!s.story?.told.includes('fresh');
  return { over: fresh ? 'Act two' : 'End of act one', title: fresh ? 'Copper flight' : 'Relieved', scene: 'heli', button: fresh ? 'Take off' : 'Fly on', ...(fresh ? {} : { stamp: 'Post 7 held' }),
    lines: fresh ? ['Ten nights your people held Post 7. Then the helicopters of Copper flight came down at sunrise and took everybody.', 'The next stop is Checkpoint 12. Its beacon has been lit for days. Nobody there answers the radio.']
      : ['Ten nights. At sunrise the helicopters of Copper flight came down, and everybody who was still standing is on board.', 'The next stop is Checkpoint 12. Its beacon has been lit for days. Nobody there answers the radio.'],
    facts: [['On board', chCount(own, 'person', 'people')], ['Helicopters', String(many)], ...(s.fallen.length ? [['Left behind in the ground', String(s.fallen.length)] as [string, string]] : [])] };
};
/** Before a fight or a trip by day. */
export const missionCard = (s: GameState): StoryChapter => {
  const m = s.story!.mission!, team = m.team.map(id => s.people.find(p => p.id === id)).filter((p): p is Person => !!p).map(p => chMan(p));
  if (m.kind === 'clear') return { over: 'Act two', title: m.title, scene: 'crash', button: 'Fight', who: 'Who can fight', people: team, lines: ['Raiders took the checkpoint weeks ago. They light the beacon and wait for helicopters that fly low and slow.', 'Everybody crawled out alive. The raiders are coming to collect what is left of us.'], facts: [['Raiders', String(m.raiders)], ['On their feet', chCount(team.length, 'person', 'people')]] };
  if (m.kind === 'ambush') return { over: 'Day ' + s.day, title: m.title, scene: 'road', button: 'Fight', who: 'Who fights', people: team, lines: ['Vans and wrecks stand across the road, and they did not stop there by accident. Shots from both sides.', 'Behind us the road is just as closed. We have to go through them.'], facts: [['Raiders', String(m.raiders)], ['Fighters', chCount(team.length, 'person', 'people')]] };
  return { over: 'Day ' + s.day, title: m.title, scene: 'port', button: 'Go in', who: 'The team', people: team, lines: [m.part ? partText(m.part) : '', m.goal + '. Who falls is carried back to the truck, but without the part.'], facts: [['Part', m.part ? PART_NAMES[m.part] : ''], ['Team', chCount(team.length, 'person', 'people')]] };
};
const CH_ARRIVE: Record<StopId, { over: string; lines: string[] }> = {
  checkpoint: { over: 'Act two', lines: ['It is nothing we can keep. The gates are torn down and everybody in the valley saw the smoke.', 'Three of the crews lived. The engineer knows a ship in the port, a day or three away. It could take us to the islands.', 'First comes the night. Close the holes around the bunker.'] },
  farm: { over: 'On the road', lines: ['A farm with half a roof and a clear view in every direction. Whatever comes, we see it from far away.', 'The trucks stand in the yard. They must not burn. Build around them before dark.'] },
  bridge: { over: 'On the road', lines: ['The old bridge still holds. The river covers our back, so there are fewer sides to watch.', 'The trucks stand at the ramp. They must not burn. Build around them before dark.'] },
  railyard: { over: 'On the road', lines: ['Long rows of wagons, and most of them still full. So are the sheds behind them, but not with goods.', 'The trucks stand between the tracks. They must not burn. Build around them before dark.'] },
  village: { over: 'On the road', lines: ['Six houses around a well. The doors are open and the tables are still set.', 'The trucks stand at the well. They must not burn. Build around them before dark.'] },
  port: { over: 'The port', lines: ['There she is. Rust down to the waterline, but she floats.', 'The engineer needs days, not hours, and three parts that nobody left lying around here. Helpers make it faster, but only three fit down there.', 'Every night will be louder than the last. Hold the harbour until she can sail.'] },
};
/** The first look at a new place. */
export const arriveCard = (s: GameState): StoryChapter => {
  const to = s.story!.map!, a = CH_ARRIVE[to], squad = to === 'checkpoint' ? s.people.filter(p => p.kit) : [], words = { engineer: 'Repairs the ship', pilot: 'Good shot', trooper: 'Takes a beating' };
  return { over: a.over, title: STOP_NAMES[to], scene: to === 'port' ? 'port' : to === 'checkpoint' ? 'crash' : 'road', button: to === 'port' ? 'To the harbour' : 'Set up for the night', lines: a.lines, facts: [['Day', String(s.day)], ['People', String(s.people.length)], ['Until dark', Math.max(0, Math.round(19 - s.hour)) + ' hours']], ...(squad.length ? { people: squad.map(p => chMan(p, tradeOf(p) + '. ' + words[p.kit!])) } : {}) };
};
export const routesView = (s: GameState): StoryRoutes => {
  const hurt = s.people.filter(p => p.hp < HURT_LIMIT).length; return { place: s.story!.map ? STOP_NAMES[s.story!.map] : 'Post 7', day: s.day, people: s.people.length, trucks: 'The trucks carry 60 wood, 60 scrap, 60 food, 30 chemicals and 24 parts. Half of what we built comes along as material.', options: s.story!.routes, ...(hurt ? { warn: chCount(hurt, 'person is', 'people are') + ' badly hurt.' } : {}) };
};
export const sailCard = (s: GameState): StoryChapter => ({ over: 'Day ' + s.day, title: 'Cast off', scene: 'ship', button: 'To the ship', stamp: 'Ready to sail', lines: ['The engine ran all night. They heard it for miles, and they are still coming.', 'Everybody runs for the gangway. This time nobody waits for a helicopter.'], facts: [['On board', chCount(s.people.length, 'person', 'people')], ['Nights held', String(Math.max(0, s.day - 1))]] });
export const endCard = (s: GameState): StoryEnd => ({ title: 'The islands', lines: ['On the third morning there is a harbour with lights in the windows. Somebody on the pier waves, and nobody reaches for a gun.', s.fallen.length ? 'Everybody on board remembers who is not here.' : 'Nobody had to be buried on the way.'], sums: [['Nights held', Math.max(0, s.day - 1)], ['Infected stopped', s.total.kills], ['Goods found', s.total.found], ['Pieces built', s.total.built]],
  alive: s.people.map(p => ({ ...chMan(p), more: p.kills + ' stopped' })), fallen: s.fallen.map(f => ({ name: f.name, what: f.how.charAt(0).toLowerCase() + f.how.slice(1).replace(/\.$/, ''), more: 'Day ' + f.day })), again: 'Play again', menu: 'Menu' });
/** The sheet of the ship. null = we are not at the port. */
export const shipSheet = (s: GameState, guest: boolean): ShipView | null => {
  const st = s.story; if (!st || st.act !== 2 || st.map !== 'port' || s.phase !== 'day') return null; const lead = shipLead(s), helpers = shipHelpers(s), rate = shipRate(s), left = shipHours(s), still = shipStill(s), players = [s.you, ...(s.mates ?? []).map(m => m.id)];
  const why = (p: Person): string | null => p.hp < HURT_LIMIT ? 'Too badly hurt' : p.job === 'trip' ? 'Out on a trip' : null;
  return { work: st.ship.work, need: st.ship.need, stage: shipStage(st.ship.work / st.ship.need), still: shipDone(s) ? 'Hold one more night. We sail at first light.' : still, engineer: lead ? lead.name : 'Nobody', helpers: helpers.map(p => ({ id: p.id, name: p.name, icon: p.role })), free: s.people.filter(p => p !== lead && !helpers.includes(p)).map(p => ({ id: p.id, name: p.name, icon: p.role, why: why(p) })), cap: SHIP_CAP,
    perDay: still ? 'Nobody works on it now.' : Math.round(rate * 12 / st.ship.need * 100) + ' percent a day. ' + (left > 0 ? 'About ' + (left > 24 ? chCount(Math.ceil(left / 12), 'day', 'days') : chCount(Math.max(1, Math.round(left)), 'hour', 'hours')) + ' to the next step.' : ''),
    parts: SHIP_PARTS.map(id => ({ id, name: PART_NAMES[id], got: st.ship.parts.includes(id), text: partText(id), can: st.ship.parts.includes(id) ? 'We have it.' : fetchWhy(s, id) })), team: s.people.map(p => ({ id: p.id, name: p.name, icon: p.role, hp: p.hp, why: p === lead && !players.includes(p.id) ? 'Works on the ship' : why(p), fixed: players.includes(p.id) })), most: teamMost(s), guest };
};
