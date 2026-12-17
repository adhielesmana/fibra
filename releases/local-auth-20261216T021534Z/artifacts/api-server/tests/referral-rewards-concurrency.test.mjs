import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { after } from "node:test";
import { build } from "esbuild";

const testDirectory = await mkdtemp(join(tmpdir(), "fibra-referral-core-"));
const bundledCore = join(testDirectory, "referral-reward-core.mjs");
await build({
  entryPoints: [new URL("../src/lib/referral-reward-core.ts", import.meta.url).pathname],
  outfile: bundledCore,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
});
const { awardFirstPaymentReferral } = await import(pathToFileURL(bundledCore).href);
after(async () => {
  await rm(testDirectory, { recursive: true, force: true });
});

function createLock() {
  let tail = Promise.resolve();
  return async () => {
    let release;
    const next = new Promise(resolve => { release = resolve; });
    const previous = tail;
    tail = next;
    await previous;
    return release;
  };
}

function createReferralStore() {
  const referral = {
    id: "referral-1",
    referrerOrganizationId: "org-inviter",
    referredOrganizationId: "org-invitee",
    status: "pending",
    rewardAmount: 12_500,
    firstPaymentReference: null,
    firstPaymentAt: null,
    rewardLedgerTransactionId: null,
  };
  const wallet = { balance: 5_000, heldBalance: 1_000 };
  const ledger = [];
  const acquireReferralLock = createLock();
  const acquireWalletLock = createLock();
  let nextLedgerId = 1;

  return {
    referral,
    wallet,
    ledger,
    async transaction(callback) {
      const releases = [];
      const tx = {
        async lockReferral(referredOrganizationId) {
          releases.push(await acquireReferralLock());
          return referral.referredOrganizationId === referredOrganizationId ? referral : null;
        },
        async lockWallet(referrerOrganizationId) {
          releases.push(await acquireWalletLock());
          return referrerOrganizationId === referral.referrerOrganizationId ? wallet : null;
        },
        async creditWallet(input) {
          wallet.balance = input.balance;
          const id = `ledger-${nextLedgerId++}`;
          ledger.push({ ...input, id });
          return id;
        },
        async markRewarded(input) {
          Object.assign(referral, {
            status: "rewarded",
            firstPaymentAt: input.paidAt,
            firstPaymentReference: input.paymentReference,
            rewardLedgerTransactionId: input.ledgerTransactionId,
          });
        },
      };
      try {
        return await callback(tx);
      } finally {
        for (const release of releases.reverse()) release();
      }
    },
  };
}

test("concurrent first-payment confirmations credit the inviter exactly once", async () => {
  const store = createReferralStore();
  const confirmPayment = () => store.transaction(tx => awardFirstPaymentReferral(
    tx,
    "org-invitee",
    "admin-user",
    "invoice-123",
    new Date("2026-12-10T00:00:00.000Z"),
    true,
  ));

  const results = await Promise.all([confirmPayment(), confirmPayment()]);

  assert.deepEqual(results.sort(), [false, true]);
  assert.equal(store.wallet.balance, 17_500);
  assert.equal(store.ledger.length, 1);
  assert.equal(store.ledger[0].referralId, "referral-1");
  assert.equal(store.referral.status, "rewarded");
});
