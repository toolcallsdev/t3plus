// desktop/loader.js replaces chrome.storage with IndexedDB. A connection that the
// browser closed (after a disk-full error, for one) must be reopened on the next
// call, and an aborted write must reject instead of hanging. Before, the first
// connection was cached forever, so storage stayed broken until the page reloaded.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";

const LOADER = readFileSync(new URL("../desktop/loader.js", import.meta.url), "utf8");

/**
 * A small in-memory IndexedDB. `modeFor(n)` says how the n-th opened connection behaves:
 * "live" works, "closed" throws InvalidStateError from transaction(), "abort" aborts writes.
 */
function fakeIndexedDB(modeFor) {
  const stores = { local: new Map(), sync: new Map() };
  const later = (fn) => setTimeout(fn, 0);
  const idb = { opened: 0 };
  function makeDb(mode) {
    return {
      close() {},
      createObjectStore() {},
      transaction(name) {
        if (mode === "closed") {
          const error = new Error("The database connection is closing.");
          error.name = "InvalidStateError";
          throw error;
        }
        const data = stores[name];
        const tx = { error: null };
        const writes = [];
        let reading = false;
        tx.objectStore = () => ({
          openCursor() {
            reading = true;
            const req = {};
            const entries = [...data.entries()];
            let i = 0;
            const step = () => {
              const entry = entries[i];
              req.result = entry ? { key: entry[0], value: entry[1], continue: () => { i += 1; later(step); } } : null;
              req.onsuccess?.();
              if (!entry) later(() => tx.oncomplete?.());
            };
            later(step);
            return req;
          },
          put: (value, key) => writes.push(() => data.set(key, value)),
          delete: (key) => writes.push(() => data.delete(key)),
          clear: () => writes.push(() => data.clear()),
        });
        later(() => {
          if (reading) return;
          if (mode === "abort") {
            tx.error = Object.assign(new Error("Quota exceeded"), { name: "QuotaExceededError" });
            tx.onabort?.();
            return;
          }
          for (const write of writes) write();
          tx.oncomplete?.();
        });
        return tx;
      },
    };
  }
  idb.open = () => {
    const req = {};
    idb.opened += 1;
    const mode = modeFor(idb.opened);
    later(() => {
      req.result = makeDb(mode);
      req.onupgradeneeded?.();
      req.onsuccess?.();
    });
    return req;
  };
  return idb;
}

function loadWith(idb) {
  const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", { runScripts: "outside-only", url: "http://127.0.0.1/" });
  dom.window.indexedDB = idb;
  dom.window.fetch = async () => ({ ok: false, status: 0, text: async () => "" });
  dom.window.eval(LOADER);
  return dom.window.chrome.storage.local;
}

const within = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`still pending after ${ms} ms`)), ms))]);

test("desktop loader: a closed connection is reopened on the next storage call", async () => {
  // Connection 1 is closed (every transaction throws); a fresh connection works.
  const idb = fakeIndexedDB((n) => (n === 1 ? "closed" : "live"));
  const local = loadWith(idb);
  await new Promise((r) => setTimeout(r, 20)); // the loader's own start-up read
  await within(local.set({ k: 2 }), 1000);
  // The value comes from the loader's jsdom realm, so compare plain JSON.
  assert.equal(JSON.stringify(await within(local.get("k"), 1000)), JSON.stringify({ k: 2 }), "write lands on a fresh connection");
  assert.ok(idb.opened >= 2, "the database was reopened");
});

test("desktop loader: an aborted write rejects instead of hanging", async () => {
  const idb = fakeIndexedDB(() => "abort");
  const local = loadWith(idb);
  await new Promise((r) => setTimeout(r, 20));
  await assert.rejects(within(local.set({ k: 1 }), 1000), (error) => !/still pending/.test(error.message));
});
