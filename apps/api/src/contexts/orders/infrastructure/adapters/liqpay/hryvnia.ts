export const toHryvnia = (kopiyky: number): string => {
  if (!Number.isInteger(kopiyky) || kopiyky < 0) {
    throw new Error(
      `an amount must be non-negative integer kopiyky, got ${kopiyky}`,
    );
  }

  const whole = Math.trunc(kopiyky / 100);
  const remainder = kopiyky % 100;

  return `${whole}.${String(remainder).padStart(2, '0')}`;
};

export const toKopiyky = (hryvnia: string | number): number => {
  const amount = typeof hryvnia === 'number' ? hryvnia : Number(hryvnia);

  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(
      `an amount must be a non-negative number, got ${String(hryvnia)}`,
    );
  }

  return Math.round(amount * 100);
};
