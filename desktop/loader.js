// Loads t3+ (github.com/alextyhwang/t3plus, PolyForm Noncommercial 1.0.0) into this
// custom frontend in place of its Chrome extension, when the t3+ toggle is on.
// Required Notice: Copyright 2026 Alex Wang (https://github.com/alextyhwang/t3plus)
//
// The extension's chrome.* APIs are replaced: storage lives in this page's own
// IndexedDB database (not localStorage, which T3 itself uses and t3+ could fill
// with wallpapers), and feed requests go straight to the loopback feed server.
(function () {
  "use strict";
  var ENABLED_KEY = "t3code:t3plus:enabled";
  var BASE = "/t3plus/";
  var FEED_BASE = "http://127.0.0.1:4379/";
  var FEEDS = ["t3plus.json", "t3plus-bots.json", "t3plus-home.json"];

  var enabled = true;
  try {
    enabled = window.localStorage.getItem(ENABLED_KEY) !== "0";
  } catch (_error) {
    enabled = true;
  }

  // One connection, reopened whenever it fails: the browser can close it (after a
  // disk-full error, for one), and a cached dead connection used to leave storage
  // broken until the page reloaded.
  var dbPromise = null;
  function forgetDb(promise) {
    if (dbPromise === promise) dbPromise = null;
  }
  function openDb() {
    if (dbPromise) return dbPromise;
    var opening = new Promise(function (resolve, reject) {
      var request = indexedDB.open("t3plus-desktop", 1);
      request.onupgradeneeded = function () {
        request.result.createObjectStore("local");
        request.result.createObjectStore("sync");
      };
      request.onsuccess = function () {
        var db = request.result;
        db.onclose = function () {
          forgetDb(opening);
        };
        db.onversionchange = function () {
          forgetDb(opening);
          try {
            db.close();
          } catch (_error) {
            /* already closed */
          }
        };
        resolve(db);
      };
      request.onerror = function () {
        forgetDb(opening);
        reject(request.error);
      };
    });
    dbPromise = opening;
    return opening;
  }

  // Runs one transaction; if the connection is dead (transaction() throws, or the
  // transaction errors or aborts), the next call opens a fresh one. A failure on a
  // connection that was reused is retried once on a fresh connection.
  function withTransaction(run) {
    function attempt(retry) {
      var current = openDb();
      return current
        .then(function (db) {
          return new Promise(function (resolve, reject) {
            var transaction;
            try {
              transaction = run(db, resolve);
            } catch (error) {
              reject(error);
              return;
            }
            transaction.onerror = function () {
              reject(transaction.error || new Error("IndexedDB transaction failed"));
            };
            transaction.onabort = function () {
              reject(transaction.error || new Error("IndexedDB transaction aborted"));
            };
          });
        })
        .catch(function (error) {
          forgetDb(current);
          if (retry) return attempt(false);
          throw error;
        });
    }
    return attempt(true);
  }

  function readAll(area) {
    return withTransaction(function (db, resolve) {
      var out = {};
      var transaction = db.transaction(area, "readonly");
      var cursor = transaction.objectStore(area).openCursor();
      cursor.onsuccess = function () {
        var entry = cursor.result;
        if (!entry) return;
        out[entry.key] = entry.value;
        entry.continue();
      };
      transaction.oncomplete = function () {
        resolve(out);
      };
      return transaction;
    });
  }

  function write(area, puts, deletes, clearAll) {
    return withTransaction(function (db, resolve) {
      var transaction = db.transaction(area, "readwrite");
      var store = transaction.objectStore(area);
      if (clearAll) store.clear();
      Object.keys(puts).forEach(function (key) {
        store.put(puts[key], key);
      });
      deletes.forEach(function (key) {
        store.delete(key);
      });
      transaction.oncomplete = function () {
        resolve();
      };
      return transaction;
    });
  }

  var changeListeners = [];
  function notify(changes, area) {
    if (Object.keys(changes).length === 0) return;
    changeListeners.slice().forEach(function (listener) {
      try {
        listener(changes, area);
      } catch (error) {
        console.error("[t3+] storage listener failed", error);
      }
    });
  }

  function withCallback(promise, callback) {
    if (typeof callback === "function") {
      promise.then(callback, function () {
        callback(undefined);
      });
    }
    return promise;
  }

  function storageArea(area) {
    return {
      get: function (keys, callback) {
        if (typeof keys === "function") {
          callback = keys;
          keys = null;
        }
        var result = readAll(area).then(function (all) {
          if (keys === null || keys === undefined) return all;
          var out = {};
          if (typeof keys === "string") keys = [keys];
          if (Array.isArray(keys)) {
            keys.forEach(function (key) {
              if (Object.prototype.hasOwnProperty.call(all, key)) out[key] = all[key];
            });
            return out;
          }
          Object.keys(keys).forEach(function (key) {
            out[key] = Object.prototype.hasOwnProperty.call(all, key) ? all[key] : keys[key];
          });
          return out;
        });
        return withCallback(result, callback);
      },
      set: function (items, callback) {
        var result = readAll(area).then(function (before) {
          var copy = JSON.parse(JSON.stringify(items));
          return write(area, copy, [], false).then(function () {
            var changes = {};
            Object.keys(copy).forEach(function (key) {
              changes[key] = { oldValue: before[key], newValue: copy[key] };
            });
            notify(changes, area);
          });
        });
        return withCallback(result, callback);
      },
      remove: function (keys, callback) {
        var list = typeof keys === "string" ? [keys] : keys;
        var result = readAll(area).then(function (before) {
          return write(area, {}, list, false).then(function () {
            var changes = {};
            list.forEach(function (key) {
              if (Object.prototype.hasOwnProperty.call(before, key))
                changes[key] = { oldValue: before[key] };
            });
            notify(changes, area);
          });
        });
        return withCallback(result, callback);
      },
      clear: function (callback) {
        var result = readAll(area).then(function (before) {
          return write(area, {}, [], true).then(function () {
            var changes = {};
            Object.keys(before).forEach(function (key) {
              changes[key] = { oldValue: before[key] };
            });
            notify(changes, area);
          });
        });
        return withCallback(result, callback);
      },
    };
  }

  function fetchFeed(url) {
    var name =
      typeof url === "string" && url.indexOf(FEED_BASE) === 0 ? url.slice(FEED_BASE.length) : null;
    if (FEEDS.indexOf(name) === -1) {
      return Promise.resolve({
        ok: false,
        status: 0,
        error: "URL is not a configured t3+ endpoint.",
      });
    }
    return fetch(url, { cache: "no-store", credentials: "omit", redirect: "error" }).then(
      function (response) {
        return response.text().then(function (text) {
          return { ok: response.ok, status: response.status, text: text };
        });
      },
      function (error) {
        console.warn("[t3+] feed request failed", url, error);
        return {
          ok: false,
          status: 0,
          error: error instanceof Error ? error.message : String(error),
        };
      },
    );
  }

  function handle(message) {
    if (message && message.type === "t3plus/fetch-config") return fetchFeed(message.url);
    return Promise.resolve({ ok: false, status: 0, error: "Not available in the T3 desktop app." });
  }

  var chromeApi = window.chrome || {};
  chromeApi.runtime = {
    id: undefined,
    lastError: undefined,
    getURL: function (path) {
      return BASE + String(path).replace(/^\//, "");
    },
    getManifest: function () {
      return { manifest_version: 3, name: "t3+", version: "0.19.2-desktop" };
    },
    sendMessage: function (message, callback) {
      return withCallback(handle(message), callback);
    },
    onMessage: {
      addListener: function () {},
      removeListener: function () {},
      hasListener: function () {
        return false;
      },
    },
  };
  chromeApi.storage = {
    local: storageArea("local"),
    sync: storageArea("sync"),
    onChanged: {
      addListener: function (listener) {
        changeListeners.push(listener);
      },
      removeListener: function (listener) {
        changeListeners = changeListeners.filter(function (entry) {
          return entry !== listener;
        });
      },
      hasListener: function (listener) {
        return changeListeners.indexOf(listener) !== -1;
      },
    },
  };
  window.chrome = chromeApi;

  // The running copy announces itself (patched t3+ src/content/index.js) so it can be
  // stopped at once. Each start runs a fresh copy of content.js.
  var running = null;
  var style = null;
  var starts = 0;
  window.addEventListener("t3plus:app", function (event) {
    running = event.detail;
  });

  function start() {
    // A copy whose runtime id is gone stops itself (t3+ app.js isAlive), so a stopped
    // copy's late timers cannot come back.
    chromeApi.runtime.id = "t3plus-desktop-" + ++starts;
    style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = BASE + "content.css";
    document.head.appendChild(style);
    var run = starts;
    seedSettings().then(function () {
      if (run !== starts || !enabled) return;
      var script = document.createElement("script");
      script.src = BASE + "content.js" + (run > 1 ? "?run=" + run : "");
      script.async = false;
      document.head.appendChild(script);
    });
  }

  // Owner's default for this build: no background glow. Saved only when t3+ has no
  // settings yet; t3+ fills the rest from its defaults, and Settings → t3+ can turn
  // the glow back on.
  var SETTINGS_KEY = "t3plus.settings.v1";
  function seedSettings() {
    // A failed read or write only skips the seed; t3+ still starts.
    return readAll("local")
      .then(function (all) {
        if (Object.prototype.hasOwnProperty.call(all, SETTINGS_KEY)) return undefined;
        var seed = {};
        seed[SETTINGS_KEY] = { version: 2, composerGradient: { enabled: false } };
        return write("local", seed, [], false);
      })
      .catch(function (error) {
        console.warn("[t3+] could not seed settings", error);
      });
  }

  function stop() {
    chromeApi.runtime.id = undefined;
    changeListeners = [];
    if (running) {
      try {
        running.stop();
      } catch (error) {
        console.error("[t3+] stop failed", error);
      }
    }
    running = null;
    if (style) style.remove();
    style = null;
  }

  function setEnabled(next) {
    if (next === enabled) return;
    enabled = next;
    try {
      window.localStorage.setItem(ENABLED_KEY, next ? "1" : "0");
    } catch (_error) {
      // Storage can be blocked; the choice then lasts until the window reloads.
    }
    document.documentElement.setAttribute("data-t3plus-desktop", next ? "on" : "off");
    if (next) start();
    else stop();
  }

  window.t3plusDesktop = {
    isEnabled: function () {
      return enabled;
    },
    setEnabled: setEnabled,
  };

  document.documentElement.setAttribute("data-t3plus-desktop", enabled ? "on" : "off");
  if (enabled) start();
})();
