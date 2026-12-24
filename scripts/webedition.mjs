/**
 * Web-Fassung für CrazyGames (`VAULT_EDITION=web`): eigene Texte für Betäubungswaffen, eigener Einstieg über `src/web/start.ts`,
 * keine Schussaufnahmen. Texte stehen als „deutsch im Code → deutsch, englisch in der Web-Fassung“ in `src/web/texte.json`.
 */
import { readFileSync } from 'node:fs';

export const isWeb = () => process.env.VAULT_EDITION === 'web';

/** `{ "Text im Code": ["Text der Web-Fassung", "englisch"] }`; ein drittes Feld nennt den ganzen Satz mit Platzhaltern, wenn nur ein Teil ersetzt wird. */
export const webTexts = () => JSON.parse(readFileSync(new URL('../src/web/texte.json', import.meta.url), 'utf8'));

/** Ganze Sätze dürfen auch mitten in einer Vorlage stehen, einzelne Wörter nur als vollständiges Literal. */
export function swapTexts(code, texts) {
  let out = code;
  for (const [from, [to]] of Object.entries(texts)) {
    if (!out.includes(from)) continue;
    out = /\s/.test(from) ? out.split(from).join(to) : out.split(`'${from}'`).join(`'${to}'`);
  }
  return out;
}

export const webDict = (texts) => Object.fromEntries(Object.values(texts).map(([de, en, key]) => [key ?? de, en]));

/** Speicher gesperrt (fremder Rahmen, strenge Browser): Ersatz, der das Neuladen der Seite im Fensternamen übersteht. */
const STORAGE = `(function(){
  function ok(n){try{window[n].getItem('vp');return true}catch(e){return false}}
  if(ok('localStorage')&&ok('sessionStorage'))return;
  var all;try{all=JSON.parse(window.name)}catch(e){}
  if(!all||!all.vp)all={vp:1,l:{},s:{}};
  function make(k){var d=all[k];function keep(){window.name=JSON.stringify(all)}
    return {getItem:function(n){return Object.prototype.hasOwnProperty.call(d,n)?d[n]:null},setItem:function(n,v){d[n]=String(v);keep()},removeItem:function(n){delete d[n];keep()},
      clear:function(){all[k]=d={};keep()},key:function(i){var n=Object.keys(d)[i];return n===undefined?null:n},get length(){return Object.keys(d).length}}}
  Object.defineProperty(window,'localStorage',{value:make('l'),configurable:true});
  Object.defineProperty(window,'sessionStorage',{value:make('s'),configurable:true});
})();`;

export function webPlugin(on = isWeb()) {
  const texts = on ? webTexts() : {};
  return {
    name: 'vault-web',
    enforce: 'pre',
    transform(code, id) {
      const file = id.replace(/\\/g, '/').split('?')[0];
      if (!on || !/\/src\/(?!i18n\/|web\/).*\.ts$/.test(file) || /\.test\.ts$/.test(file)) return null;
      let out = swapTexts(code, texts);
      // Die Aufnahmen echter Schusswaffen kommen gar nicht erst ins Paket
      if (file.endsWith('/src/audio/shotSamples.ts')) out = out.replace(/import\.meta\.glob<string>\([^;]*\)/, '({} as Record<string, string>)');
      return out === code ? null : { code: out, map: null };
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!on) return html;
        return html.replace('/src/main.ts', '/src/web/start.ts').replace('<title>', () => `<script>${STORAGE}</script>\n  <title>`);
      },
    },
    /** Das eigentliche Spiel lädt schon, während der Einstieg noch auf die Schnittstelle wartet. */
    generateBundle: {
      order: 'post',
      handler(_o, bundle) {
        if (!on) return;
        const main = Object.values(bundle).find((c) => c.type === 'chunk' && c.facadeModuleId?.replace(/\\/g, '/').endsWith('/src/main.ts'));
        const page = bundle['index.html'];
        if (main && page) page.source = String(page.source).replace('</title>', `</title>\n  <link rel="modulepreload" crossorigin href="./${main.fileName}">`);
      },
    },
  };
}
