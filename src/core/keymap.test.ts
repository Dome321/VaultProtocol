import { describe, expect, it } from 'vitest';
import { ACTIONS, codeOf, loadKeymap, rebind, translate } from './keymap';

describe('Tastenbelegung', () => {
  it('lässt ohne Änderung jede Taste, wie sie ist', () => {
    for (const a of ACTIONS) expect(translate({}, a.code)).toBe(a.code);
    expect(translate({}, 'Escape')).toBe('Escape');
    expect(translate({}, 'KeyP')).toBe('KeyP');
  });

  it('legt eine Aktion um, die alte Taste tut danach nichts mehr', () => {
    const m = rebind({}, 'use', 'KeyX');
    expect(translate(m, 'KeyX')).toBe('KeyF');
    expect(translate(m, 'KeyF')).toBeNull();
  });

  it('tauscht, wenn die Taste schon vergeben ist, und findet zum Standard zurück', () => {
    const m = rebind({}, 'use', 'KeyE');
    expect(translate(m, 'KeyE')).toBe('KeyF');
    expect(translate(m, 'KeyF')).toBe('KeyE');
    expect(rebind(m, 'use', 'KeyF')).toEqual({});
  });

  it('nimmt Esc, Enter, Pfeile und Ziffern nicht an', () => {
    for (const c of ['Escape', 'Enter', 'ArrowUp', 'Digit1', 'F5', '']) expect(rebind({}, 'jump', c)).toEqual({});
  });

  it('übersteht kaputte und doppelte Einträge', () => {
    expect(loadKeymap('{kaputt')).toEqual({});
    expect(loadKeymap('[1]')).toEqual({});
    expect(loadKeymap('{"use":5,"jump":"Escape","fliegen":"KeyX"}')).toEqual({});
    expect(loadKeymap('{"use":"KeyX","jump":"KeyX"}')).toEqual({});
    expect(codeOf(loadKeymap('{"use":"KeyX"}'), 'use')).toBe('KeyX');
  });
});
