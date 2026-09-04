export const numberFromInput = (raw: string): number | undefined => {
  const trimmed = raw.trim();

  if (trimmed === '') {
    return undefined;
  }

  const value = Number(trimmed);

  return Number.isFinite(value) ? value : undefined;
};
