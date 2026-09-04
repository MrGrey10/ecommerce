import { describe, expect, it } from 'vitest';
import { numberFromInput } from './numeric';

describe('numberFromInput', () => {
  it('reads a whole number', () => {
    expect(numberFromInput('1000')).toBe(1000);
  });

  it('reads a decimal, because a weight in grams is one', () => {
    expect(numberFromInput('3.75')).toBe(3.75);
  });

  it('reads a negative number, leaving the range to the schema', () => {
    expect(numberFromInput('-5')).toBe(-5);
  });

  it('treats an empty field as no value rather than as zero', () => {
    expect(numberFromInput('')).toBeUndefined();
  });

  it('treats a blank field as no value', () => {
    expect(numberFromInput('   ')).toBeUndefined();
  });

  it('treats an unparseable field as no value rather than as NaN', () => {
    expect(numberFromInput('abc')).toBeUndefined();
  });

  it('refuses a partly numeric string instead of reading its prefix', () => {
    expect(numberFromInput('12abc')).toBeUndefined();
  });

  it('refuses infinity', () => {
    expect(numberFromInput('Infinity')).toBeUndefined();
  });

  it('does not scale or round the value it read', () => {
    expect(numberFromInput('4599000')).toBe(4599000);
  });
});
