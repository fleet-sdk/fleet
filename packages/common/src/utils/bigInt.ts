import type { Amount } from "../types";
import { first } from "./array";
import { isEmpty, isUndefined } from "./assertions";

type NumberLike = string | number | bigint | boolean;

export const _0n = BigInt(0);
export const _1n = BigInt(1);
export const _2n = BigInt(2);
export const _7n = BigInt(7);
export const _10n = BigInt(10);
export const _63n = BigInt(63);
export const _127n = BigInt(127);
export const _128n = BigInt(128);

/**
 * Ensure that the given value is a bigint
 * @param number
 */
export function ensureBigInt(number: NumberLike): bigint {
  return typeof number === "bigint" ? number : BigInt(number);
}

type ParsingOptions = {
  /**
   * Number of decimals. If undefined, all decimal places are kept.
   */
  decimals?: number;

  /**
   * Decimal mark char.
   * Default: either `.` or `,`
   */
  decimalMark?: string;
};

const DIGITS_PATTERN = /^\d*$/;
const DEFAULT_DECIMAL_MARKS = /[.,]/;

/**
 * Parse a decimal string into a bigint with options
 * @param input
 * @param options
 * Decimal places beyond `options.decimals` are truncated; if `options.decimals`
 * is undefined, all decimal places are kept. Empty or blank strings return `0n`.
 * @throws if `input` is not a valid decimal number.
 *
 * @example
 * undecimalize("129.8379183", { decimals: 9 }) // 129837918300n
 * undecimalize("1", { decimals: 2 }) // 100n
 * undecimalize("1", 2) // 100n
 * undecimalize("1,5", 2) // 150n
 * undecimalize("1.239", 2) // 123n
 * undecimalize("1.239") // 1239n
 */
export function undecimalize(input: string, options?: ParsingOptions | number): bigint {
  const value = input?.trim();
  if (!value) return _0n;

  const opt = typeof options === "number" ? { decimals: options } : options;
  const decimals = opt?.decimals;
  const fragments = value.split(opt?.decimalMark || DEFAULT_DECIMAL_MARKS);
  if (fragments.length > 2) throw new Error("Invalid numeric string.");

  let [integer, decimal = ""] = fragments;
  const negative = integer.startsWith("-");
  if (negative) integer = integer.slice(1);

  if ((!integer && !decimal) || !DIGITS_PATTERN.test(integer) || !DIGITS_PATTERN.test(decimal)) {
    throw new Error("Invalid numeric string.");
  }

  if (decimals !== undefined) decimal = decimal.slice(0, decimals).padEnd(decimals, "0");
  const result = BigInt((integer || "0") + decimal);
  return negative ? -result : result;
}

type FormattingOptions = {
  /**
   * Number of decimals.
   */
  decimals: number;

  /**
   * Thousand mark char.
   */
  thousandMark?: string;

  /**
   * Decimal mark char.
   * Default: `.`
   */
  decimalMark?: string;
};

/**
 * Format a bigint into a decimal string with options
 * @param value
 * @param options
 *
 * @example
 * decimalize(129837918300n, { decimals: 9 }) // "129.8379183"
 * decimalize(100n, { decimals: 2 }) // "1"
 */
export function decimalize(value: Amount, options?: FormattingOptions | number): string {
  value = ensureBigInt(value);
  if (!options) {
    return value.toString();
  }

  options = typeof options === "number" ? { decimals: options } : options;
  options.decimals = options.decimals || 0;
  options.decimalMark = options.decimalMark || ".";

  const pow = _10n ** BigInt(options.decimals);
  const integer = value / pow;
  const decimal = value - integer * pow;

  return buildFormattedDecimal(integer.toString(10), decimal.toString(10), options);
}

/**
 * Calculates the percentage of a bigint value with a specified precision.
 *
 * @param value - The input value to calculate the percentage of
 * @param percentage - The percentage to calculate (e.g., 5n for 5%)
 * @param precision - The number of decimal places for the percentage (defaults to 2n)
 * @returns The calculated percentage of the input value
 *
 * @example
 * For 5% of 200 with 2 decimal places:
 * percent(200n, 5n) // returns 10n
 */
export function percent(value: bigint, percentage: bigint, precision = _2n): bigint {
  return (value * percentage) / _10n ** precision;
}

function buildFormattedDecimal(
  integer: string,
  decimal: string,
  options: FormattingOptions
): string {
  const int = addThousandMarks(integer, options.thousandMark);
  const dec = stripTrailingZeros(decimal.padStart(options.decimals, "0"));
  if (dec) return `${int}${options.decimalMark}${dec}`;
  return int;
}

function addThousandMarks(value: string, mark?: string): string {
  if (!mark) {
    return value;
  }

  return value.replace(/\B(?=(\d{3})+(?!\d))/g, mark);
}

function stripTrailingZeros(value: string): string {
  if (!value.endsWith("0")) {
    return value;
  }

  return value.replace(/\.?0+$/, "");
}

/**
 * Sum a collection of numbers by a given iteratee
 * @param collection
 * @param iteratee
 * @param condition
 *
 * @example
 * ```
 * const values = [
 *  { key: 1, value: 100n },
 *  { key: 2, value: 200n },
 *  { key: 3, value: 300n },
 *  { key: 4, value: 400n },
 *  ];
 *
 *  sumBy(values, x => x.value) // 1000n
 *  sumBy(values, x => x.value, x => x.key < 0) // 0n
 *  sumBy(values, x => x.value, x => x.key % 2 === 0) // 600n
 */
export function sumBy<T>(
  collection: readonly T[],
  iteratee: (value: T) => bigint,
  condition?: (value: T) => boolean
): bigint {
  let acc = _0n;
  if (isEmpty(collection)) {
    return acc;
  }

  for (const item of collection) {
    if (isUndefined(condition) || condition(item)) {
      acc += iteratee(item);
    }
  }

  return acc;
}

/**
 * Get the minimum value from a collection of numbers
 * @param numbers
 */
export function min<T extends bigint | number>(...numbers: T[]): T {
  let min = first(numbers);

  for (const num of numbers) {
    if (num < min) {
      min = num;
    }
  }

  return min;
}

/**
 * Get the maximum value from a collection of numbers
 * @param numbers
 */
export function max<T extends bigint | number>(...numbers: T[]): T {
  let max = first(numbers);

  for (const num of numbers) {
    if (num > max) {
      max = num;
    }
  }

  return max;
}
