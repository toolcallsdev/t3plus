import assert from "node:assert/strict";
import { test } from "node:test";
import { routeHref, routePath } from "../src/route.js";
import { threadKeyFromPath } from "../src/threadKey.js";

const at = (pathname, hash = "") => ({ location: { pathname, hash } });

test("the hosted app keeps its route in the path", () => {
  const win = at("/env-1/thread-1", "#t3plus");
  assert.equal(routePath(win), "/env-1/thread-1");
  assert.equal(routeHref(win, "/env-1/thread-2"), "/env-1/thread-2");
});

test("desktop hash history keeps its route after the hash", () => {
  const win = at("/", "#/env-1/thread-1?panel=diff");
  assert.equal(routePath(win), "/env-1/thread-1");
  assert.equal(routeHref(win, "/env-1/thread-2"), "#/env-1/thread-2");
  assert.notEqual(threadKeyFromPath(routePath(win)), threadKeyFromPath(win.location.pathname));
  assert.equal(threadKeyFromPath(routePath(win)), threadKeyFromPath("/env-1/thread-1"));
});
