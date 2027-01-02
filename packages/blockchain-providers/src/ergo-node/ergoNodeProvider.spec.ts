import {
  BlockchainProviderError,
  FEE_CONTRACT,
  NotSupportedError,
  type SignedTransaction
} from "@fleet-sdk/common";
import { ErgoAddress, ErgoTree, Network } from "@fleet-sdk/core";
import { blake2b256, hex } from "@fleet-sdk/crypto";
import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveData, resolveString } from "../utils";
import { ErgoNodeProvider } from "./ergoNodeProvider";

const ALICE = "0008cd02c1d434dac8765fc1269af82958d8aa350da53907096b35f7747cc372a7e6e69d";
const BOB = "0008cd02c6ef80b5a3f433b3c315943ece9335e1b5ff531c47f09c962d7d7c885370c0b2";
const CAROL = "0008cd03479af981aac1aa68bf10cc7d934f42193b3b796055cd9ef581ab377395496bdb";

const TOKEN_A = "a".repeat(64);
const TOKEN_B = "b".repeat(64);

const NOT_FOUND = { error: 404, reason: "not-found", detail: null };

const id = (n: number) => n.toString(16).padStart(64, "0");
const addressOf = (ergoTree: string, network?: Network) =>
  ErgoAddress.fromErgoTree(ergoTree, network).encode();

/** A box, as returned by the `transactions/` routes. */
const nodeBox = (n: number, ergoTree = ALICE, assets: object[] = []) => ({
  boxId: id(n),
  value: 1000000,
  ergoTree,
  assets,
  creationHeight: 100 + n,
  additionalRegisters: { R4: "0402" },
  transactionId: id(n + 0x1000),
  index: 0
});

/** A box, as returned by the `blockchain/` routes. */
const indexedBox = (n: number, ergoTree = ALICE, assets: object[] = []) => ({
  ...nodeBox(n, ergoTree, assets),
  address: addressOf(ergoTree),
  globalIndex: n,
  inclusionHeight: 200 + n,
  spentTransactionId: null as string | null,
  spendingHeight: null,
  spendingProof: null
});

/** An unconfirmed box, as returned by the `blockchain/` routes. */
const mempoolBox = (n: number, ergoTree = ALICE, assets: object[] = []) => ({
  ...indexedBox(n, ergoTree, assets),
  globalIndex: 0,
  inclusionHeight: 0
});

const spendingProof = { proofBytes: "00", extension: { "0": "0402" } };

const nodeTx = (n: number, inputs: object[], outputs: object[]) => ({
  id: id(n),
  inputs: inputs.map((input) => ({ ...input, spendingProof })),
  dataInputs: [{ boxId: id(0xdada) }],
  outputs,
  size: 345
});

const indexedTx = (n: number, inputs: object[], outputs: object[]) => ({
  ...nodeTx(n, inputs, outputs),
  blockId: id(n + 0x2000),
  inclusionHeight: 200 + n,
  timestamp: 1700000000000 + n,
  index: n,
  globalIndex: n,
  numConfirmations: 10
});

describe("ergo node provider", () => {
  let fetchSpy: MockInstance<typeof fetch>;

  /** Answers the requests in order. */
  const mockAnswers = (...answers: unknown[]) => {
    for (const answer of answers) fetchSpy.mockResolvedValueOnce(resolveData(answer));
  };

  const calledUrls = () => fetchSpy.mock.calls.map(([url]) => url);
  const calledBodies = () => fetchSpy.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));

  beforeEach(() => {
    fetchSpy = vi.spyOn(global, "fetch").mockImplementation((url) => {
      throw new Error(`Unexpected request to ${url}`);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Fetch unspent boxes", () => {
    const client = new ErgoNodeProvider("https://node.example.com");
    const baseUrl = "https://node.example.com/blockchain/box/unspent";
    const firstPage = "offset=0&limit=1000&includeUnconfirmed=true&excludeMempoolSpent=true";

    it("Should fetch by ErgoTree and map the boxes", async () => {
      mockAnswers([
        mempoolBox(3),
        indexedBox(2, ALICE, [{ tokenId: TOKEN_A, amount: 10 }]),
        indexedBox(1)
      ]);

      const boxes = await client.getBoxes({ where: { ergoTree: ALICE } });

      expect(calledUrls()).to.be.deep.equal([`${baseUrl}/byErgoTree?${firstPage}`]);
      expect(fetchSpy.mock.lastCall?.[1]).to.be.deep.equal({
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(ALICE)
      });

      expect(boxes.map((x) => x.creationHeight)).to.be.deep.equal([101, 102, 103]);
      expect(boxes.map((x) => x.confirmed)).to.be.deep.equal([true, true, false]);
      expect(boxes[1]).to.be.deep.equal({
        boxId: id(2),
        transactionId: id(0x1002),
        value: 1000000n,
        ergoTree: ALICE,
        assets: [{ tokenId: TOKEN_A, amount: 10n }],
        creationHeight: 102,
        additionalRegisters: { R4: "0402" },
        index: 0,
        confirmed: true
      });
    });

    it("Should keep all digits of large amounts", async () => {
      const text = JSON.stringify([indexedBox(1, ALICE, [{ tokenId: TOKEN_A, amount: 10 }])])
        .replace('"value":1000000', '"value" : 9007199254740993')
        .replace('"amount":10', '"amount": 9223372036854775807');
      fetchSpy.mockResolvedValueOnce(resolveString(text));

      const [box] = await client.getBoxes({ where: { ergoTree: ALICE } });

      expect(box.value).to.be.equal(9007199254740993n);
      expect(box.assets[0].amount).to.be.equal(9223372036854775807n);
    });

    it("Should merge ErgoTrees and addresses, and fetch each contract once", async () => {
      mockAnswers([indexedBox(3)], [indexedBox(1, CAROL)], [indexedBox(2, BOB)]);

      const boxes = await client.getBoxes({
        where: {
          ergoTree: ALICE,
          ergoTrees: [CAROL],
          address: ErgoAddress.fromErgoTree(ALICE),
          addresses: [addressOf(BOB), ErgoAddress.fromErgoTree(CAROL)]
        }
      });

      expect(calledBodies()).to.be.deep.equal([ALICE, CAROL, BOB]);
      expect(boxes.map((x) => x.boxId)).to.be.deep.equal([id(1), id(2), id(3)]);
    });

    it("Should fetch by template hash", async () => {
      const templateHash = hex.encode(blake2b256(new ErgoTree(ALICE).template));
      mockAnswers([indexedBox(1), indexedBox(2, BOB)]);

      const boxes = await client.getBoxes({ where: { templateHash } });

      expect(calledUrls()).to.be.deep.equal([
        `${baseUrl}/byTemplateHash/${templateHash}?${firstPage}`
      ]);
      expect(fetchSpy.mock.lastCall?.[1]).to.be.undefined;
      expect(boxes).to.have.length(2);
    });

    it("Should fetch by token id", async () => {
      mockAnswers([indexedBox(1, ALICE, [{ tokenId: TOKEN_A, amount: 1 }])]);

      const boxes = await client.getBoxes({ where: { tokenId: TOKEN_A } });

      expect(calledUrls()).to.be.deep.equal([`${baseUrl}/byTokenId/${TOKEN_A}?${firstPage}`]);
      expect(boxes).to.have.length(1);
    });

    it("Should combine all filters", async () => {
      const boxes = [
        indexedBox(1, ALICE, [{ tokenId: TOKEN_A, amount: 1 }]),
        indexedBox(2, ALICE, [{ tokenId: TOKEN_B, amount: 1 }]),
        indexedBox(3)
      ];
      const where = { ergoTree: ALICE, tokenId: TOKEN_B };
      const templateHash = hex.encode(blake2b256(new ErgoTree(ALICE).template));
      mockAnswers(boxes, boxes, boxes, boxes);

      const byToken = await client.getBoxes({ where });
      expect(byToken.map((x) => x.boxId)).to.be.deep.equal([id(2)]);

      const byTemplate = await client.getBoxes({ where: { ...where, templateHash } });
      expect(byTemplate.map((x) => x.boxId)).to.be.deep.equal([id(2)]);

      const byOther = await client.getBoxes({ where: { ...where, templateHash: id(1) } });
      expect(byOther).to.be.empty;

      const byTemplateOnly = await client.getBoxes({ where: { templateHash, tokenId: TOKEN_B } });
      expect(byTemplateOnly.map((x) => x.boxId)).to.be.deep.equal([id(2)]);
      expect(calledUrls()[3]).to.contain(`/byTemplateHash/${templateHash}`);
    });

    it("Should fetch page by page", async () => {
      mockAnswers(
        [mempoolBox(9), indexedBox(5), indexedBox(4)],
        [indexedBox(5), indexedBox(4), indexedBox(3)], // a new box has moved these by one
        [indexedBox(3), indexedBox(2)]
      );

      const pages: string[][] = [];
      const stream = client.streamBoxes({ where: { ergoTree: ALICE }, take: 2 });
      for await (const page of stream) pages.push(page.map((x) => x.boxId));

      expect(pages).to.be.deep.equal([[id(9), id(5), id(4)], [id(3)], [id(2)]]);
      expect(calledUrls()).to.be.deep.equal([
        `${baseUrl}/byErgoTree?offset=0&limit=2&includeUnconfirmed=true&excludeMempoolSpent=true`,
        `${baseUrl}/byErgoTree?offset=1&limit=3&includeUnconfirmed=false&excludeMempoolSpent=true`,
        `${baseUrl}/byErgoTree?offset=3&limit=3&includeUnconfirmed=false&excludeMempoolSpent=true`
      ]);
    });

    it("Should not skip a box when others are spent between two pages", async () => {
      const count = 7;
      const all = Array.from({ length: count }, (_, i) => count - i);

      for (const take of [1, 2, 3, 6, 7]) {
        for (const spent of [[7], [5], [1], [7, 6], [7, 6, 5, 4], all.slice(0, -1), all]) {
          for (const requestsBefore of [1, 2, 3]) {
            let unspent = all;
            let requests = 0;
            fetchSpy.mockImplementation(async (url) => {
              if (requests++ === requestsBefore) unspent = all.filter((n) => !spent.includes(n));
              if (requests > 20) throw new Error("Too many requests");
              const params = new URL(String(url)).searchParams;
              const offset = Number(params.get("offset"));
              const page = unspent.slice(offset, offset + Number(params.get("limit")));
              return resolveData(page.map((n) => indexedBox(n)));
            });

            const found: string[] = [];
            const stream = client.streamBoxes({ where: { ergoTree: ALICE }, take });
            for await (const page of stream) found.push(...page.map((x) => x.boxId));

            const kept = all.filter((n) => !spent.includes(n)).map(id);
            expect(found).to.include.members(kept);
            expect(new Set(found).size).to.be.equal(found.length);
          }
        }
      }
    });

    it("Should not yield empty pages", async () => {
      mockAnswers([indexedBox(2), indexedBox(1)], [indexedBox(1)]);

      const pages: unknown[] = [];
      const where = { ergoTree: ALICE, tokenId: TOKEN_A };
      for await (const page of client.streamBoxes({ where, take: 2 })) pages.push(page);

      expect(pages).to.be.empty;
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it("Should fetch from the selected source", async () => {
      mockAnswers([indexedBox(1)], [mempoolBox(2)]);

      const confirmed = await client.getBoxes({ where: { ergoTree: ALICE }, from: "blockchain" });
      const unconfirmed = await client.getBoxes({ where: { ergoTree: ALICE }, from: "mempool" });

      expect(confirmed.map((x) => x.boxId)).to.be.deep.equal([id(1)]);
      expect(unconfirmed.map((x) => x.boxId)).to.be.deep.equal([id(2)]);
      expect(calledUrls()).to.be.deep.equal([
        `${baseUrl}/byErgoTree?offset=0&limit=1000&includeUnconfirmed=false&excludeMempoolSpent=false`,
        `${baseUrl}/byErgoTree?offset=0&limit=0&includeUnconfirmed=true&excludeMempoolSpent=true`
      ]);
    });

    it("Should throw without a filter", async () => {
      const error = "Cannot fetch unspent boxes without a where clause.";

      // @ts-expect-error at least one filter is required
      await expect(client.getBoxes({ where: {} })).rejects.toThrow(error);
      await expect(client.getBoxes({ where: { ergoTrees: [] } })).rejects.toThrow(error);
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe("Fetch an unspent box by its id", () => {
    const client = new ErgoNodeProvider("https://node.example.com");
    const where = { boxId: id(1) };
    const created = `https://node.example.com/transactions/unconfirmed/outputs/byBoxId/${id(1)}`;
    const spent = `https://node.example.com/transactions/unconfirmed/inputs/byBoxId/${id(1)}`;
    const confirmed = `https://node.example.com/blockchain/box/byId/${id(1)}`;

    it("Should find a confirmed box", async () => {
      mockAnswers(NOT_FOUND, indexedBox(1), NOT_FOUND);

      const boxes = await client.getBoxes({ where });

      expect(boxes.map((x) => [x.boxId, x.confirmed])).to.be.deep.equal([[id(1), true]]);
      expect(calledUrls()).to.be.deep.equal([created, confirmed, spent]);
    });

    it.each(["mempool", "blockchain+mempool"] as const)("Should find a box in %s", async (from) => {
      mockAnswers(nodeBox(1), [mempoolBox(2), mempoolBox(1)]);

      const boxes = await client.getBoxes({ where, from });

      expect(boxes.map((x) => [x.boxId, x.confirmed])).to.be.deep.equal([[id(1), false]]);
      expect(calledUrls()).to.be.deep.equal([
        created,
        "https://node.example.com/blockchain/box/unspent/byErgoTree?offset=0&limit=0&includeUnconfirmed=true&excludeMempoolSpent=true"
      ]);
    });

    it("Should find a box that is confirmed between two requests", async () => {
      mockAnswers(nodeBox(1), [mempoolBox(2)], indexedBox(1), NOT_FOUND);

      const boxes = await client.getBoxes({ where });

      expect(boxes.map((x) => [x.boxId, x.confirmed])).to.be.deep.equal([[id(1), true]]);
      expect(calledUrls().slice(2)).to.be.deep.equal([confirmed, spent]);
    });

    it("Should not return a box that is spent, or that does not exist", async () => {
      mockAnswers(NOT_FOUND, { ...indexedBox(1), spentTransactionId: id(8) });
      expect(await client.getBoxes({ where })).to.be.empty;

      mockAnswers(NOT_FOUND, indexedBox(1), nodeBox(1));
      expect(await client.getBoxes({ where })).to.be.empty;

      // created and spent in the mempool
      mockAnswers(nodeBox(1), [mempoolBox(2)], NOT_FOUND);
      expect(await client.getBoxes({ where })).to.be.empty;

      mockAnswers(nodeBox(1), [mempoolBox(2)]);
      expect(await client.getBoxes({ where, from: "mempool" })).to.be.empty;

      mockAnswers(NOT_FOUND, NOT_FOUND);
      expect(await client.getBoxes({ where })).to.be.empty;

      mockAnswers(NOT_FOUND);
      expect(await client.getBoxes({ where, from: "mempool" })).to.be.empty;
    });

    it("Should ignore the mempool when fetching from the blockchain", async () => {
      mockAnswers(indexedBox(1));

      expect(await client.getBoxes({ where, from: "blockchain" })).to.have.length(1);
      expect(calledUrls()).to.be.deep.equal([confirmed]);
    });

    it("Should apply the other filters", async () => {
      mockAnswers(indexedBox(1), indexedBox(1));
      const from = "blockchain";

      expect(await client.getBoxes({ where: { ...where, ergoTree: BOB }, from })).to.be.empty;
      expect(await client.getBoxes({ where: { ...where, ergoTree: ALICE }, from })).to.not.be.empty;
    });
  });

  describe("Fetch unconfirmed transactions", () => {
    const client = new ErgoNodeProvider("https://node.example.com");
    const byErgoTree = "https://node.example.com/transactions/unconfirmed/byErgoTree";

    it("Should fetch by address and map the transactions", async () => {
      vi.spyOn(Date, "now").mockReturnValue(1234);
      mockAnswers([nodeTx(7, [nodeBox(1)], [nodeBox(2, BOB, [{ tokenId: TOKEN_A, amount: 5 }])])]);

      const transactions = await client.getUnconfirmedTransactions({
        where: { address: addressOf(BOB) }
      });

      expect(calledUrls()).to.be.deep.equal([`${byErgoTree}?limit=2147483647`]);
      expect(calledBodies()).to.be.deep.equal([BOB]);
      expect(transactions).to.be.deep.equal([
        {
          transactionId: id(7),
          inputs: [{ ...nodeBox(1), value: 1000000n, spendingProof }],
          dataInputs: [{ boxId: id(0xdada) }],
          outputs: [
            {
              ...nodeBox(2, BOB),
              value: 1000000n,
              assets: [{ tokenId: TOKEN_A, amount: 5n }]
            }
          ],
          timestamp: 1234,
          confirmed: false
        }
      ]);
    });

    it("Should fetch by transaction id", async () => {
      const tx = nodeTx(7, [nodeBox(1)], [nodeBox(2, BOB)]);
      const where = { transactionId: id(7) };

      mockAnswers(tx);
      expect(await client.getUnconfirmedTransactions({ where })).to.have.length(1);
      expect(calledUrls()).to.be.deep.equal([
        `https://node.example.com/transactions/unconfirmed/byTransactionId/${id(7)}`
      ]);

      mockAnswers(tx, tx, NOT_FOUND);
      const get = (ergoTree: string) =>
        client.getUnconfirmedTransactions({ where: { ...where, ergoTree } });
      expect(await get(BOB)).to.have.length(1);
      expect(await get(CAROL)).to.be.empty;
      expect(await get(BOB)).to.be.empty; // no longer in the mempool
    });

    it("Should fetch each contract at once and return each transaction once", async () => {
      const [first, second, third, fourth] = [1, 2, 3, 4].map((n) =>
        nodeTx(n, [nodeBox(n)], [nodeBox(n + 10, BOB)])
      );
      mockAnswers([first, second, third], [third, first, fourth]);

      const pages: string[][] = [];
      const stream = client.streamUnconfirmedTransactions({
        where: { ergoTrees: [ALICE, BOB] },
        take: 2
      });
      for await (const page of stream) pages.push(page.map((x) => x.transactionId));

      expect(pages).to.be.deep.equal([[id(1), id(2)], [id(3)], [id(4)]]);
      expect(calledUrls()).to.be.deep.equal(Array(2).fill(`${byErgoTree}?limit=2147483647`));
      expect(calledBodies()).to.be.deep.equal([ALICE, BOB]);
    });

    it("Should complete the inputs that the node returns without their box", async () => {
      const bare = { boxId: id(1) };
      mockAnswers([nodeTx(7, [bare, nodeBox(2)], [nodeBox(3, BOB)])], indexedBox(1));

      const [transaction] = await client.getUnconfirmedTransactions({ where: { ergoTree: BOB } });

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(calledUrls()[1]).to.be.equal(`https://node.example.com/blockchain/box/byId/${id(1)}`);
      expect(transaction.inputs).to.be.deep.equal([
        { ...nodeBox(1), value: 1000000n, spendingProof },
        { ...nodeBox(2), value: 1000000n, spendingProof }
      ]);
    });

    it("Should leave out a transaction that spends a box which no longer exists", async () => {
      const orphan = nodeTx(7, [nodeBox(1), { boxId: id(2) }], [nodeBox(3, BOB)]);
      mockAnswers([orphan, nodeTx(8, [nodeBox(4)], [nodeBox(5, BOB)])], NOT_FOUND);

      const transactions = await client.getUnconfirmedTransactions({ where: { ergoTree: BOB } });

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(transactions.map((x) => x.transactionId)).to.be.deep.equal([id(8)]);
    });

    it("Should return a transaction whose inputs are known at the second request only", async () => {
      const outputs = [nodeBox(2, ALICE), nodeBox(3, BOB)];
      mockAnswers([nodeTx(7, [{ boxId: id(1) }], outputs)], NOT_FOUND, [
        nodeTx(7, [nodeBox(1)], outputs)
      ]);

      const where = { ergoTrees: [ALICE, BOB] };
      const transactions = await client.getUnconfirmedTransactions({ where });

      expect(transactions.map((x) => x.transactionId)).to.be.deep.equal([id(7)]);
    });

    it("Should throw without a filter", async () => {
      await expect(
        // @ts-expect-error at least one filter is required
        client.getUnconfirmedTransactions({ where: {} })
      ).rejects.toThrow("Cannot fetch transactions without a where clause.");
    });
  });

  describe("Fetch confirmed transactions", () => {
    const client = new ErgoNodeProvider("https://node.example.com");
    const byAddress = "https://node.example.com/blockchain/transaction/byAddress";
    const page = (...items: object[]) => ({ items, total: 100 });

    it("Should fetch by address and map the transactions", async () => {
      mockAnswers(page(indexedTx(7, [indexedBox(1)], [indexedBox(2, BOB)])));

      const transactions = await client.getConfirmedTransactions({
        where: { address: addressOf(BOB) }
      });

      expect(calledUrls()).to.be.deep.equal([`${byAddress}?offset=0&limit=50`]);
      expect(calledBodies()).to.be.deep.equal([addressOf(BOB)]);
      expect(transactions).to.be.deep.equal([
        {
          transactionId: id(7),
          inputs: [{ ...nodeBox(1), value: 1000000n, spendingProof }],
          dataInputs: [{ boxId: id(0xdada) }],
          outputs: [{ ...nodeBox(2, BOB), value: 1000000n }],
          timestamp: 1700000000007,
          height: 207,
          headerId: id(0x2007),
          index: 7,
          confirmed: true
        }
      ]);
    });

    it("Should fetch by ErgoTree, using addresses of the selected network", async () => {
      const testnet = new ErgoNodeProvider({
        url: "https://testnet.example.com",
        network: Network.Testnet
      });
      const testnetAddress = addressOf(ALICE, Network.Testnet);
      mockAnswers(page(), page(), page());

      await client.getConfirmedTransactions({ where: { ergoTree: ALICE } });
      await testnet.getConfirmedTransactions({ where: { ergoTree: ALICE } });
      // an address stays as it is given
      await client.getConfirmedTransactions({ where: { address: testnetAddress } });

      expect(calledBodies()).to.be.deep.equal([addressOf(ALICE), testnetAddress, testnetAddress]);
      expect(calledBodies()[0]).not.to.be.equal(calledBodies()[1]);
    });

    it("Should fetch by transaction id", async () => {
      const tx = indexedTx(7, [indexedBox(1)], [indexedBox(2, BOB)]);
      const get = (where: object) =>
        client.getConfirmedTransactions({ where: { transactionId: id(7), ...where } });

      mockAnswers(tx, NOT_FOUND, tx, tx, tx, tx, tx);

      expect(await get({})).to.have.length(1);
      expect(await get({})).to.be.empty;
      expect(await get({ ergoTree: ALICE })).to.have.length(1);
      expect(await get({ headerId: tx.blockId, ergoTree: BOB, minHeight: 207 })).to.have.length(1);
      expect(await get({ headerId: id(9) })).to.be.empty;
      expect(await get({ ergoTree: CAROL })).to.be.empty;
      expect(await get({ minHeight: 208 })).to.be.empty;

      expect(new Set(calledUrls())).to.be.deep.equal(
        new Set([`https://node.example.com/blockchain/transaction/byId/${id(7)}`])
      );
    });

    it("Should fetch by header id", async () => {
      const transactions = [1, 2].map((n) => ({
        ...indexedTx(n, [indexedBox(n)], [indexedBox(n + 10, n === 1 ? BOB : CAROL)]),
        blockId: id(5)
      }));
      const block = { header: {}, blockTransactions: {}, transactions };
      const where = { headerId: id(5) };

      mockAnswers(block, block, NOT_FOUND);

      expect(await client.getConfirmedTransactions({ where })).to.have.length(2);
      expect(await client.getConfirmedTransactions({ where: { ...where, ergoTree: BOB } }))
        .to.have.nested.property("[0].transactionId")
        .that.is.equal(id(1));
      expect(await client.getConfirmedTransactions({ where })).to.be.empty;
      expect(calledUrls()[0]).to.be.equal(
        `https://node.example.com/blockchain/block/byHeaderId/${id(5)}`
      );
    });

    it("Should split the transactions of a block into pages", async () => {
      const transactions = [1, 2, 3].map((n) => ({
        ...indexedTx(n, [indexedBox(n)], [indexedBox(n + 10, BOB)]),
        blockId: id(5)
      }));
      mockAnswers({ transactions });

      const pages: string[][] = [];
      const stream = client.streamConfirmedTransactions({ where: { headerId: id(5) }, take: 2 });
      for await (const page of stream) pages.push(page.map((x) => x.transactionId));

      expect(pages).to.be.deep.equal([[id(1), id(2)], [id(3)]]);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it("Should fetch page by page, down to the minimum height", async () => {
      const [t1, t2, t3, t4, t5] = [1, 2, 3, 4, 5].map((n) =>
        indexedTx(n, [indexedBox(n)], [indexedBox(n + 10, BOB)])
      );
      mockAnswers(page(t5, t4), page(t4, t3), page(t2, t1));

      const pages: string[][] = [];
      const stream = client.streamConfirmedTransactions({
        where: { ergoTree: BOB, minHeight: 203 },
        take: 2
      });
      for await (const items of stream) pages.push(items.map((x) => x.transactionId));

      expect(pages).to.be.deep.equal([[id(5), id(4)], [id(3)]]);
      expect(calledUrls()).to.be.deep.equal([
        `${byAddress}?offset=0&limit=2`,
        `${byAddress}?offset=2&limit=2`,
        `${byAddress}?offset=4&limit=2`
      ]);
    });

    it("Should return the relevant outputs only", async () => {
      const tx = indexedTx(
        7,
        [indexedBox(1)],
        [indexedBox(2, BOB), indexedBox(3, FEE_CONTRACT), indexedBox(4)]
      );
      mockAnswers(page(tx), tx);

      const [byErgoTree] = await client.getConfirmedTransactions({
        where: { ergoTree: BOB, onlyRelevantOutputs: true }
      });
      expect(byErgoTree.outputs.map((x) => x.boxId)).to.be.deep.equal([id(2), id(3)]);

      const [byId] = await client.getConfirmedTransactions({
        where: { transactionId: id(7), onlyRelevantOutputs: true }
      });
      expect(byId.outputs).to.have.length(3);
    });

    it("Should throw without a filter", async () => {
      await expect(
        // @ts-expect-error at least one filter is required
        client.getConfirmedTransactions({ where: { minHeight: 1 } })
      ).rejects.toThrow("Cannot fetch transactions without a where clause.");
    });
  });

  describe("Fetch headers", () => {
    it("Should fetch the last headers, newest first", async () => {
      const client = new ErgoNodeProvider("https://node.example.com");
      mockAnswers([
        { id: id(1), height: 10 },
        { id: id(2), height: 11 }
      ]);

      const headers = await client.getHeaders({ take: 2 });

      expect(calledUrls()).to.be.deep.equal(["https://node.example.com/blocks/lastHeaders/2"]);
      expect(headers.map((x) => x.height)).to.be.deep.equal([11, 10]);
    });
  });

  describe("Transactions", () => {
    const client = new ErgoNodeProvider("https://node.example.com");
    const transaction = {
      id: id(7),
      inputs: [{ boxId: id(1), spendingProof }],
      dataInputs: [],
      outputs: [{ value: 9007199254740993n, ergoTree: BOB, assets: [] }]
    } as unknown as SignedTransaction;

    it("Should check a transaction", async () => {
      mockAnswers(id(7));

      expect(await client.checkTransaction(transaction)).to.be.deep.equal({
        success: true,
        transactionId: id(7)
      });
      expect(calledUrls()).to.be.deep.equal(["https://node.example.com/transactions/check"]);
      expect(fetchSpy.mock.lastCall?.[1]?.method).to.be.equal("POST");
      expect(calledBodies()[0].outputs[0].value).to.be.equal("9007199254740993");
    });

    it("Should submit a transaction", async () => {
      mockAnswers(id(7));

      expect(await client.submitTransaction(transaction)).to.be.deep.equal({
        success: true,
        transactionId: id(7)
      });
      expect(calledUrls()).to.be.deep.equal(["https://node.example.com/transactions"]);
    });

    it("Should tell why a transaction was not accepted", async () => {
      mockAnswers({ error: 400, reason: "bad.request", detail: "Double spending attempt" });
      expect(await client.submitTransaction(transaction)).to.be.deep.equal({
        success: false,
        message: "Double spending attempt"
      });

      fetchSpy.mockRejectedValueOnce(new Error("fetch failed"));
      expect(await client.checkTransaction(transaction)).to.be.deep.equal({
        success: false,
        message: "fetch failed"
      });
    });

    it("Should not reduce transactions", () => {
      expect(() => client.reduceTransaction()).to.throw(NotSupportedError);
    });
  });

  describe("Errors", () => {
    const client = new ErgoNodeProvider("https://node.example.com");

    it("Should throw the message of the node", async () => {
      const cause = { error: 400, reason: "bad.request", detail: "Wrong modifierId format" };
      mockAnswers(cause, cause);

      const byTokenId = client.getBoxes({ where: { tokenId: "x" } });
      await expect(byTokenId).rejects.toThrow(BlockchainProviderError);
      await expect(byTokenId).rejects.toMatchObject({ message: "Wrong modifierId format", cause });

      const byBoxId = client.getBoxes({ where: { boxId: "x" } });
      await expect(byBoxId).rejects.toThrow("Wrong modifierId format");
    });

    it("Should suggest to enable the extra index", async () => {
      const hint = "Is the extra index enabled in the node (`ergo.node.extraIndex = true`)?";
      const cause = {
        error: 500,
        reason: "internal.error",
        detail: "Extra indexing is not enabled"
      };
      const detail = "Unhandled rejection: MethodRejection(HttpMethod(OPTIONS))";
      mockAnswers(cause, { ...cause, detail }, { ...cause, detail: null });

      await expect(client.getBoxes({ where: { tokenId: TOKEN_A } })).rejects.toThrow(
        `Extra indexing is not enabled. ${hint}`
      );
      await expect(client.getBoxes({ where: { ergoTree: ALICE } })).rejects.toThrow(
        `${detail}. ${hint}`
      );
      await expect(client.getHeaders({ take: 1 })).rejects.toThrow(/^internal\.error$/);
    });
  });

  describe("Page size", () => {
    const client = new ErgoNodeProvider("https://node.example.com");
    const where = { ergoTree: BOB };

    it.each([0, -1, 1.5, Number.NaN])("Should not take %s items", async (take) => {
      const streams = [
        client.streamBoxes({ where, take }),
        client.streamUnconfirmedTransactions({ where, take }),
        client.streamConfirmedTransactions({ where, take })
      ];

      const pages = [...streams.map((stream) => stream.next()), client.getHeaders({ take })];

      for (const page of pages) {
        await expect(page).rejects.toThrow("`take` must be a positive integer.");
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe("Hex filters", () => {
    const client = new ErgoNodeProvider("https://node.example.com");
    const [HEX, TX_ID, HEADER_ID] = ["ab", "cd", "ef"].map((byte) => byte.repeat(32));
    const box = { ...indexedBox(1, ALICE, [{ tokenId: TOKEN_A, amount: 1 }]), boxId: HEX };
    const tx = { ...indexedTx(1, [box], [box]), id: TX_ID, blockId: HEADER_ID };

    it("Should not depend on the case", async () => {
      const templateHash = hex.encode(blake2b256(new ErgoTree(ALICE).template));
      const from = "blockchain";
      const upper = {
        boxId: HEX.toUpperCase(),
        tokenId: TOKEN_A.toUpperCase(),
        templateHash: templateHash.toUpperCase(),
        ergoTree: ALICE.toUpperCase(),
        transactionId: TX_ID.toUpperCase(),
        headerId: HEADER_ID.toUpperCase()
      };
      const { boxId, tokenId, ergoTree, transactionId, headerId } = upper;

      mockAnswers(box, [box], [box], [box], tx, tx, { transactions: [tx] }, [tx]);

      const byId = { boxId, tokenId, templateHash: upper.templateHash, ergoTree };
      expect(await client.getBoxes({ where: byId, from })).to.have.length(1);

      const byTree = { ergoTree, ergoTrees: [ergoTree, ALICE], address: addressOf(ALICE), tokenId };
      expect(await client.getBoxes({ where: byTree, from })).to.have.length(1);

      const byTemplate = { templateHash: upper.templateHash, tokenId };
      expect(await client.getBoxes({ where: byTemplate, from })).to.have.length(1);
      expect(await client.getBoxes({ where: { tokenId }, from })).to.have.length(1);

      const byTx = { transactionId, ergoTree };
      expect(await client.getUnconfirmedTransactions({ where: byTx })).to.have.length(1);
      expect(
        await client.getConfirmedTransactions({ where: { ...byTx, headerId } })
      ).to.have.length(1);
      expect(await client.getConfirmedTransactions({ where: { headerId } })).to.have.length(1);
      expect(await client.getUnconfirmedTransactions({ where: { ergoTree } })).to.have.length(1);

      expect(calledUrls().map((url) => new URL(String(url)).pathname)).to.be.deep.equal([
        `/blockchain/box/byId/${HEX}`,
        "/blockchain/box/unspent/byErgoTree",
        `/blockchain/box/unspent/byTemplateHash/${templateHash}`,
        `/blockchain/box/unspent/byTokenId/${TOKEN_A}`,
        `/transactions/unconfirmed/byTransactionId/${TX_ID}`,
        `/blockchain/transaction/byId/${TX_ID}`,
        `/blockchain/block/byHeaderId/${HEADER_ID}`,
        "/transactions/unconfirmed/byErgoTree"
      ]);
    });

    it("Should reject empty strings instead of ignoring them", async () => {
      const address = addressOf(BOB);
      const queries = [
        client.getBoxes({ where: { address, boxId: "" } }),
        client.getBoxes({ where: { address, tokenId: "" } }),
        client.getBoxes({ where: { address, templateHash: "" } }),
        client.getBoxes({ where: { address, ergoTree: "" } }),
        client.getBoxes({ where: { address, ergoTrees: [ALICE, ""] } }),
        client.getUnconfirmedTransactions({ where: { address, transactionId: "" } }),
        client.getConfirmedTransactions({ where: { address, transactionId: "" } }),
        client.getConfirmedTransactions({ where: { address, headerId: "" } })
      ];

      for (const query of queries) {
        await expect(query).rejects.toThrow("A filter must not be an empty string.");
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe("Options", () => {
    const headersUrl = (base: string) => `${base}/blocks/lastHeaders/1`;

    it("Should keep the path of the base URL", async () => {
      mockAnswers([], [], []);
      const client = new ErgoNodeProvider("https://example.com/node");

      await client.getHeaders({ take: 1 });
      await client.setUrl("https://example.com/other/").getHeaders({ take: 1 });
      await client.setUrl("https://example.com").getHeaders({ take: 1 });

      expect(calledUrls()).to.be.deep.equal([
        headersUrl("https://example.com/node"),
        headersUrl("https://example.com/other"),
        headersUrl("https://example.com")
      ]);
    });

    it("Should not change the given options object", async () => {
      const options = { url: "https://node.example.com" };
      new ErgoNodeProvider(options).setUrl("https://other.example.com");

      expect(options.url).to.be.equal("https://node.example.com");
    });

    it("Should retry with the fallback nodes", async () => {
      const client = new ErgoNodeProvider({
        url: "https://node.example.com",
        retry: {
          attempts: 2,
          delay: 1,
          fallbacks: ["https://a.example.com/node", "https://b.example.com/"]
        }
      });
      fetchSpy
        .mockRejectedValueOnce(new Error("fetch failed"))
        .mockResolvedValueOnce({ status: 503, statusText: "Unavailable" } as Response)
        .mockResolvedValueOnce(resolveData([]));

      await client.getBoxes({ where: { ergoTree: ALICE } });

      const route =
        "blockchain/box/unspent/byErgoTree?offset=0&limit=1000&includeUnconfirmed=true&excludeMempoolSpent=true";
      expect(calledUrls()).to.be.deep.equal([
        `https://node.example.com/${route}`,
        `https://a.example.com/node/${route}`,
        `https://b.example.com/${route}`
      ]);
      expect(calledBodies()).to.be.deep.equal([ALICE, ALICE, ALICE]);
    });

    it("Should retry without fallback nodes", async () => {
      const client = new ErgoNodeProvider({
        url: "https://node.example.com",
        retry: { attempts: 1, delay: 1 }
      });
      fetchSpy.mockRejectedValueOnce(new Error("fetch failed"));
      mockAnswers([]);

      await client.getHeaders({ take: 1 });
      expect(calledUrls()).to.be.deep.equal(Array(2).fill(headersUrl("https://node.example.com")));
    });

    it("Should use the given parser and HTTP options", async () => {
      const parser = {
        parse: vi.fn((text: string) => JSON.parse(text)),
        stringify: vi.fn((value: unknown) => JSON.stringify(value))
      };
      const client = new ErgoNodeProvider({
        url: "https://node.example.com",
        parser: parser as never,
        httpOptions: { headers: { api_key: "secret" }, cache: "no-store" }
      });
      mockAnswers([], [indexedBox(1)]);

      await client.getHeaders({ take: 1 });
      expect(fetchSpy.mock.lastCall?.[1]).to.be.deep.equal({
        headers: { api_key: "secret" },
        cache: "no-store"
      });

      const [box] = await client.getBoxes({ where: { ergoTree: ALICE } });
      expect(box.value).to.be.equal(1000000n);
      expect(fetchSpy.mock.lastCall?.[1]).to.be.deep.equal({
        method: "POST",
        headers: { api_key: "secret", "content-type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(ALICE)
      });

      expect(parser.parse).toHaveBeenCalledTimes(2);
      expect(parser.stringify).toHaveBeenCalledTimes(1);
    });

    it("Should map amounts with the given mapper", async () => {
      const client = new ErgoNodeProvider("https://node.example.com").setBigIntMapper(Number);
      mockAnswers([indexedBox(1, ALICE, [{ tokenId: TOKEN_A, amount: 10 }])]);

      const [box] = await client.getBoxes({ where: { ergoTree: ALICE } });

      expect(box.value).to.be.equal(1000000);
      expect(box.assets).to.be.deep.equal([{ tokenId: TOKEN_A, amount: 10 }]);
    });
  });
});
