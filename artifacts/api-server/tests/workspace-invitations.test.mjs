import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hasVerifiedWorkspaceInvitationEmail,
  hashWorkspaceInvitationToken,
} from "../src/lib/workspace-invitations.ts";

test("invitation tokens are stored as SHA-256 hashes, not raw bearer tokens", () => {
  const token = "one-time-secret-invitation-token";
  const hash = hashWorkspaceInvitationToken(token);

  assert.equal(hash, hashWorkspaceInvitationToken(token));
  assert.equal(hash.length, 64);
  assert.notEqual(hash, token);
});

test("only the matching verified email can accept an invitation", () => {
  const emailAddresses = [
    { emailAddress: "other@example.com", verification: { status: "verified" } },
    { emailAddress: "Teammate@Example.com", verification: { status: "unverified" } },
  ];

  assert.equal(
    hasVerifiedWorkspaceInvitationEmail("teammate@example.com", emailAddresses),
    false,
  );
  assert.equal(
    hasVerifiedWorkspaceInvitationEmail("different@example.com", emailAddresses),
    false,
  );
});

test("verified invitation email matching ignores casing and surrounding whitespace", () => {
  assert.equal(
    hasVerifiedWorkspaceInvitationEmail(" teammate@example.com ", [
      { emailAddress: "Teammate@Example.com", verification: { status: "verified" } },
    ]),
    true,
  );
});
