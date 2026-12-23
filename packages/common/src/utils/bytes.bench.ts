import { bench, describe } from "vitest";
import { isHex } from "./bytes";

function isHexNumber(value?: string) {
  if (!value || value.length % 2) return false;
  return !Number.isNaN(Number(value.startsWith("0x") ? value : `0x${value}`));
}

const HEX_CHARSET = new Set("0123456789abcdefABCDEF");
function isHexChar(value: string) {
  if (!value || value.length % 2) return false;

  const valueSet = new Set(value);
  for (const c of valueSet) {
    if (!HEX_CHARSET.has(c)) return false;
  }

  return true;
}

// Vary the inputs and consume the results, otherwise the JIT can optimize the
// measured calls away and report misleading numbers.
const HEX_CHARS = "0123456789abcdef";
const inputs = Array.from({ length: 1024 }, (_, i) => {
  let value = "";
  for (let j = 0; j < 72; j++) value += HEX_CHARS[Math.floor(Math.random() * 16)];
  return i % 2 === 0 ? value : `${value}tt`;
});

function countValid(check: (value: string) => boolean) {
  let count = 0;
  for (const input of inputs) {
    if (check(input)) count++;
  }

  if (count !== inputs.length / 2) throw new Error("Unexpected number of valid hex strings.");
}

describe("Hex string checking", () => {
  bench("Using charset", () => countValid(isHexChar));
  bench("Using number constructor", () => countValid(isHexNumber));
  bench("Current implementation (regex)", () => countValid(isHex));
});
