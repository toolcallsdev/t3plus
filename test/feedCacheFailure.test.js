// A feed that arrives fresh must be shown even when its cache write fails or never
// finishes. The desktop app's storage is IndexedDB; after a disk-full error the
// connection can stay broken until reload, and a write that throws (or hangs)
// used to discard the fresh data, so the usage widgets froze on an old value.
import assert from "node:assert/strict";
import test from "node:test";
import { createBotFeed } from "../src/botFeed.js";
import { createHomeFeed } from "../src/homeData.js";

const HOME = JSON.stringify({ version: 1, generatedAt: "2026-12-19T07:54:35Z" });
const BOTS = JSON.stringify({ version: 1, bots: [] });

function areaWith(set) {
  return { get: async () => ({}), set };
}
const remote = (text) => async () => ({ ok: true, status: 200, text });
const within = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`still pending after ${ms} ms`)), ms))]);

for (const [name, make, text] of [
  ["home feed", (area) => createHomeFeed({ area, fetchRemote: remote(HOME) }), HOME],
  ["bot feed", (area) => createBotFeed({ area, fetchRemote: remote(BOTS) }), BOTS],
]) {
  test(`${name}: a cache write that throws still returns the fresh feed`, async () => {
    const feed = make(areaWith(async () => {
      throw new Error("UnknownError: disk full");
    }));
    const loaded = await within(feed.load(), 1000);
    assert.ok(loaded, "fresh feed returned");
  });

  test(`${name}: a cache write that never finishes still returns the fresh feed`, async () => {
    const feed = make(areaWith(() => new Promise(() => {})));
    const loaded = await within(feed.load(), 1000);
    assert.ok(loaded, "fresh feed returned");
  });

  test(`${name}: a failed cache write is retried on the next load`, async () => {
    const writes = [];
    let fail = true;
    const feed = make(areaWith(async (items) => {
      writes.push(items);
      if (fail) throw new Error("disk full");
    }));
    await feed.load();
    await new Promise((r) => setTimeout(r, 0)); // the failed write settles; polls are minutes apart
    fail = false;
    await feed.load();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(writes.length, 2, "same text written again after the failure");
    assert.equal(Object.values(writes[1])[0].text, text);
  });
}
