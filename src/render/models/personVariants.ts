export type BodyShape = 'slim' | 'normal' | 'stocky' | 'short' | 'tall';

export interface BodyShapeSpec {
  id: BodyShape;
  widthFactor: number;
  depthFactor: number;
  heightFactor: number;
}

export const BODY_SHAPES: Record<BodyShape, BodyShapeSpec> = {
  slim: { id: 'slim', widthFactor: 0.88, depthFactor: 0.9, heightFactor: 1.0 },
  normal: { id: 'normal', widthFactor: 1.0, depthFactor: 1.0, heightFactor: 1.0 },
  stocky: { id: 'stocky', widthFactor: 1.15, depthFactor: 1.2, heightFactor: 1.0 },
  short: { id: 'short', widthFactor: 0.96, depthFactor: 0.96, heightFactor: 0.92 },
  tall: { id: 'tall', widthFactor: 1.02, depthFactor: 1.02, heightFactor: 1.07 },
};

export const BODY_SHAPE_LIST: readonly BodyShape[] = ['slim', 'normal', 'stocky', 'short', 'tall'];

/** 6 unterscheidbare Hauttöne gemäß A54. */
export const SKIN_TONES: readonly number[] = [
  0xe8bfa0, // hell-nordisch
  0xd9a886, // hell-warm
  0xc9916b, // mittel-golden
  0xb57f58, // oliv / mediterran
  0x8e5d3e, // braun
  0x64402c, // dunkelbraun
];

/** 8 Haarfarben gemäß A54. */
export const HAIR_COLORS: readonly number[] = [
  0x1d1a1c, // tiefschwarz
  0x35251b, // dunkelbraun
  0x583824, // kastanie
  0x804228, // kupferrot
  0xc29854, // honigblond
  0xa8966e, // aschblond
  0x767d87, // salz-pfeffer
  0xc2cad4, // silberweiß
];

export const HAIR_STYLE_COUNT = 6;

export type HeadAccessory = 'none' | 'glasses' | 'beard' | 'headscarf';

export type CivArchetype =
  | 'businesswoman'
  | 'banker'
  | 'pensioner'
  | 'student'
  | 'craftsman'
  | 'croupier'
  | 'restorer'
  | 'tourist'
  | 'eveningGuest'
  | 'technician';

export const CIV_ARCHETYPES: readonly CivArchetype[] = [
  'businesswoman',
  'banker',
  'pensioner',
  'student',
  'craftsman',
  'croupier',
  'restorer',
  'tourist',
  'eveningGuest',
  'technician',
];

export const CIV_ARCHETYPE_LABELS: Record<CivArchetype, string> = {
  businesswoman: 'Geschäftsfrau',
  banker: 'Banker',
  pensioner: 'Rentner',
  student: 'Studentin',
  craftsman: 'Handwerker',
  croupier: 'Croupier',
  restorer: 'Restauratorin',
  tourist: 'Touristin',
  eveningGuest: 'Abendgast',
  technician: 'Techniker',
};

export type GuardArchetype = 'standard' | 'heavy' | 'supervisor';

export const GUARD_ARCHETYPES: readonly GuardArchetype[] = ['standard', 'heavy', 'supervisor'];

export const GUARD_ARCHETYPE_LABELS: Record<GuardArchetype, string> = {
  standard: 'Standard-Wache',
  heavy: 'Schwere Wache',
  supervisor: 'Aufsicht',
};

export interface CivilianAppearance {
  archetype: CivArchetype;
  bodyShape: BodyShape;
  skinColor: number;
  hairColor: number;
  hairStyle: number;
  accessory: HeadAccessory;
  paletteIndex: number;
  variantSubIndex: number;
}

export interface GuardAppearance {
  archetype: GuardArchetype;
  bodyShape: BodyShape;
  skinColor: number;
  hairColor: number;
  hairStyle: number;
  accessory: Exclude<HeadAccessory, 'headscarf'>;
}

export interface PoliceAppearance {
  bodyShape: BodyShape;
  skinColor: number;
  hairColor: number;
  accessory: 'none' | 'glasses' | 'beard';
}

export function hashPersonSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const MISSION_CIV_POOLS: Record<string, readonly CivArchetype[]> = {
  'm00-probelauf': ['technician', 'craftsman', 'banker', 'businesswoman', 'student'],
  'm01-lindenhof': ['banker', 'businesswoman', 'pensioner', 'student', 'technician', 'tourist'],
  'm02-konvoi': ['technician', 'craftsman', 'tourist', 'student'],
  'm03-kronberg': ['eveningGuest', 'restorer', 'businesswoman', 'banker', 'tourist', 'pensioner'],
  'm04-sektor4': ['technician', 'craftsman', 'businesswoman', 'banker', 'student'],
  'm05-vandenberg': ['banker', 'businesswoman', 'technician', 'eveningGuest', 'pensioner', 'student'],
  'm06-coldvault': ['technician', 'craftsman', 'restorer', 'businesswoman'],
  'm07-mirage': ['eveningGuest', 'croupier', 'tourist', 'businesswoman', 'banker', 'student'],
  'm08-belvedere': ['restorer', 'tourist', 'pensioner', 'student', 'eveningGuest', 'businesswoman'],
  'm09-muenzamt': ['craftsman', 'technician', 'banker', 'businesswoman', 'pensioner'],
  's09-hotel': ['eveningGuest', 'businesswoman', 'tourist', 'banker', 'pensioner'],
  'm10-reserve': ['banker', 'businesswoman', 'technician', 'eveningGuest', 'pensioner', 'restorer'],
};

function inferIdHint(civId: string): CivArchetype | null {
  const id = civId.toLowerCase();
  if (id.includes('croup') || id.includes('dealer') || id.includes('kellner') || id.includes('bar')) return 'croupier';
  if (id.includes('restaur') || id.includes('kurat') || id.includes('atelier')) return 'restorer';
  if (id.includes('reinig') || id.includes('handwerk') || id.includes('werk') || id.includes('hausmeister')) return 'craftsman';
  if (id.includes('tech') || id.includes('server') || id.includes('wartung')) return 'technician';
  if (id.includes('rentner')) return 'pensioner';
  if (id.includes('student')) return 'student';
  if (id.includes('schneider')) return 'restorer';
  if (/arbeiter|lager|fahrer|paket|drucker/.test(id) && !id.includes('sach')) return 'craftsman';
  if (/leiter|verkäuf|pfand|gold|juwel|rezep|sachb|operator/.test(id)) return 'banker';
  if (id.includes('schalt') || id.includes('kass') || id.includes('buero') || id.includes('desk')) return 'banker';
  if (id.includes('vip') || id.includes('gast') || id.includes('lounge')) return 'eveningGuest';
  if (id.includes('tour') || id.includes('besuch')) return 'tourist';
  return null;
}

/** Geschlecht aus der Bezeichnung im Level: „Kassiererin“, „Kundin“, „Croupière“ gegen „Kassierer“, „Kunde“. */
function idIsFemale(civId: string): boolean | null {
  const word = civId.toLowerCase().split(' ')[0];
  if (/(in|ère|frau|kraft)$/.test(word)) return true;
  if (/^(gast|zimmergast|operator|besucher)$/.test(word)) return null;
  return /(er|or|de|bote|ist|ier|beamter|schmied|keeper|gast)$/.test(word) ? false : null;
}

/** Typen, die als Frau gebaut sind (Bluse, Rock, Handtasche …). */
const FEMALE_TYPES: readonly CivArchetype[] = ['businesswoman', 'restorer', 'student', 'tourist'];

const ARCHETYPE_BODY_PREF: Record<CivArchetype, readonly BodyShape[]> = {
  businesswoman: ['slim', 'normal', 'tall', 'short'],
  banker: ['normal', 'stocky', 'tall', 'slim'],
  pensioner: ['short', 'normal', 'stocky', 'slim'],
  student: ['slim', 'short', 'normal', 'tall'],
  craftsman: ['stocky', 'normal', 'tall', 'short'],
  croupier: ['slim', 'normal', 'tall'],
  restorer: ['normal', 'slim', 'short', 'tall'],
  tourist: ['normal', 'short', 'stocky', 'tall'],
  eveningGuest: ['tall', 'slim', 'normal', 'short'],
  technician: ['stocky', 'normal', 'tall', 'slim'],
};

export function pickCivilianAppearance(
  missionId: string,
  civId: string,
  index: number,
  usedKeys?: Set<string>,
  overrideArchetype?: CivArchetype,
): CivilianAppearance {
  const pool = MISSION_CIV_POOLS[missionId] ?? CIV_ARCHETYPES;
  const hint = inferIdHint(civId);
  const seedBase = hashPersonSeed(`${missionId}:${civId}:${index}`);

  // Deterministische Suche, sodass innerhalb einer Mission nie zweimal dieselbe Kombination entsteht
  for (let attempt = 0; attempt < 36; attempt++) {
    const s = hashPersonSeed(`${seedBase}:try:${attempt}`);
    let archetype = overrideArchetype ?? hint ?? pool[(index + attempt + (s % pool.length)) % pool.length];
    const byId = idIsFemale(civId);
    const female = byId ?? (FEMALE_TYPES.includes(archetype) || (s >>> 21) % 2 === 0);
    if (!overrideArchetype) {
      if (female && archetype === 'banker') archetype = 'businesswoman';
      else if (byId === false && FEMALE_TYPES.includes(archetype)) archetype = (['banker', 'craftsman', 'eveningGuest'] as const)[(index + attempt) % 3];
    }

    const bodyCandidates = ARCHETYPE_BODY_PREF[archetype];
    const bodyShape = bodyCandidates[(index + attempt + (s >>> 3)) % bodyCandidates.length];
    const skinIdx = (index * 5 + attempt + (s >>> 6)) % SKIN_TONES.length;
    const hairColorIdx =
      archetype === 'pensioner'
        ? (attempt % 2 === 0 ? 6 : 7)
        : (index * 3 + attempt + (s >>> 9)) % HAIR_COLORS.length;
    const hairStyle =
      female
        ? [1, 2, 4, 5][(index + attempt + (s >>> 12)) % 4]
        : [0, 1, 3, 5, 0][(index + attempt + (s >>> 12)) % 5];

    const accPool: readonly HeadAccessory[] =
      archetype === 'restorer'
        ? ['none'] // trägt bereits Schutzbrille
        : archetype === 'student' || archetype === 'technician'
          ? ['none', 'glasses'] // haben Mütze/Helm
          : archetype === 'pensioner'
            ? ['glasses', 'beard', 'none']
            : female ? ['none', 'glasses', 'none', 'headscarf'] : ['none', 'glasses', 'beard'];
    const picked = accPool[(index + attempt + (s >>> 15)) % accPool.length];
    const accessory: HeadAccessory = female && picked === 'beard' ? 'glasses' : picked;
    const paletteIndex = (index + attempt + (s >>> 18)) % 3;

    const comboKey = `${archetype}|${bodyShape}|${skinIdx}|${hairStyle}|${hairColorIdx}|${accessory}|${paletteIndex}`;
    if (!usedKeys || !usedKeys.has(comboKey)) {
      usedKeys?.add(comboKey);
      return {
        archetype,
        bodyShape,
        skinColor: SKIN_TONES[skinIdx],
        hairColor: HAIR_COLORS[hairColorIdx],
        hairStyle,
        accessory,
        paletteIndex,
        variantSubIndex: (index + (s >>> 20)) % 2,
      };
    }
  }

  return {
    archetype: overrideArchetype ?? pool[index % pool.length],
    bodyShape: BODY_SHAPE_LIST[index % BODY_SHAPE_LIST.length],
    skinColor: SKIN_TONES[index % SKIN_TONES.length],
    hairColor: HAIR_COLORS[index % HAIR_COLORS.length],
    hairStyle: index % HAIR_STYLE_COUNT,
    accessory: 'none',
    paletteIndex: index % 3,
    variantSubIndex: index % 2,
  };
}

export function pickGuardAppearance(
  missionId: string,
  guardId: string,
  index: number,
  hasBadge: boolean,
  usedKeys?: Set<string>,
  overrideArchetype?: GuardArchetype,
): GuardAppearance {
  const lower = guardId.toLowerCase();
  const isVaultOrHeavy =
    lower.includes('tresor') ||
    lower.includes('vault') ||
    lower.includes('schwer') ||
    lower.includes('tor') ||
    lower.includes('kai') ||
    lower.includes('dach');
  const isSupervisor =
    hasBadge ||
    lower.includes('chef') ||
    lower.includes('leiter') ||
    lower.includes('aufsicht') ||
    lower.includes('buero') ||
    lower.includes('zentrale');

  const seedBase = hashPersonSeed(`${missionId}:guard:${guardId}:${index}`);
  for (let attempt = 0; attempt < 24; attempt++) {
    const s = hashPersonSeed(`${seedBase}:try:${attempt}`);
    const defaultType: GuardArchetype = isVaultOrHeavy
      ? 'heavy'
      : isSupervisor
        ? 'supervisor'
        : GUARD_ARCHETYPES[(index + (s % 3)) % GUARD_ARCHETYPES.length];
    const archetype = overrideArchetype ?? defaultType;

    const bodyCandidates: readonly BodyShape[] =
      archetype === 'heavy'
        ? ['stocky', 'tall']
        : archetype === 'supervisor'
          ? ['slim', 'normal', 'tall']
          : ['normal', 'tall', 'short', 'slim'];
    const bodyShape = bodyCandidates[(index + attempt + (s >>> 3)) % bodyCandidates.length];
    const skinIdx = (index * 5 + attempt + (s >>> 6)) % SKIN_TONES.length;
    const hairIdx = (index * 3 + attempt + (s >>> 9)) % HAIR_COLORS.length;
    const hairStyle = (index + attempt + (s >>> 12)) % 3;
    const accPool: readonly Exclude<HeadAccessory, 'headscarf'>[] =
      archetype === 'supervisor' ? ['glasses', 'none', 'beard'] : ['none', 'beard', 'glasses'];
    const accessory = accPool[(index + attempt + (s >>> 15)) % accPool.length];

    const key = `${archetype}|${bodyShape}|${skinIdx}|${hairIdx}|${accessory}`;
    if (!usedKeys || !usedKeys.has(key)) {
      usedKeys?.add(key);
      return {
        archetype,
        bodyShape,
        skinColor: SKIN_TONES[skinIdx],
        hairColor: HAIR_COLORS[hairIdx],
        hairStyle,
        accessory,
      };
    }
  }

  return {
    archetype: overrideArchetype ?? GUARD_ARCHETYPES[index % GUARD_ARCHETYPES.length],
    bodyShape: BODY_SHAPE_LIST[(index + 1) % BODY_SHAPE_LIST.length],
    skinColor: SKIN_TONES[index % SKIN_TONES.length],
    hairColor: HAIR_COLORS[index % HAIR_COLORS.length],
    hairStyle: index % 3,
    accessory: 'none',
  };
}

export function pickPoliceAppearance(
  missionId: string,
  unitId: string,
  index: number,
  isPatrol: boolean,
): PoliceAppearance {
  const s = hashPersonSeed(`${missionId}:police:${unitId}:${index}`);
  const patrolShapes: readonly BodyShape[] = ['normal', 'tall', 'stocky', 'slim'];
  const swatShapes: readonly BodyShape[] = ['stocky', 'tall', 'normal'];
  const pool = isPatrol ? patrolShapes : swatShapes;
  return {
    bodyShape: pool[(index + (s >>> 2)) % pool.length],
    skinColor: SKIN_TONES[(index + (s >>> 5)) % SKIN_TONES.length],
    hairColor: HAIR_COLORS[(index + (s >>> 8)) % HAIR_COLORS.length],
    accessory: isPatrol ? (['none', 'glasses', 'beard'] as const)[(index + (s >>> 11)) % 3] : 'none',
  };
}
