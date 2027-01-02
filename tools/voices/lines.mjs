// Finds everything the people of the game say, straight from the source, and
// lists the recordings it needs in tools/voices/lines.json. Then run make.py.
//
//   node tools/voices/lines.mjs            write lines.json
//   node tools/voices/lines.mjs --missed   also show Burmese text that was left out
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import ts from 'typescript';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const load = async (code) => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'voices-')), 'm.mjs');
  await build({ stdin: { contents: code, resolveDir: path.join(root, 'src'), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', loader: { '.css': 'empty' } });
  return import(pathToFileURL(out).href);
};
const { castOf, spoken, parts, clip, numberParts } = await load(`export * from './audio/speech';`);
// some of these modules look at the page they are on
globalThis.location ??= { search: '' };
globalThis.localStorage ??= { getItem: () => null };
const G = await load(`
  export { RESIDENTS } from './open/residents';
  export { VILLAGERS, TOWNSPEOPLE } from './curse/crew';
  export { PRICE, ks } from './living/missions';
  export { BELL } from './living/bell';
  export { CROPS } from './farmlife/crops';
  export { FRIENDS } from './race/friends';
  export { CARTERS } from './cartrace/people';
  export { TAXI_PLACES } from './drive/places';
  export { BAMBOO, BLADE } from './curse/rules';
  export { PYI_TRIP } from './trip/deal';
  export { myNum } from './thazin/farm/logic';
`);

const people = Object.fromEntries([...Object.values(G.RESIDENTS).flat(), ...G.VILLAGERS, ...G.TOWNSPEOPLE].map((r) => [r.id, castOf(r.name[0]).sex]));
/** The two races, on the road and at the village festival, are written the same way. */
const RACERS = Object.fromEntries([['race/', G.FRIENDS], ['cartrace/', G.CARTERS], ['dreams/', G.FRIENDS]].map(([dir, list]) => [dir, { ...Object.fromEntries(Object.entries(list).map(([id, f]) => [id, castOf(f.name[0]).sex])), you: castOf('ကိုယ်တိုင်').sex, ...(dir === 'dreams/' && { bahla: castOf('ဦးဘလှ').sex, phoe: castOf('ဦးဖိုးသာ').sex, nay: castOf('ကိုနေလင်း').sex, myint: 'm', kyi: 'm', thaung: 'm', chein: 'm', khin: 'f', toe: 'm', khwar: 'm', ni: 'f', su: 'f' }) }]));
const BOTH = ['m', 'f'];
/** What a gap in a line can hold, where that is a short list of words. */
const crops = Object.values(G.CROPS).map((c) => c.name[0]);
const GAPS = [
  [/^(who|name|c\.name\(\))$/, ['']],
  [/^x\.to\.name\[0\]$/, G.TAXI_PLACES.map((c) => c.name[0])],
  [/^(c|h|today|CROPS\[.*\])\.name\[0\]$/, crops],
];
const KNOWN = { PRICE: G.PRICE, BELL: G.BELL, BAMBOO: G.BAMBOO, PYI_TRIP: G.PYI_TRIP, ks: G.ks, kyat: G.ks, myNum: G.myNum };
/** A number nobody can know beforehand. */
const GAP = '\u0000';

function value(n) {
  if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n)) return value(n.expression);
  if (ts.isStringLiteralLike(n)) return [n.text];
  if (ts.isConditionalExpression(n)) return [...value(n.whenTrue), ...value(n.whenFalse)];
  if (ts.isTemplateExpression(n)) {
    let all = [n.head.text];
    for (const s of n.templateSpans) all = value(s.expression).flatMap((v) => all.map((a) => a + v + s.literal.text));
    return all;
  }
  const src = n.getText();
  const gap = GAPS.find(([re]) => re.test(src));
  if (gap) return gap[1];
  try { return [String(new Function(...Object.keys(KNOWN), `return ${src}`)(...Object.values(KNOWN)))].filter((s) => s !== 'undefined'); } catch { return [GAP]; }
}

const wanted = new Map();
const taken = new Set();
const need = (sex, words) => { const id = clip(sex, words); if (!wanted.has(id)) wanted.set(id, { id, sex, text: words }); };
function line(node, sexes, { wrap = false } = {}) {
  const mark = (n) => { taken.add(n); ts.forEachChild(n, mark); };
  mark(node);
  for (const text of value(node)) for (const s of spoken(wrap ? `“${text}”` : text)) for (const sex of sexes) {
    if (s.includes(GAP)) for (const bit of s.split(GAP)) for (const p of parts(bit)) need(sex, p);
    else need(sex, s);
  }
}

const inside = (n, test) => { for (let q = n.parent, c = n; q; c = q, q = q.parent) { const r = test(q, c); if (r !== undefined) return r; } return undefined; };
/** The person being talked with here, from the nearest `who === 'id'` or the function that is theirs. */
const THEIRS = { elder: 'phoe', dealer: 'md9', brotherTalk: 'md8', comeHome: 'md8', reveal: 'md8', parcelTalk: 'md4' };
const asked = (n) => inside(n, (q, c) => {
  if (ts.isIfStatement(q) && c !== q.expression) {
    const ids = [...q.expression.getText().matchAll(/who === '(\w+)'/g)].map((m) => m[1]);
    const list = /\[([^\]]*)\]\.includes\(who\)/.exec(q.expression.getText());
    if (list) ids.push(...[...list[1].matchAll(/'(\w+)'/g)].map((m) => m[1]));
    if (ids.length) return [...new Set(ids.map((i) => people[i]))];
  }
  if (ts.isFunctionDeclaration(q) && THEIRS[q.name?.text]) return [people[THEIRS[q.name.text]]];
  return undefined;
}) ?? BOTH;

/** Lists and functions whose texts are all said, and by whom. */
const SAID = {
  'shops/keepers.ts': { HELLO: BOTH, LATE: BOTH, COLD: BOTH, THANKS: BOTH, EATING: BOTH },
  'living/missions.ts': { PASSING: BOTH, BARKS: BOTH },
  'curse/story.ts': { MUTTER: BOTH, GREET: BOTH, KNOWS: BOTH, THANKS: BOTH, JOINED: BOTH, greeting: BOTH },
  'living/index.ts': { greeting: BOTH, line: BOTH },
  'curse/crew.ts': { HELLO: BOTH },
  'dreams/words.ts': { CROW: ['m'], GIVEN: ['m'], repaid: ['m'], said: ['m'], hello: ['m'], sold: ['m'] },
  'paint/people.ts': { CRIES: BOTH, OWN: ['m'] },
  'festival/throw.ts': { CRIES: BOTH },
  'farmlife/index.ts': { gossip: ['m'] },
  'farmlife/village.ts': { YARNS: ['m'], fallback: BOTH, word: BOTH },
  'farmlife/nights.ts': { said: ['m'] },
  'shops/index.ts': { says: BOTH },
};

for (const file of ts.sys.readDirectory(path.join(root, 'src'), ['.ts'])) {
  const rel = path.relative(path.join(root, 'src'), file);
  const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const friends = RACERS[Object.keys(RACERS).find((dir) => rel.startsWith(dir))];
  const consts = {};
  (function find(n) { if (ts.isVariableDeclaration(n) && n.initializer && ts.isStringLiteral(n.initializer)) consts[n.name.getText()] = n.initializer.text; ts.forEachChild(n, find); })(src);
  const named = (n) => (ts.isIdentifier(n) ? consts[n.text] : value(n)[0]?.replaceAll(GAP, ''));
  const isText = (n) => n && /[\u1000-\u109f]/.test(n.getText());
  const pair = (n) => ts.isArrayLiteralExpression(n) && n.elements.length === 2 && n.elements.every((e) => value(e).every((v) => typeof v === 'string')) && isText(n.elements[0]) && !isText(n.elements[1]);
  const by = (who, node) => {
    if (who === undefined || (/^ကိုယ်တိုင်/.test(who) && !node.getText().includes('“'))) return;
    const cast = castOf(who);
    if (cast) line(node, [cast.sex]);
  };

  (function visit(n) {
    // someone's own words in the lists of people
    if (ts.isPropertyAssignment(n) && /^(hello|say|service|teaser)$/.test(n.name.getText()) && pair(n.initializer)) {
      const whose = inside(n, (q) => {
        if (!ts.isObjectLiteralExpression(q)) return undefined;
        const name = q.properties.find((p) => p.name?.getText() === 'name');
        const cast = name && ts.isArrayLiteralExpression(name.initializer) && castOf(value(name.initializer.elements[0])[0]);
        return cast ? [cast.sex] : undefined;
      });
      line(n.initializer.elements[0], whose ?? BOTH, { wrap: true });
    }
    if (ts.isCallExpression(n)) {
      const fn = n.expression.getText();
      const a = n.arguments;
      if (rel === 'open/residents.ts' && /^(way|about|work)$/.test(fn)) {
        const sex = inside(n, (q) => { const id = ts.isObjectLiteralExpression(q) && q.properties.find((p) => p.name?.getText() === 'id'); return id ? [people[id.initializer.text]] : undefined; });
        line(a[0], sex, { wrap: true });
      } else if (/^(say|sub)$/.test(fn) && a.length >= 3 && isText(a[1]) && (ts.isStringLiteral(a[0]) || (ts.isIdentifier(a[0]) && consts[a[0].text]))) by(named(a[0]), a[1]);
      else if (fn === 'say' && a.length >= 2 && isText(a[0]) && !friends) line(a[0], asked(n), { wrap: true });
      else if (fn === 'tell' && rel === 'farmlife/village.ts' && isText(a[0])) line(a[0], ['m'], { wrap: true });
      else if (fn === 'remark') line(a[2], ['m'], { wrap: true });
      else if (/^(host\.shout|bubbles\.say)$/.test(fn) && a[1]) (function each(q) { if (pair(q)) line(q.elements[0], BOTH, { wrap: true }); else ts.forEachChild(q, each); })(a[1]);
    }
    // [who, my, en]
    if (ts.isArrayLiteralExpression(n) && n.elements.length === 3 && rel.startsWith('curse/') && isText(n.elements[1]) && n.elements[1].getText().includes('“')) by(named(n.elements[0]), n.elements[1]);
    if (friends) {
      // [friend, my, en], and [how far round, friend, my, en]; without speech marks it is said on the road or told
      if (ts.isArrayLiteralExpression(n)) {
        const at = n.elements.findIndex((e) => ts.isStringLiteral(e) && friends[e.text]);
        const my = n.elements[at + 1];
        const road = inside(n, (q) => (/^(grid|cues|BICKER|SPOKEN|SIGHTS|FIELD|ALONG|GREEN|YARD|DARK|TALE|FEAST|dance)$/.test(q.name?.getText?.() ?? '') ? true : undefined));
        if (at >= 0 && isText(my) && (road || my.getText().includes('“'))) line(my, [friends[n.elements[at].text]], { wrap: road });
      }
      const shouter = pair(n) && inside(n, (q) => (ts.isPropertyAssignment(q) && friends[q.name.getText()]) || undefined);
      if (shouter && inside(n, (q) => q.name?.getText?.() === 'SHOUTS' || undefined)) line(n.elements[0], [shouter], { wrap: true });
      const get = (k) => ts.isObjectLiteralExpression(n) && n.properties.find((p) => p.name?.getText() === k)?.initializer;
      if (get('who') && get('my') && friends[get('who').text]) line(get('my'), [friends[get('who').text]]);
    }
    // { who, my, en }
    if (ts.isObjectLiteralExpression(n)) {
      const get = (k) => n.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === k)?.initializer;
      const my = get('my');
      const who = get('who') ?? (n.properties.some((p) => ts.isShorthandPropertyAssignment(p) && p.name.text === 'who') ? 'who' : undefined);
      if (my && isText(my) && who) {
        if (/^living\/(index|activities)/.test(rel)) line(my, BOTH);
        else if (who === 'who' || /driver/.test(who.getText())) line(my, ['m']);
        else by(named(who), my);
      }
      // the trishaw man's first price, and Daw Myint's
      if (my && !who && rel === 'trip/chapter.ts') {
        const fn = inside(n, (q) => (ts.isVariableDeclaration(q) && q.name.getText() === 'line' ? 'line' : ts.isCallExpression(q) && q.expression.getText() === 'saleOffer' ? 'sale' : undefined));
        if (fn) line(my, [fn === 'line' ? 'm' : 'f']);
      }
    }
    if (ts.isBinaryExpression(n) && n.left.getText() === 'line?.my') line(n.right, ['f']);
    // whole lists
    const name = (ts.isVariableDeclaration(n) || ts.isFunctionLike(n)) ? n.name?.getText() : ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken ? n.left.getText() : undefined;
    const sexes = name && SAID[rel]?.[name];
    if (sexes) (function each(q) { if (pair(q)) line(q.elements[0], sexes, { wrap: true }); else ts.forEachChild(q, each); })(n);
    // over a board at the tea stall
    if (rel === 'board/foes.ts' && ts.isPropertyAssignment(n) && n.name.getText() === 'says') {
      const sex = castOf(value(n.parent.properties.find((p) => p.name.getText() === 'name').initializer.elements[0])[0]).sex;
      (function each(q) { if (pair(q)) line(q.elements[0], [sex], { wrap: true }); else ts.forEachChild(q, each); })(n.initializer);
    }
    if (rel === 'living/bell.ts' && name === 'DONORS') for (const p of n.initializer.properties) line(p.initializer.elements[0], [people[p.name.getText()]], { wrap: true });
    ts.forEachChild(n, visit);
  })(src);

  if (process.argv.includes('--missed')) (function show(n) {
    if ((ts.isStringLiteralLike(n) || ts.isTemplateExpression(n)) && isText(n)) {
      if (!taken.has(n)) console.log(`${rel}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}\t${n.getText().replace(/\s+/g, ' ')}`);
      return;
    }
    ts.forEachChild(n, show);
  })(src);
}
for (const sex of BOTH) for (const w of numberParts()) need(sex, w);

const list = [...wanted.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
fs.writeFileSync(path.join(root, 'tools/voices/lines.json'), `[\n${list.map((l) => JSON.stringify(l)).join(',\n')}\n]\n`);
console.error(`${list.length} recordings, ${list.reduce((s, l) => s + l.text.length, 0)} letters`);
