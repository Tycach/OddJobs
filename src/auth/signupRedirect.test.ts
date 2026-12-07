import assert from "node:assert/strict"
import test from "node:test"

import { getAuthenticatedRoute } from "../app/access"
import { getSignupRedirectUrl } from "./signupRedirect"

test("worker signup confirmations return to worker account setup", () => {
  const redirect = new URL(getSignupRedirectUrl("https://oddjobs.example", "supplier"))
  assert.equal(redirect.toString(), "https://oddjobs.example/signup/worker")
  assert.deepEqual(
    getAuthenticatedRoute(redirect.pathname, ["consumer"]),
    { role: "consumer", screen: "providerApply" },
  )
})

test("hirer signup confirmations keep the hirer workspace hint", () => {
  assert.equal(
    getSignupRedirectUrl("https://oddjobs.example", "customer"),
    "https://oddjobs.example/login?workspace=consumer",
  )
})
