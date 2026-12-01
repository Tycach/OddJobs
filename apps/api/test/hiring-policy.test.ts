import assert from "node:assert/strict"

import test from "node:test"

import { getHiringEligibility } from "../src/marketplace/hiring-policy.js"

test("hirer KYC is required only after ten jobs and only approval unlocks more", () => {
  for (let jobsPosted = 0; jobsPosted < 10; jobsPosted += 1) {
    const eligibility = getHiringEligibility(jobsPosted, "not_started")

    assert.equal(eligibility.canPostJob, true)

    assert.equal(eligibility.remainingFreePosts, 10 - jobsPosted)
  }

  for (const verificationStatus of [
    "not_started",
    "in_review",
    "rejected",
  ] as const) {
    const eligibility = getHiringEligibility(10, verificationStatus)

    assert.equal(eligibility.canPostJob, false)

    assert.equal(eligibility.verificationRequired, true)

    assert.equal(eligibility.remainingFreePosts, 0)
  }

  const approved = getHiringEligibility(10, "verified")

  assert.equal(approved.canPostJob, true)

  assert.equal(getHiringEligibility(12, "verified").canPostJob, true)
})
