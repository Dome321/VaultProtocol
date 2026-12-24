export const OWN_NAMES: Record<string, string>;
export const BRANDS: RegExp;
export function isPublic(): boolean;
export function editionPlugin(on?: boolean): { name: string; enforce: 'pre'; transform(code: string, id: string): { code: string; map: null } | null };
export function isDemo(): boolean;
export const LEVEL: RegExp;
export function demoGuard(): import('vite').Plugin;
