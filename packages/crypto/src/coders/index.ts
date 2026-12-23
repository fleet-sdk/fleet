import {
  base58 as base58Coder,
  base58check as base58checkCoder,
  base64 as base64Coder
} from "@scure/base";
import { sha256 } from "../hashes";
import type { BytesCoder } from "../types";

export const base58check = base58checkCoder(sha256);
// `@scure/base` is pinned to 2.3.0 because 2.4+ rejects base58 payloads larger than 2048 bytes,
// while P2S addresses embed the whole ErgoTree, which can exceed that limit.
// https://github.com/paulmillr/scure-base/issues/58
export const base58 = base58Coder as BytesCoder;
export const base64 = base64Coder as BytesCoder;

export { hex } from "./hex";
export { utf8 } from "./utf8";
export { bigintBE } from "./bigintBE";
