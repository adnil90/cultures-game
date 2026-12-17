export const titleKey = 'pack:title';

export function termKey(kind: string, code: string): string {
  return `pack:${kind}.${code}`;
}

export function cardNameKey(card: string): string {
  return `pack:card.${card}.name`;
}

export function cardTextKey(card: string): string {
  return `pack:card.${card}.text`;
}
