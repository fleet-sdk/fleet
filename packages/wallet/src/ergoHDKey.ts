import { isHex } from "@fleet-sdk/common";
import { ErgoAddress } from "@fleet-sdk/core";
import { base58check, hex } from "@fleet-sdk/crypto";
import { HDKey } from "@scure/bip32";
import { mnemonicToSeed, mnemonicToSeedSync } from "@scure/bip39";

/**
 * Ergo derivation path at change level
 */
export const ERGO_CHANGE_PATH = "m/44'/429'/0'/0";

export type FromMnemonicOptions = {
  passphrase?: string;
  path?: string;
};

export type HDKeyOptions = {
  depth?: number;
  index?: number;
  parentFingerprint?: number;
  chainCode?: Uint8Array;
};

export type PrivateKeyOptions = HDKeyOptions & {
  privateKey: Uint8Array;
};

export type PublicKeyOptions = HDKeyOptions & {
  publicKey: Uint8Array;
};

type ExtendedErgoKey = ErgoHDKey & { chainCode: Uint8Array };
type FullErgoKey = ErgoHDKey & {
  privateKey: Uint8Array;
};
type NeuteredErgoKey = Omit<ErgoHDKey, "privateKey" | "extendedPrivateKey">;

export class ErgoHDKey {
  readonly #root: HDKey;
  #address?: ErgoAddress;

  constructor(keyOrOpt: HDKey | PrivateKeyOptions | PublicKeyOptions) {
    const privateKey = "privateKey" in keyOrOpt ? keyOrOpt.privateKey : undefined;
    const publicKey = "publicKey" in keyOrOpt ? keyOrOpt.publicKey : undefined;
    this.#root = new HDKey({
      depth: keyOrOpt.depth,
      index: keyOrOpt.index,
      parentFingerprint: keyOrOpt.parentFingerprint,
      versions: keyOrOpt instanceof HDKey ? { ...keyOrOpt.versions } : undefined,
      chainCode: keyOrOpt.chainCode ? new Uint8Array(keyOrOpt.chainCode) : undefined,
      privateKey: privateKey ? new Uint8Array(privateKey) : undefined,
      publicKey: !privateKey && publicKey ? new Uint8Array(publicKey) : undefined
    });
  }

  get publicKey(): Uint8Array {
    const bytes = this.#root.publicKey;
    /* v8 ignore next -- @preserve */
    if (!bytes) throw new Error("Missing public key.");
    return new Uint8Array(bytes);
  }

  /** Returns a caller-owned copy. Wipe it after use. */
  get privateKey(): Uint8Array | undefined {
    return this.#root.privateKey?.slice();
  }

  get chainCode(): Uint8Array | undefined {
    return this.#root.chainCode?.slice();
  }

  get extendedPublicKey(): string {
    return this.#root.publicExtendedKey;
  }

  get extendedPrivateKey(): string {
    return this.#root.privateExtendedKey;
  }

  get index(): number {
    return this.#root.index;
  }

  get depth(): number {
    return this.#root.depth;
  }

  get address(): ErgoAddress {
    if (!this.#address) {
      this.#address = ErgoAddress.fromPublicKey(this.publicKey);
    }

    return this.#address;
  }

  static async fromMnemonic(mnemonic: string, options?: FromMnemonicOptions): Promise<ErgoHDKey> {
    const seed = await mnemonicToSeed(mnemonic, options?.passphrase);
    return fromOwnedSeed(seed, options?.path);
  }

  static fromMnemonicSync(mnemonic: string, options?: FromMnemonicOptions): ErgoHDKey {
    return fromOwnedSeed(mnemonicToSeedSync(mnemonic, options?.passphrase), options?.path);
  }

  static fromMasterSeed(seed: Uint8Array, path = ERGO_CHANGE_PATH): ErgoHDKey {
    const key = HDKey.fromMasterSeed(seed);
    try {
      return path === "" ? new ErgoHDKey(key) : derivePath(key, path);
    } finally {
      key.wipePrivateData();
    }
  }

  /**
   * Create an ErgoHDKey from an extended key
   * @param encodedKey
   */
  static fromExtendedKey(encodedKey: string): ErgoHDKey;
  /** @deprecated use the default constructor instead */
  static fromExtendedKey(options: PrivateKeyOptions): ErgoHDKey;
  /** @deprecated use the default constructor instead */
  static fromExtendedKey(options: PublicKeyOptions): ErgoHDKey;
  /** @deprecated use the default constructor instead */
  static fromExtendedKey(keyOrOptions: string | PrivateKeyOptions | PublicKeyOptions): ErgoHDKey {
    if (typeof keyOrOptions !== "string") {
      return new ErgoHDKey(keyOrOptions);
    }

    const raw = isHex(keyOrOptions);
    const payload = raw ? hex.decode(keyOrOptions) : base58check.decode(keyOrOptions);
    try {
      if (payload.length !== 78) throw new RangeError("Invalid extended key length.");
      const version = new DataView(
        payload.buffer,
        payload.byteOffset,
        payload.byteLength
      ).getUint32(0);
      const testnet = { public: 0x043587cf, private: 0x04358394 };
      const versions =
        version === testnet.public || version === testnet.private ? testnet : undefined;
      const encoded = raw ? base58check.encode(payload) : keyOrOptions;
      return copyOwnedKey(HDKey.fromExtendedKey(encoded, versions));
    } finally {
      payload.fill(0);
    }
  }

  deriveChild(index: number): ErgoHDKey {
    return copyOwnedKey(this.#root.deriveChild(index));
  }

  derive(path: string): ErgoHDKey {
    return derivePath(this.#root, path);
  }

  wipePrivateData(): NeuteredErgoKey {
    this.#root.wipePrivateData();
    return this;
  }

  isExtended(): this is ExtendedErgoKey {
    return this.#root.chainCode !== null;
  }

  isNeutered(): this is NeuteredErgoKey {
    return this.#root.privateKey === null;
  }

  hasPrivateKey(): this is FullErgoKey {
    return this.#root.privateKey !== null;
  }
}

function fromOwnedSeed(seed: Uint8Array, path?: string) {
  try {
    return ErgoHDKey.fromMasterSeed(seed, path);
  } finally {
    seed.fill(0);
  }
}

function copyOwnedKey(key: HDKey) {
  try {
    return new ErgoHDKey(key);
  } finally {
    key.wipePrivateData();
  }
}

function derivePath(root: HDKey, path: string) {
  const [origin, ...steps] = path.split("/");
  // Let Scure validate each component. Retain the intermediate keys long enough to wipe them.
  let current = root.derive(origin);
  try {
    for (const step of steps) {
      const next = current.derive(`m/${step}`);
      if (current !== root) current.wipePrivateData();
      current = next;
    }
    return new ErgoHDKey(current);
  } finally {
    if (current !== root) current.wipePrivateData();
  }
}
