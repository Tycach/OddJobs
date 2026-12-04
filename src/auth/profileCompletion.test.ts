import assert from "node:assert/strict"

import test from "node:test"

import { requiresProfileNameCompletion } from "./profileCompletion"

test("asks for a name when a new profile has no provider-supplied full name", () => {
  assert.equal(requiresProfileNameCompletion(true, undefined), true)

  assert.equal(requiresProfileNameCompletion(true, "  "), true)
})

test("does not ask existing accounts to complete their profile on every sign-in", () => {
  assert.equal(requiresProfileNameCompletion(false, undefined), false)
})

test("does not ask when the provider supplied a usable name", () => {
  assert.equal(requiresProfileNameCompletion(true, "Ada Lovelace"), false)
})
