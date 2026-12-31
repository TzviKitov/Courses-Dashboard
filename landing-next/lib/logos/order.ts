/** True for the Jerusalem municipality logo (matched by its name in the logo library). */
export function isMunicipalityLogo(name: string | undefined | null): boolean {
  if (!name) return false;
  return /עיריית\s*ירושלים|עירית\s*ירושלים|עיריה\s*ירושלים|jerusalem\s*municipality|municipality\s*of\s*jerusalem/i.test(name);
}

/**
 * Agreed rule: when the Jerusalem municipality logo is chosen it is always first, which puts it
 * at the far top-left of the logo strip. The rest keep the order they were chosen in.
 */
export function municipalityFirst<T extends { name?: string | null }>(logos: T[]): T[] {
  const first = logos.filter((l) => isMunicipalityLogo(l.name));
  const rest = logos.filter((l) => !isMunicipalityLogo(l.name));
  return [...first, ...rest];
}
