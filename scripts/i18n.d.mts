export interface TextSite { start: number; end: number; segs: { key?: string }[] }
export function collect(file: string, code: string): TextSite[];
export function translate(file: string, code: string, dict: Record<string, string>, missing?: Set<string>): string | null;
export function dictFor(file: string, dict: Record<string, string>, names: Record<string, string>): Record<string, string>;
export function i18nPlugin(dict: Record<string, string>, names?: Record<string, string>, wanted?: RegExp): { name: string; enforce: 'pre'; transform(code: string, id: string): { code: string; map: null } | null };
