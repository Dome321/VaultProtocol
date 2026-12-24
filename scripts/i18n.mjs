/**
 * Übersetzung beim Bauen: Das Spiel bleibt deutsch geschrieben. Aus `'Tür öffnen'` wird `(__en ? 'Open door' : 'Tür öffnen')`,
 * Vorlagen mit eingesetzten Werten und HTML werden stückweise übersetzt. Wörterbuch: `src/i18n/en.json`.
 * Schlüssel ist der deutsche Text; eingesetzte Werte heißen darin {0}, {1} …
 */
import { parseSync } from 'vite';

const SKIP_PROPS = new Set(['id', 'kind', 'type', 'className', 'code', 'surface', 'model', 'font', 'mode', 'theme']);
const SKIP_CALLS = /^(console|localStorage|sessionStorage|performance)\.|^(require|URLSearchParams|RegExp|Symbol|querySelector|getElementById)$|\.(querySelector|querySelectorAll|getItem|setItem|removeItem|getElementById|closest|matches|startsWith|endsWith|includes|createElement|addEventListener|removeEventListener|getContext|setAttribute|toggle|indexOf|split|has|get|getAttribute|test|exec|define)$/;
const LETTERS = /\p{L}{2}/u;
/** Kennungen, die über das Netz oder in den Spielstand gehen, bleiben deutsch. Angezeigt werden sie über `tr()`. */
const KEEP_CALLS = /^(skins|kennung)$/;
/** Ausdrücke, die eine solche Kennung einsetzen: In der englischen Vorlage läuft sie durch `tr()`. */
const NAME_EXPR = /(^|\.)(id|guardId|cameraId|by|guard|threatName)(\.slice\(\d+\))?$/;
/** Einzelne kleine Wörter, die angezeigt werden. */
const WORDS = new Set(['halten', 'bereit', 'dabei', 'angebaut', ', voll', ', unbemerkt', 'zuschlagen', 'cyanfarbenen', 'rechts', 'keine']);
/** Programmtext, der wie Sprache aussieht. */
const NOT_TEXT = /gl_|\bvec\d|varying |attribute |Consolas|Georgia|#include|diffuseColor|vAlpha|vSmoke|^panel |^hitmarker |^(Key|Digit|Arrow|Shift|Control|Alt|Numpad)[A-Z{\d]|^(Escape|Enter|Space|Tab|YXZ|INPUT|KeyC)$|role="|sRGB/;

/** Sichtbarer Text? Kennungen, CSS und Farben sind es nicht. */
const looksGerman = (s) => WORDS.has(s) || LETTERS.test(s) && !NOT_TEXT.test(s) && !/^(https?:|\/|\.|#|rgba?\(|[a-z-]+\/[a-z-]+$)/.test(s) && !/[{;]\s*$|:\s*\d+(px|vh)|\bpx\b|Barlow|sans-serif|cubic-bezier/.test(s)
  && (/[äöüßÄÖÜ„“…]/.test(s) || /\p{L}[,.!?:]? \p{L}|\p{L}[!?]$/u.test(s) || /^\p{Lu}\p{Ll}+/u.test(s) || /^[\p{Lu}\d←●[-][\p{Lu}\d ·:.,!✓%()/+&°[\]→←●-]*$/u.test(s) && /\p{Lu}{4}|^HOF$/u.test(s) || /\{\d+\} [–(] ?\p{L}{4}|^\d+ % \p{L}{4}|^\d+ (statt|bis) |^\{0\}, \{1\} \p{L}|^\p{Lu}+-\p{Lu}\p{Ll}/u.test(s) || /^\[?\p{Lu}{4,}\]$/u.test(s) || /^\{\d+\} \p{L}{3}|\p{L}{3} \{\d+\}/u.test(s));

/** Zerlegt Text an HTML-Marken. Jedes Stück: [istText, inhalt]. Attribute mit sichtbarem Text zählen als Text. */
function pieces(s) {
  if (!/<\/?[a-z!]/i.test(s)) return [[true, s]];
  const out = [];
  let at = 0;
  for (const m of s.matchAll(/<[^>]*>|<[^>]*$|^[^<>]*">|&[a-z]+;/gi)) {
    if (/^&/.test(m[0])) continue;
    out.push([true, s.slice(at, m.index)]);
    let a = 0;
    for (const q of m[0].matchAll(/(?:placeholder|title|aria-label|alt)="([^"]+)"/g)) {
      const from = q.index + q[0].length - q[1].length - 1;
      out.push([false, m[0].slice(a, from)], [true, q[1]]);
      a = from + q[1].length;
    }
    out.push([false, m[0].slice(a)]);
    at = m.index + m[0].length;
  }
  out.push([true, s.slice(at)]);
  return out;
}

/** Textstücke eines Literals: Schlüssel mit eigenen Platzhaltern ab {0} und die Zuordnung zu den Ausdrücken. */
function segments(raw) {
  const html = /<\/?[a-z!]/i.test(raw);
  return pieces(raw).map(([text, s]) => {
    const m = text && !NOT_TEXT.test(s) ? s.match(/^(\s*)([\s\S]*?)(\s*)$/) : null;
    // Reine Zahlen: im Englischen steht das Prozentzeichen direkt an der Zahl
    if (text && !LETTERS.test(s.replace(/⟦\d+⟧/g, '')) && /(\d|⟧) %/.test(s)) return { fixed: s, percent: true };
    if (!m || !(html ? LETTERS.test(m[2].replace(/⟦\d+⟧|&[a-z]+;/g, '')) : looksGerman(m[2].replace(/⟦(\d+)⟧/g, '{$1}')))) return { fixed: s };
    const ids = [];
    const key = m[2].replace(/⟦(\d+)⟧/g, (_, i) => { ids.push(i); return `{${ids.length - 1}}`; });
    return { pre: m[1], key, post: m[3], ids };
  });
}

const callName = (c, code) => code.slice(c.start, c.end).replace(/\s|\?|!/g, '');

/** Alle übersetzbaren Literale einer Datei. */
export function collect(file, code) {
  const { program } = parseSync(file, code);
  const sites = [];
  const visit = (n, parent, field) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach((x) => visit(x, parent, field));
    if (typeof n.type !== 'string') return;
    if (n.type === 'CallExpression' && KEEP_CALLS.test(callName(n.callee, code))) return;
    if (/^TS(?!AsExpression|NonNull|Satisfies|TypeAssertion|EnumDecl)/.test(n.type) || /^(Import|Export(All))/.test(n.type)) return;
    const lit = n.type === 'Literal' && typeof n.value === 'string';
    if (lit || n.type === 'TemplateLiteral') {
      const skip = (parent?.type === 'Property' && (field === 'key' || (SKIP_PROPS.has(parent.key.name ?? parent.key.value) && !/\s/.test(lit ? n.value : ' '))))
        || (parent?.type === 'PropertyDefinition' && field === 'key')
        || (parent?.type === 'BinaryExpression' && parent.operator !== '+') || parent?.type === 'SwitchCase' && field === 'test'
        || (parent?.type === 'MemberExpression' && field === 'property') || (parent?.type === 'CallExpression' && field === 'arguments' && SKIP_CALLS.test(callName(parent.callee, code)) && !/^.?aria-label/.test(parent.arguments?.[0]?.value ?? ''))
        || parent?.type === 'ExpressionStatement' || parent?.type === 'TaggedTemplateExpression';
      if (!skip) {
        const raw = lit ? n.value : n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? `⟦${i}⟧` : '')).join('');
        const segs = segments(raw);
        if (segs.some((s) => s.key || s.percent)) sites.push({ start: n.start, end: n.end, segs, exprs: lit ? [] : n.expressions.map((e) => [e.start, e.end]) });
      }
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'type' && v && typeof v === 'object') visit(v, n, k);
  };
  visit(program, null, '');
  return sites;
}

/** Baut die Datei um. `missing` sammelt Texte ohne Übersetzung. */
export function translate(file, code, dict, missing) {
  const sites = collect(file, code);
  if (!sites.length) return null;
  const esc = (s) => s.replace(/[\\`]|\$\{/g, '\\$&');
  const build = (from, to) => {
    let out = '';
    let at = from;
    for (const s of sites.filter((x) => x.start >= from && x.end <= to && !sites.some((o) => o !== x && o.start >= from && o.end <= to && o.start <= x.start && o.end >= x.end && (o.start < x.start || o.end > x.end)))) {
      out += code.slice(at, s.start);
      at = s.end;
      let named = false;
      const expr = (i, name) => {
        const src = code.slice(...s.exprs[i]);
        if (!name || !NAME_EXPR.test(src)) return `\${${build2(s.exprs[i])}}`;
        return named = true, `\${__tr(${src})}`;
      };
      const put = (t, name) => esc(t).replace(/⟦(\d+)⟧/g, (_, i) => expr(+i, name));
      let changed = false;
      const en = s.segs.map((g) => {
        if (!g.key) return changed ||= !!g.percent, put(g.percent ? g.fixed.replace(/(\d|⟧) %/g, '$1%') : g.fixed);
        const t = dict[g.key];
        if (t === undefined) missing?.add(g.key);
        else changed ||= t !== g.key;
        return put(g.pre + (t ?? g.key).replace(/\{(\d+)\}/g, (_, i) => `⟦${g.ids[+i]}⟧`) + g.post, true);
      }).join('');
      // Deutsche Fassung unverändert, nur verschachtelte Texte darin umgebaut
      let de = '';
      let p = s.start;
      for (const [a, b] of s.exprs) { de += code.slice(p, a) + build2([a, b]); p = b; }
      de += code.slice(p, s.end);
      out += changed || named ? `(__en?\`${en}\`:${de})` : de;
    }
    return out + code.slice(at, to);
  };
  const build2 = ([a, b]) => build(a, b);
  const body = build(0, code.length);
  return body === code ? null : `import{en as __en,tr as __tr}from'/src/i18n/lang.ts';${body}`;
}

/** In den Karten stehen Namen von Wachen und Kameras als Kennungen auch in Listen (`disableSweepers`): dort nie übersetzen. */
export const dictFor = (file, dict, names) => (/\/levels\//.test(file) ? Object.fromEntries(Object.entries(dict).filter(([k]) => !(k in names))) : dict);

/** Vite-Erweiterung. */
export function i18nPlugin(dict, names = {}, wanted = /\/src\/(?!i18n\/).*\.ts$/) {
  return {
    name: 'vault-i18n',
    enforce: 'pre',
    transform(code, id) {
      const file = id.replace(/\\/g, '/').split('?')[0];
      if (!wanted.test(file) || /\.test\.ts$/.test(file)) return null;
      const out = translate(file, code, dictFor(file, dict, names));
      return out ? { code: out, map: null } : null;
    },
  };
}
