const GAME_FAMILY_ALIASES: Array<[string, RegExp]> = [
  ['minecraft', /minecraft|\b(?:paper(?:mc)?|purpur|spigot|bukkit|fabric|forge|neoforge|velocity|waterfall|bedrock|bds)\b/],
  ['fivem', /fivem|five\s*m|citizenfx|cfx/],
  ['ark', /\bark\b|survival evolved|ark ascended/],
  ['arma-reforger', /arma\s*reforger|reforger/],
  ['hytale', /hytale/],
];

function valueText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (!value || typeof value !== 'object') return '';
  const item = value as Record<string, unknown>;
  const nested = item.attributes ?? item.data;
  return [item.name, item.egg_name, item.nest_name, item.identifier, item.id, item.slug, nested, item.egg, item.nest]
    .map((x) => typeof x === 'object' ? valueText(x) : typeof x === 'string' || typeof x === 'number' ? String(x) : '')
    .filter(Boolean).join(' ');
}

export function detectGameFamily(...values: unknown[]): string | null {
  const haystack = values.map(valueText).join(' ').toLowerCase();
  if (!haystack.trim()) return null;
  return GAME_FAMILY_ALIASES.find(([, pattern]) => pattern.test(haystack))?.[0] ?? null;
}

export function displayGameMetadata(value: unknown, fallback: string): string {
  if (value && typeof value === 'object') {
    const item = value as Record<string, unknown>;
    const related = item.attributes ?? item.data;
    if (related && related !== value) return displayGameMetadata(related, fallback);
    for (const key of ['name', 'egg_name', 'nest_name', 'slug', 'identifier']) {
      if (typeof item[key] === 'string' && item[key]) return item[key] as string;
    }
  }
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}
