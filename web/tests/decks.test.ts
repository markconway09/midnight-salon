import { expect, it } from 'vitest';
import { CARDS, type CardDef } from '../src/engine/cards';
import { STARTER_DECKS } from '../src/engine/decks';

// A card that only does something in good company has to have that company in its deck. This lists who needs whom, and how many of them. A few cards count for more than one.
const MANY: Record<string, number> = { simoom: 2, samson: 2, 'carnival-crowd': 2, desire: 5, tamamo: 2, 'orrery-master': 2, 'lightning-catcher': 2 };
const ids = (s: string) => { const all = new Set(s.split(' ')); for (const x of all) if (!CARDS[x]) throw new Error(`No card called ${x}`); return (d: CardDef) => all.has(d.id); };
const costs = (from: number, to = 99) => (d: CardDef) => d.cost >= from && d.cost <= to;
const any = (...fs: ((d: CardDef) => boolean)[]) => (d: CardDef) => fs.some((f) => f(d));
const unveils = (d: CardDef) => !!d.unveil, ends = (d: CardDef) => !!d.hour && d.id !== 'bubble-blower', plain = (d: CardDef) => !!d.plain, sketches = (d: CardDef) => !!d.sketch, touches = (d: CardDef) => !!d.touch, jobs = (d: CardDef) => !!d.commission, shown = (d: CardDef) => !!d.display;
const discards = ids('danse-macabre blind-caller desperate-man nada ragpicker birds-of-joy-and-sorrow miser falling-icarus ictu-oculi ship-of-fools seated-demon garden-of-death last-drop winnower cleopatra death-and-life');
const burns = ids('flea-wraith vulcan polyphemus david ogre anatomist bonfire-king thumbs-down saturn hungry-lion minotaur red-dragon king-solomon sardanapalus wawel-cave last-sword premature-burial georges-dragon queen-of-the-night vampire');
const digs = (d: CardDef) => !!d.digs || ['phoenix', 'pomegranate-queen'].includes(d.id);
const spare = ids('phoenix koschei hydra pomegranate-queen ember-blower river-bride elijah bewitched-man reaper daphne emperor-returns');
const walks = ids('reverend-on-ice knight-errant girl-on-the-swing lady-adrift storm-tiger way-of-flying young-hare woman-on-his-back ferryman great-wave flying-dutchman wanderer carmilla flying-carpet boy-in-the-frame');
const pushes = ids('snake-charmer kaguya gale-maiden fujin great-wave siren-flock');
const carries = ids('neptune pied-piper fairy-godmother night-and-sleep grey-eyed-strategist');
const foreign = ids('pickpockets wreckers butterfly-hunter penelope ape-forger artemis tanuki fairy-court stolen-seascape witch-of-endor standard-bearer unknown-woman copyist whistlers-mother young-bacchus proportions twin-ladies three-musicians simoom samson goose-girl mother-bear reaper the-beguiler rune-wanderer cup-enchantress schoolboy desire bewitched-man skeleton-painter carnival-crowd mephistopheles scheherazade');
const drinks = ids('nokken consequences koheiji arachne night-witch love-and-pain vampire carmilla sebastian hannya drowned-ghost');
const weakens = any(drinks, ids('philtre-maker sleep-of-reason owl-crone cudgels duelling-pierrot delilah fujin rose-banquet thunder-god writing-on-the-wall the-colossus storm-tiger last-sword tomomori'));
const coats = ids('caterpillar second-thoughts changeling daphne fox-wife proteus skeleton-painter puck medea');
const turns = ids('blind-guitarist upside-down straw-manikin fifth-seal burial-of-the-sardine women-at-the-window');
const duels = ids('fencing-book antaeus cudgels both-members duelling-pierrot tomomori benkei pickled-herring prizefighter wrestlers jacob judith cetus perseus musashi gorynych georges-dragon');
const homes = ids('wisp curtain-call lute-player ballet-master oniji consequences flying-carpet');
const lights = ids('lamp-keeper strike-a-light lantern-girls fire-thief orrery-master miser sower sailing-party tamamo night-vigil lightning-catcher hope joshua');
const feeds = ids('milkmaid melencolia young-listener pearl moneylender hesperides golden-procession allegory-of-painting saint-martin vulcan drummer-boy patient-knight');
const dragons = (d: CardDef) => !!d.dragon, hunts = ids('hunt-hounds call-the-hounds night-rider wolf-rider headless-horseman triumph-of-death erlking hunt-leader');
const gambles = ids('medal-man cardsharp insolent-letter'), crowds = ids('goose-girl reaper mother-bear twin-ladies carnival-crowd three-musicians samson simoom woman-on-his-back lacemaker fifer butterfly-hunter penelope street-urchin');
const drawbacks = ids('drowning-dog blind-caller straw-manikin falling-icarus minotaur morning-star seated-demon broken-pitcher red-dragon sleeping-giant umibozu madame-in-black trojan-horse danse-macabre cleopatra');

const NEEDS: Record<string, [n: number, of: (d: CardDef) => boolean]> = {
  'grey-eyed-strategist': [2, ids('madame-in-black umibozu lightning-catcher fafner')], 'night-and-sleep': [4, drawbacks], silence: [3, drawbacks], velata: [5, drawbacks],
  umibozu: [2, any(walks, pushes, carries)], hagglers: [4, (d) => !d.sketch && d.power < d.cost], 'four-seasons': [4, costs(4, 4)], gilder: [5, costs(4)], collector: [4, costs(5)], typhoeus: [4, costs(4)],
  'tax-gatherers': [4, costs(5)], astronomer: [1, costs(6)], 'siren-flock': [2, costs(6)], 'rocs-egg': [2, costs(5)], hercules: [6, any(costs(1, 2), costs(5))], neptune: [2, costs(4)], 'pied-piper': [4, costs(4)], 'fairy-godmother': [2, costs(6)],
  fifer: [4, any(costs(1, 1), ids('desire simoom samson'))], 'the-infanta': [3, any(costs(1, 1), ids('simoom samson desire carnival-crowd mother-bear'), turns)], liberty: [4, any(plain, ids('goose-girl reaper mother-bear carnival-crowd samson simoom stone-hercules silence'))], 'fruit-boy': [4, plain], 'piece-of-turf': [4, any(plain, ids('goose-girl reaper mother-bear carnival-crowd samson simoom'))],
  connoisseur: [4, foreign], merchant: [4, foreign], noah: [3, foreign], magpie: [4, any(foreign, homes)], bookworm: [3, foreign], saraswati: [3, foreign],
  night: [3, ends], 'father-time': [3, ends], 'black-cat': [3, ends], flora: [3, ends], 'cantina-dancer': [5, unveils], 'priestess-of-fumes': [4, unveils], 'the-scream': [4, unveils], 'crystal-gazer': [5, unveils], 'painter-at-work': [2, unveils], orpheus: [3, (d) => (d.cost === 1 && !!d.unveil) || d.id === 'desire'], oniji: [5, costs(1, 2)],
  'winter-crow': [3, discards], 'memento-mori': [3, discards], 'emperor-moth': [1, discards], 'poor-poet': [3, discards], 'great-comet': [4, discards], 'guide-of-souls': [3, discards], gleaners: [3, any(discards, burns)], 'falling-icarus': [1, any(costs(6), drawbacks, ids('velata'))], 'last-drop': [1, any(feeds, ids('great-comet'))],
  gravedigger: [2, any(discards, burns)], calavera: [2, any(discards, burns)], 'dead-man': [2, any(discards, burns)], alcestis: [2, (d) => d.cost === 3], 'last-judgment': [3, any(discards, burns)], 'lantern-ghost': [2, any(discards, burns)], 'emperor-returns': [2, digs], 'pope-formosus': [3, digs], pesta: [3, digs], demeter: [3, digs], koheiji: [2, discards], 'drowned-ghost': [2, any(discards, burns, digs)], 'hell-courtesan': [2, discards],
  'smoking-skull': [3, burns], 'pale-horse': [3, burns], 'mad-meg': [3, burns], 'bone-spectre': [3, any(discards, burns)], 'apotheosis-of-war': [3, any(discards, burns)], 'angel-of-death': [3, burns], 'flea-wraith': [2, spare], david: [1, spare], 'hungry-lion': [2, spare], 'red-dragon': [1, any(spare, ids('leviathan night-and-sleep'))], 'king-solomon': [1, ids('koschei saturn minotaur hungry-lion')], phoenix: [2, burns], koschei: [2, burns], hydra: [2, burns], elijah: [2, burns], 'ember-blower': [2, burns], 'river-bride': [2, burns], 'fox-priest': [2, burns],
  'centaur-forge': [4, walks], 'general-at-the-pass': [4, walks], 'cloud-dragon': [4, walks], 'single-sculler': [3, walks], wanderer: [3, sketches], kiyohime: [3, pushes], arachne: [3, pushes], ryujin: [1, any(pushes, ids('tax-gatherers dragon-princess'))],
  lamia: [3, weakens], voivode: [3, weakens], 'dante-and-virgil': [3, drinks], 'lady-lilith': [3, drinks], pestilence: [4, weakens], job: [3, ids('bubble-blower cudgels loki sebastian philtre-maker last-sword')], 'frog-hare': [2, ids('bubble-blower cudgels loki sebastian')],
  ovid: [3, coats], 'white-bull': [3, coats], scheherazade: [1, any(coats, weakens, feeds, ids('cup-enchantress'))], 'boy-in-red': [3, turns], picasso: [3, turns], 'las-meninas': [2, any(turns, crowds, shown)], 'women-at-the-window': [2, ids('picasso boy-in-red las-meninas')], 'figs-and-bread': [2, any(turns, ids('saturn'))],
  second: [4, duels], horatii: [4, duels], 'tengu-pupil': [4, duels], accolade: [4, touches], galatea: [4, touches], 'praying-hands': [4, touches], 'music-master': [3, touches], 'giant-crossbow': [4, jobs], 'golden-stairs': [1, touches],
  'saint-luke': [3, any(sketches, ids('rune-wanderer cup-enchantress mephistopheles sibyl schoolboy pandora'))], 'print-collector': [3, any(sketches, ids('rune-wanderer cup-enchantress mephistopheles sibyl schoolboy pandora'))], draughtsman: [3, sketches], hecate: [2, sketches], 'scholars-vision': [2, sketches], 'royal-conjurer': [3, any(sketches, ids('rune-wanderer cup-enchantress mephistopheles sibyl schoolboy pandora'))],
  'echo-nymph': [2, homes], understudy: [2, homes], urashima: [2, homes], 'prima-ballerina': [2, homes], 'dragon-princess': [4, dragons], 'dragon-gods': [4, dragons], 'fuji-dragon': [1, ids('minotaur susanoo ryujin typhoeus night-market')], fafner: [2, any(dragons, turns)], 'festival-dragon': [2, lights], olympian: [2, lights], 'sun-chariot': [2, any(lights, discards, carries, ids('collector'))], tamamo: [2, costs(1, 2)],
  accomplice: [1, ids('picture-dealer owl-crone broken-pitcher')], 'ruin-gazer': [2, ids('stonebreaker sisyphus samson')], 'king-of-kings': [2, ids('simoom samson stonebreaker sisyphus')], 'giant-centipede': [3, feeds], 'world-serpent': [3, feeds], amaterasu: [3, any(ends, costs(6), ids('joshua'))], selene: [1, any(costs(6), feeds, turns, ids('morning-star minotaur drowning-dog madame-in-black'))],
  cardsharp: [1, gambles], 'insolent-letter': [1, gambles], 'medal-man': [1, gambles], nue: [2, (d) => shown(d) && d.cost <= 3], 'masked-lady': [3, shown], 'point-of-view': [3, shown], 'grand-gallery': [4, shown], 'the-librarian': [4, shown], 'three-fates': [3, costs(3, 3)], 'old-troll': [3, crowds], 'mona-lisa': [2, any(crowds, shown)], 'regatta-dog': [3, crowds], 'sleeping-king': [3, crowds], prudence: [1, costs(4)],
  'hunt-leader': [3, hunts], erlking: [3, hunts], 'wolf-rider': [2, hunts], proportions: [1, any(hunts, ids('connoisseur hecate draughtsman'))], hygieia: [3, ids('bubble-blower cudgels loki sebastian')], 'lady-in-gold': [4, any(ends, feeds, ids('centaur-forge'))], 'death-and-life': [3, discards], 'mother-to-be': [2, costs(6)], 'night-vigil': [2, ids('evening-prayer mammon firebird idle-philosopher')], magi: [4, any(feeds, costs(1, 5))],
};

it('every card that needs company has it in every ready-made deck', () => {
  const out = STARTER_DECKS.flatMap((d) => d.cards.flatMap((id) => {
    const [n, of] = NEEDS[id] ?? [0, () => true], has = d.cards.reduce((k, x) => k + (x !== id && of(CARDS[x]) ? MANY[x] ?? 1 : 0), 0);
    return has < n ? [`${d.id}: ${id} has ${has} of ${n}`] : [];
  }));
  expect(out).toEqual([]);
});
