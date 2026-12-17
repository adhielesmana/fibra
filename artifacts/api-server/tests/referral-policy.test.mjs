import assert from "node:assert/strict";
import test from "node:test";
import {
  availableWalletBalanceAfterCharge,
  referralRewardForWorkspaceKind,
  shouldRewardReferral,
} from "../src/lib/referral-policy.ts";

test("selects a referral reward by the referred workspace kind", () => {
  const settings = { ispRewardAmount: 25_000, providerRewardAmount: 50_000 };

  assert.equal(referralRewardForWorkspaceKind("isp", settings), 25_000);
  assert.equal(referralRewardForWorkspaceKind("provider", settings), 50_000);
  assert.equal(referralRewardForWorkspaceKind("isp", undefined), 0);
});

test("issues a referral reward only for the first confirmed payment", () => {
  assert.equal(shouldRewardReferral("pending", true), true);
  assert.equal(shouldRewardReferral("pending", false), false);
  assert.equal(shouldRewardReferral("rewarded", true), false);
  assert.equal(shouldRewardReferral("rejected", true), false);
});

test("provider fee wallet payment cannot spend held or insufficient credit", () => {
  assert.equal(availableWalletBalanceAfterCharge(100_000, 20_000, 50_000), 50_000);
  assert.equal(availableWalletBalanceAfterCharge(100_000, 70_000, 50_000), null);
  assert.equal(availableWalletBalanceAfterCharge(40_000, 0, 50_000), null);
});
