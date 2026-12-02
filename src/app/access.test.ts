import assert from "node:assert/strict"

import test from "node:test"

import {
  getAuthenticatedRoute,
  getWorkspaceRoute,
  navigation,
  workspacePath,
} from "./access"

test("consumer login with a worker hint stays in the hirer workspace", () => {
  assert.deepEqual(
    getAuthenticatedRoute("/login", ["consumer"], "?workspace=provider"),
    { role: "consumer", screen: "home" },
  )
})

test("an unassigned admin hint resolves to the user's assigned workspace", () => {
  assert.deepEqual(
    getAuthenticatedRoute("/login", ["provider"], "?workspace=admin"),
    { role: "provider", screen: "providerHome" },
  )
})

test("admin login is deterministic for multi-role accounts", () => {
  assert.deepEqual(
    getAuthenticatedRoute("/login", ["consumer", "admin"]),

    { role: "admin", screen: "overview" },
  )

  assert.deepEqual(
    getAuthenticatedRoute(
      "/login",
      ["consumer", "admin"],
      "?workspace=provider",
    ),

    { role: "admin", screen: "overview" },
  )
})

test("worker application remains available through the explicit worker signup flow", () => {
  const route = getAuthenticatedRoute("/signup/worker", ["consumer"])

  assert.deepEqual(route, { role: "consumer", screen: "providerApply" })

  assert.equal(workspacePath(route), "/signup/worker")
})

test("legacy worker application URLs resolve to the user's normal login destination", () => {
  assert.deepEqual(getWorkspaceRoute("/consumer/providerApply"), {
    role: "consumer",

    screen: "login",
  })

  assert.deepEqual(
    getAuthenticatedRoute("/consumer/providerApply", ["consumer"]),

    { role: "consumer", screen: "home" },
  )

  assert.deepEqual(
    getAuthenticatedRoute("/consumer/providerApply", ["consumer", "admin"]),

    { role: "admin", screen: "overview" },
  )
})

test("hirers and workers can reach the dedicated support inbox", () => {
  for (const role of ["consumer", "provider"] as const) {
    assert.deepEqual(getWorkspaceRoute(`/${role}/support`), { role, screen: "support" })
    assert.ok(navigation[role].some((item) => item.screen === "support"))
  }
  assert.equal(navigation.consumer.find((item) => item.screen === "dispute")?.label, "Report an issue")
})
