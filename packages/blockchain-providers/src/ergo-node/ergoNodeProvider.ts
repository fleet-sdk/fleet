import {
  type Amount,
  type Base58String,
  type BlockHeader,
  BlockchainProviderError,
  type BoxId,
  type DataInput,
  FEE_CONTRACT,
  type HexString,
  type NonMandatoryRegisters,
  NotSupportedError,
  type ProverResult,
  type SignedTransaction,
  type TokenId,
  type TransactionId,
  chunk,
  ensureDefaults,
  hasKey,
  orderBy,
  some
} from "@fleet-sdk/common";
import { ErgoAddress, ErgoTree, type Network } from "@fleet-sdk/core";
import { blake2b256, hex } from "@fleet-sdk/crypto";
import type {
  BoxQuery,
  BoxSource,
  BoxWhere,
  ChainProviderBox,
  ChainProviderConfirmedTransaction,
  ChainProviderUnconfirmedTransaction,
  ConfirmedTransactionWhere,
  HeaderQuery,
  IBlockchainProvider,
  TransactionEvaluationResult,
  TransactionQuery,
  TransactionReductionResult,
  UnconfirmedTransactionWhere
} from "../types/blockchainProvider";
import { type ParserLike, type RetryOptions, request } from "../utils/networking";

type MultipleErgoTrees = {
  /** Base16-encoded ErgoTrees */
  ergoTrees?: HexString[];

  /** Base58-encoded addresses or `ErgoAddress` objects */
  addresses?: (Base58String | ErgoAddress)[];
};

export type ErgoNodeBoxWhere = BoxWhere & MultipleErgoTrees;
export type ErgoNodeUnconfirmedTransactionWhere = UnconfirmedTransactionWhere & MultipleErgoTrees;
export type ErgoNodeConfirmedTransactionWhere = ConfirmedTransactionWhere & MultipleErgoTrees;
export type ErgoNodeBoxQuery = BoxQuery<ErgoNodeBoxWhere>;

export type ErgoNodeOptions = {
  /** Base URL of the node's REST API */
  url: string;

  /** Retries rotate through `fallbacks`, the base URLs of other nodes */
  retry?: RetryOptions & { fallbacks?: string[] };

  /**
   * The network of the node, used to turn ErgoTrees into addresses
   * @default Network.Mainnet
   */
  network?: Network;

  parser?: ParserLike;
  httpOptions?: Omit<RequestInit, "body" | "method">;
};

type NodeBox = {
  boxId: BoxId;
  transactionId: TransactionId;
  index: number;
  value: Amount;
  assets: { tokenId: TokenId; amount: Amount }[];
  ergoTree: HexString;
  creationHeight: number;
  additionalRegisters: NonMandatoryRegisters;
};

type IndexedNodeBox = NodeBox & {
  inclusionHeight: number;
  spentTransactionId: string | null;
  /** Position among all boxes of the blockchain */
  globalIndex: number;
};

type NodeInput = NodeBox & { spendingProof: ProverResult };

type NodeTransaction = {
  id: TransactionId;
  inputs: NodeInput[];
  dataInputs: DataInput[];
  outputs: NodeBox[];
};

type IndexedNodeTransaction = NodeTransaction & {
  blockId: HexString;
  inclusionHeight: number;
  timestamp: number;
  index: number;
};

type NodeRequest = { path: string; body?: unknown };
type NodeError = { error: number; reason: string; detail: string | null };

type Take = { take?: number };
type BiMapper<T> = (value: string) => T;
type ErgoTreeMap = Map<HexString, ErgoAddress | undefined>;

const BOXES_PAGE_SIZE = 1000;
const TX_PAGE_SIZE = 50;

/** The highest number that the node accepts */
const NO_LIMIT = 2 ** 31 - 1;

const UNSPENT_BOXES_PATH = "blockchain/box/unspent";
const AMOUNTS_REGEX = /"(value|amount)"(\s*:\s*)(\d+)/g;

// The node writes amounts as JSON numbers, which lose digits above 2^53 when parsed as such.
const LOSSLESS_JSON: ParserLike = {
  parse: (text) => JSON.parse(text.replace(AMOUNTS_REGEX, '"$1"$2"$3"')),
  stringify: (value) => JSON.stringify(value, (_, v) => (typeof v === "bigint" ? v.toString() : v))
};

/**
 * Reads the blockchain from an Ergo node. The node must be version 6.0.1 or later, maintain the
 * extra index (`ergo.node.extraIndex = true`), and hold the UTXO set, as it does by default. One with
 * `ergo.node.stateType = "digest"` neither receives the mempool of the network nor checks the inputs
 * of a transaction.
 */
export class ErgoNodeProvider<I = bigint> implements IBlockchainProvider<I> {
  #options: ErgoNodeOptions;
  #biMapper: BiMapper<I>;

  constructor(url: string);
  constructor(options: ErgoNodeOptions);
  constructor(optOrUrl: ErgoNodeOptions | string) {
    this.#biMapper = (value) => BigInt(value) as I;
    this.#options = typeof optOrUrl === "string" ? { url: optOrUrl } : { ...optOrUrl };
  }

  setUrl(url: string): ErgoNodeProvider<I> {
    this.#options.url = url;
    return this;
  }

  setBigIntMapper<M>(mapper: BiMapper<M>): ErgoNodeProvider<M> {
    this.#biMapper = mapper as unknown as BiMapper<I>;
    return this as unknown as ErgoNodeProvider<M>;
  }

  async *streamBoxes(query: ErgoNodeBoxQuery & Take): AsyncGenerator<ChainProviderBox<I>[]> {
    const { where, from = "blockchain+mempool", take = BOXES_PAGE_SIZE } = query;
    const boxId = normalize(where.boxId);
    const tokenId = normalize(where.tokenId);
    const templateHash = normalize(where.templateHash);
    assertPageSize(take);

    const ergoTrees = mapErgoTrees(where);
    const matches = createBoxFilter({ boxId, tokenId, templateHash }, ergoTrees);
    const isNew = createUniqueFilter<NodeBox>((box) => box.boxId);

    const pages = boxId
      ? this.#findBox(boxId, from)
      : this.#pageBoxes(createBoxRequests({ tokenId, templateHash }, ergoTrees), from, take);

    for await (const page of pages) {
      const boxes = page.filter((box) => matches(box) && isNew(box));
      if (some(boxes)) yield boxes.map((box) => mapIndexedBox(box, this.#biMapper));
    }
  }

  async getBoxes(query: ErgoNodeBoxQuery): Promise<ChainProviderBox<I>[]> {
    return orderBy(await collect(this.streamBoxes(query)), (box) => box.creationHeight);
  }

  async *streamUnconfirmedTransactions(
    query: TransactionQuery<ErgoNodeUnconfirmedTransactionWhere> & Take
  ): AsyncGenerator<ChainProviderUnconfirmedTransaction<I>[]> {
    const { where, take = TX_PAGE_SIZE } = query;
    const transactionId = normalize(where.transactionId);
    assertPageSize(take);

    const ergoTrees = mapErgoTrees(where);
    const isNew = createUniqueFilter<NodeTransaction>((tx) => tx.id);

    const pages = transactionId
      ? this.#findUnconfirmedTransaction(transactionId)
      : this.#pageUnconfirmedTransactions(ergoTrees, take);

    for await (const page of pages) {
      const transactions: NodeTransaction[] = [];
      for (const tx of page) {
        const isValid = (await this.#resolveInputs(tx)) && involves(tx, ergoTrees);
        if (isValid && isNew(tx)) transactions.push(tx);
      }

      if (some(transactions)) {
        yield transactions.map((tx) => mapUnconfirmedTransaction(tx, this.#biMapper));
      }
    }
  }

  getUnconfirmedTransactions(
    query: TransactionQuery<ErgoNodeUnconfirmedTransactionWhere>
  ): Promise<ChainProviderUnconfirmedTransaction<I>[]> {
    return collect(this.streamUnconfirmedTransactions(query));
  }

  async *streamConfirmedTransactions(
    query: TransactionQuery<ErgoNodeConfirmedTransactionWhere> & Take
  ): AsyncGenerator<ChainProviderConfirmedTransaction<I>[]> {
    const { where, take = TX_PAGE_SIZE } = query;
    const { minHeight = 0, onlyRelevantOutputs } = where;
    const transactionId = normalize(where.transactionId);
    const headerId = normalize(where.headerId);
    assertPageSize(take);

    const ergoTrees = mapErgoTrees(where);
    const isNew = createUniqueFilter<NodeTransaction>((tx) => tx.id);
    const matches = (tx: IndexedNodeTransaction) =>
      tx.inclusionHeight >= minHeight &&
      (!headerId || tx.blockId === headerId) &&
      involves(tx, ergoTrees);

    const pages = transactionId
      ? this.#findConfirmedTransaction(transactionId)
      : headerId
        ? this.#pageBlockTransactions(headerId, take)
        : this.#pageConfirmedTransactions(ergoTrees, minHeight, take);

    for await (const page of pages) {
      const transactions = page.filter((tx) => matches(tx) && isNew(tx));
      if (some(transactions)) {
        yield transactions.map((tx) =>
          mapConfirmedTransaction(
            onlyRelevantOutputs ? pickRelevantOutputs(tx, ergoTrees) : tx,
            this.#biMapper
          )
        );
      }
    }
  }

  getConfirmedTransactions(
    query: TransactionQuery<ErgoNodeConfirmedTransactionWhere>
  ): Promise<ChainProviderConfirmedTransaction<I>[]> {
    return collect(this.streamConfirmedTransactions(query));
  }

  async getHeaders(query: HeaderQuery): Promise<BlockHeader[]> {
    assertPageSize(query.take);
    const headers = await this.#fetch<BlockHeader[]>({ path: `blocks/lastHeaders/${query.take}` });
    return headers.reverse();
  }

  checkTransaction(signedTransaction: SignedTransaction): Promise<TransactionEvaluationResult> {
    return this.#evaluate({ path: "transactions/check", body: signedTransaction });
  }

  submitTransaction(signedTransaction: SignedTransaction): Promise<TransactionEvaluationResult> {
    return this.#evaluate({ path: "transactions", body: signedTransaction });
  }

  reduceTransaction(): Promise<TransactionReductionResult> {
    throw new NotSupportedError("Transaction reducing is not supported by the node.");
  }

  async *#pageBoxes(requests: NodeRequest[], from: BoxSource, take: number) {
    const isMempoolAware = from !== "blockchain";
    const limit = from === "mempool" ? 0 : take;

    for (const request of requests) {
      let offset = 0;
      let lastIndex = 0;
      let hasMore = true;

      while (hasMore) {
        const overlap = offset > 0 ? 1 : 0;
        const boxes = await this.#fetch<IndexedNodeBox[]>(request, {
          offset: offset - overlap,
          limit: limit + overlap,
          // the node adds all matching mempool boxes to every page, on top of `limit`
          includeUnconfirmed: isMempoolAware && offset === 0,
          excludeMempoolSpent: isMempoolAware
        });
        const confirmed = boxes.filter(isConfirmed);

        // Each page begins with the last box of the previous one. If it doesn't, boxes were spent
        // meanwhile and the next ones moved up, so step back to not skip any.
        if (offset > 0 && !confirmed.some((box) => box.globalIndex >= lastIndex)) {
          offset -= limit;
          continue;
        }

        yield boxes;
        hasMore = confirmed.length > 0 && confirmed.length === limit + overlap;
        if (hasMore) lastIndex = confirmed[confirmed.length - 1].globalIndex;
        offset += limit;
      }
    }
  }

  async *#findBox(boxId: BoxId, from: BoxSource) {
    if (from !== "blockchain") {
      const path = `transactions/unconfirmed/outputs/byBoxId/${boxId}`;
      const output = await this.#find<NodeBox>(path);

      if (output) {
        // Another unconfirmed transaction can already be spending it, and only the list of unspent
        // boxes tells.
        const boxes = await this.#fetch<IndexedNodeBox[]>(unspentByErgoTree(output.ergoTree), {
          offset: 0,
          limit: 0,
          includeUnconfirmed: true,
          excludeMempoolSpent: true
        });
        const box = boxes.find((box) => box.boxId === boxId);
        if (box) {
          yield [box];
          return;
        }
        // It's spent, or a block has confirmed it since the first request.
      }
    }

    if (from !== "mempool") {
      const box = await this.#find<IndexedNodeBox>(`blockchain/box/byId/${boxId}`);
      if (!box || box.spentTransactionId) return;

      const path = `transactions/unconfirmed/inputs/byBoxId/${boxId}`;
      if (from === "blockchain" || !(await this.#find(path))) yield [box];
    }
  }

  async *#pageUnconfirmedTransactions(ergoTrees: ErgoTreeMap, take: number) {
    assertNotEmpty(ergoTrees);

    for (const body of ergoTrees.keys()) {
      const request = { path: "transactions/unconfirmed/byErgoTree", body };
      // Their order changes from one request to the next, so paging on the node could skip some.
      const all = await this.#fetch<NodeTransaction[]>(request, { limit: NO_LIMIT });
      yield* chunk(all, take);
    }
  }

  async *#findUnconfirmedTransaction(id: TransactionId) {
    const path = `transactions/unconfirmed/byTransactionId/${id}`;
    const transaction = await this.#find<NodeTransaction>(path);
    if (transaction) yield [transaction];
  }

  async *#pageConfirmedTransactions(ergoTrees: ErgoTreeMap, minHeight: number, limit: number) {
    assertNotEmpty(ergoTrees);

    for (const [ergoTree, address] of ergoTrees) {
      const { network } = this.#options;
      const body = (address ?? ErgoAddress.fromErgoTree(ergoTree, network)).encode();
      const request = { path: "blockchain/transaction/byAddress", body };
      let offset = 0;
      let page: IndexedNodeTransaction[];

      do {
        // newest first
        ({ items: page } = await this.#fetch<{ items: IndexedNodeTransaction[] }>(request, {
          offset,
          limit
        }));
        yield page;
        offset += limit;
      } while (page.length === limit && page[limit - 1].inclusionHeight >= minHeight);
    }
  }

  async *#findConfirmedTransaction(id: TransactionId) {
    const path = `blockchain/transaction/byId/${id}`;
    const transaction = await this.#find<IndexedNodeTransaction>(path);
    if (transaction) yield [transaction];
  }

  async *#pageBlockTransactions(headerId: HexString, take: number) {
    const path = `blockchain/block/byHeaderId/${headerId}`;
    const block = await this.#find<{ transactions: IndexedNodeTransaction[] }>(path);
    if (block) yield* chunk(block.transactions, take);
  }

  /**
   * Completes the inputs that the node returns with nothing but `boxId` and `spendingProof`. It does
   * so when a confirmed transaction has spent the box, until it drops this one from the mempool.
   *
   * Returns `false` if there is no such box. It was the output of an unconfirmed transaction that has
   * left the mempool, and this one is about to follow.
   */
  async #resolveInputs(transaction: NodeTransaction): Promise<boolean> {
    for (const input of transaction.inputs) {
      if (input.ergoTree) continue;
      const { spendingProof } = input;
      const box = await this.#find<NodeBox>(`blockchain/box/byId/${input.boxId}`);
      if (!box) return false;
      Object.assign(input, box, { spendingProof });
    }

    return true;
  }

  async #evaluate(request: NodeRequest): Promise<TransactionEvaluationResult> {
    try {
      return { success: true, transactionId: await this.#fetch<TransactionId>(request) };
    } catch (e) {
      return { success: false, message: (e as Error).message };
    }
  }

  /** Same as `#fetch()`, but returns `undefined` if the node doesn't have the resource. */
  async #find<T>(path: string): Promise<T | undefined> {
    const response = await this.#request<T>({ path });
    if (!isNodeError(response)) return response;
    if (response.error === 404) return undefined;
    throw toProviderError(response, path);
  }

  async #fetch<T>(request: NodeRequest, query?: Record<string, unknown>): Promise<T> {
    const response = await this.#request<T>(request, query);
    if (isNodeError(response)) throw toProviderError(response, request.path);
    return response;
  }

  #request<T>({ path, body }: NodeRequest, query?: Record<string, unknown>) {
    const { url, retry, parser = LOSSLESS_JSON, httpOptions } = this.#options;

    return request<T | NodeError>(path, {
      base: toBaseUrl(url),
      query,
      parser,
      retry: retry && {
        ...retry,
        fallbacks: retry.fallbacks?.map((url) => ({ base: toBaseUrl(url), path, query }))
      },
      httpOptions: body
        ? {
            ...httpOptions,
            method: "POST",
            headers: ensureDefaults(httpOptions?.headers, { "content-type": "application/json" }),
            body: parser.stringify(body)
          }
        : httpOptions
    });
  }
}

async function collect<T>(pages: AsyncGenerator<T[]>): Promise<T[]> {
  const items: T[][] = [];
  for await (const page of pages) items.push(page);
  return items.flat();
}

/** Without the trailing slash, the last segment of the URL's path would be dropped. */
function toBaseUrl(url: string): string {
  return url.endsWith("/") ? url : `${url}/`;
}

function isNodeError(response: unknown): response is NodeError {
  return hasKey(response, "error") && hasKey(response, "reason");
}

function toProviderError(cause: NodeError, path: string): BlockchainProviderError {
  let message = cause.detail ?? cause.reason;
  if (cause.error === 500 && path.startsWith("blockchain/")) {
    message += ". Is the extra index enabled in the node (`ergo.node.extraIndex = true`)?";
  }

  return new BlockchainProviderError(message, { cause });
}

/** Maps the ErgoTrees of a query to their addresses, for those given as an address. */
function mapErgoTrees(
  where: MultipleErgoTrees & Pick<BoxWhere, "ergoTree" | "address">
): ErgoTreeMap {
  const { ergoTree, ergoTrees = [], address, addresses = [] } = where;
  const map: ErgoTreeMap = new Map();

  for (const tree of [ergoTree, ...ergoTrees].map(normalize)) {
    if (tree) map.set(tree, undefined);
  }

  for (const item of [address, ...addresses]) {
    const decoded = typeof item === "string" ? ErgoAddress.decode(item) : item;
    if (decoded) map.set(decoded.ergoTree, decoded);
  }

  return map;
}

/**
 * The node writes hex strings in lowercase, and filters are compared with what it returns. An empty
 * filter is an error, because it would count as missing and widen the query.
 */
function normalize(filter: HexString | undefined): HexString | undefined {
  if (filter === "") throw new Error("A filter must not be an empty string.");
  return filter?.toLowerCase();
}

function assertPageSize(take: number): void {
  if (!Number.isInteger(take) || take <= 0) {
    throw new RangeError("`take` must be a positive integer.");
  }
}

function assertNotEmpty(ergoTrees: ErgoTreeMap): void {
  if (ergoTrees.size === 0) throw new Error("Cannot fetch transactions without a where clause.");
}

function unspentByErgoTree(ergoTree: HexString): NodeRequest {
  return { path: `${UNSPENT_BOXES_PATH}/byErgoTree`, body: ergoTree };
}

function createBoxRequests(where: BoxWhere, ergoTrees: ErgoTreeMap): NodeRequest[] {
  const { templateHash, tokenId } = where;

  if (ergoTrees.size > 0) return Array.from(ergoTrees.keys(), unspentByErgoTree);
  if (templateHash) return [{ path: `${UNSPENT_BOXES_PATH}/byTemplateHash/${templateHash}` }];
  if (tokenId) return [{ path: `${UNSPENT_BOXES_PATH}/byTokenId/${tokenId}` }];
  throw new Error("Cannot fetch unspent boxes without a where clause.");
}

/** The node filters by one field only, so the others are left to this filter. */
function createBoxFilter({ boxId, tokenId, templateHash }: BoxWhere, ergoTrees: ErgoTreeMap) {
  const isTemplateUnchecked = !!templateHash && (!!boxId || ergoTrees.size > 0);

  return (box: NodeBox) =>
    (ergoTrees.size === 0 || ergoTrees.has(box.ergoTree)) &&
    (!tokenId || box.assets.some((asset) => asset.tokenId === tokenId)) &&
    (!isTemplateUnchecked || hashTemplate(box.ergoTree) === templateHash);
}

function hashTemplate(ergoTree: HexString): HexString {
  return hex.encode(blake2b256(new ErgoTree(ergoTree).template));
}

/**
 * Lets each item through once. Pages move when boxes and transactions arrive while they are being
 * read, so the same item can come back in the next one.
 */
function createUniqueFilter<T>(idOf: (item: T) => string) {
  const ids = new Set<string>();
  return (item: T) => ids.size < ids.add(idOf(item)).size;
}

function involves(transaction: NodeTransaction, ergoTrees: ErgoTreeMap): boolean {
  const hasErgoTree = (box: NodeBox) => ergoTrees.has(box.ergoTree);
  return (
    ergoTrees.size === 0 ||
    transaction.inputs.some(hasErgoTree) ||
    transaction.outputs.some(hasErgoTree)
  );
}

/** Same as ergo-graphql, which counts the miner fee as relevant. */
function pickRelevantOutputs(transaction: IndexedNodeTransaction, ergoTrees: ErgoTreeMap) {
  if (ergoTrees.size === 0) return transaction;

  const outputs = transaction.outputs.filter(
    ({ ergoTree }) => ergoTrees.has(ergoTree) || ergoTree === FEE_CONTRACT
  );
  return { ...transaction, outputs };
}

function isConfirmed(box: IndexedNodeBox): boolean {
  return box.inclusionHeight > 0;
}

function mapIndexedBox<T>(box: IndexedNodeBox, mapper: BiMapper<T>): ChainProviderBox<T> {
  return { ...mapBox(box, mapper), confirmed: isConfirmed(box) };
}

function mapBox<T>(box: NodeBox, mapper: BiMapper<T>) {
  return {
    boxId: box.boxId,
    transactionId: box.transactionId,
    value: mapper(String(box.value)),
    ergoTree: box.ergoTree,
    assets: box.assets.map((t) => ({ tokenId: t.tokenId, amount: mapper(String(t.amount)) })),
    creationHeight: box.creationHeight,
    additionalRegisters: box.additionalRegisters,
    index: box.index
  };
}

function mapTransaction<T>(tx: NodeTransaction, mapper: BiMapper<T>) {
  return {
    transactionId: tx.id,
    inputs: tx.inputs.map((input) => ({
      spendingProof: input.spendingProof,
      ...mapBox(input, mapper)
    })),
    dataInputs: tx.dataInputs.map((input) => ({ boxId: input.boxId })),
    outputs: tx.outputs.map((box) => mapBox(box, mapper))
  };
}

function mapUnconfirmedTransaction<T>(
  tx: NodeTransaction,
  mapper: BiMapper<T>
): ChainProviderUnconfirmedTransaction<T> {
  // the node doesn't tell when the transaction arrived
  return { ...mapTransaction(tx, mapper), timestamp: Date.now(), confirmed: false };
}

function mapConfirmedTransaction<T>(
  tx: IndexedNodeTransaction,
  mapper: BiMapper<T>
): ChainProviderConfirmedTransaction<T> {
  return {
    ...mapTransaction(tx, mapper),
    timestamp: tx.timestamp,
    height: tx.inclusionHeight,
    headerId: tx.blockId,
    index: tx.index,
    confirmed: true
  };
}
