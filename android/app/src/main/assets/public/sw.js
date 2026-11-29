/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "af1d0b74873eb6f157f5ee6ebc9a7f50"
  }, {
    "url": "pwa-512x512.png",
    "revision": "fd0a4bc7e60b7f423b036129fa60cb8b"
  }, {
    "url": "pwa-192x192.png",
    "revision": "97b083221876006d126ec607a4169f3a"
  }, {
    "url": "offline-chemistry-bank.json",
    "revision": "ac6d05cef9992b19984c275a2b607c9e"
  }, {
    "url": "index.html",
    "revision": "15bfc0e19dc4f5b3d772536cc8518807"
  }, {
    "url": "icon.svg",
    "revision": "92fac175d529d3422b0e89f85d803ad1"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "a1b452a6af0fb07d1cbb92603d09acdb"
  }, {
    "url": "src/assets/images/chem_solutions_electrochemistry_1795875420213.jpg",
    "revision": "ccba6b12308b233103b9de3bfef8d082"
  }, {
    "url": "src/assets/images/chem_kinetics_dblock_1795875421887.jpg",
    "revision": "e2e152f17cb5a13a7a36c9071c30c2ef"
  }, {
    "url": "src/assets/images/chem_haloalkanes_alcohols_1795875421983.jpg",
    "revision": "fad077962168c9bf6ae44f04f250e81b"
  }, {
    "url": "src/assets/images/chem_coordination_compounds_1795875421516.jpg",
    "revision": "1631af694c0ed16e7466506a812b9e65"
  }, {
    "url": "src/assets/images/chem_amines_biomolecules_1795875422427.jpg",
    "revision": "5a8e9b14eb2aa625cb1b32d5a15e556a"
  }, {
    "url": "src/assets/images/chem_aldehydes_ketones_1795875422669.jpg",
    "revision": "eba1c1dd55d66a9b65f10e7797ee9204"
  }, {
    "url": "assets/purify.es-BQJV6A36.js",
    "revision": null
  }, {
    "url": "assets/index.es-D9nxSfnY.js",
    "revision": null
  }, {
    "url": "assets/index-jaUEbpSb.css",
    "revision": null
  }, {
    "url": "assets/index-CGmocSjc.js",
    "revision": null
  }, {
    "url": "assets/html2canvas-XKg5gndh.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "a1b452a6af0fb07d1cbb92603d09acdb"
  }, {
    "url": "icon.svg",
    "revision": "92fac175d529d3422b0e89f85d803ad1"
  }, {
    "url": "offline-chemistry-bank.json",
    "revision": "ac6d05cef9992b19984c275a2b607c9e"
  }, {
    "url": "pwa-192x192.png",
    "revision": "97b083221876006d126ec607a4169f3a"
  }, {
    "url": "pwa-512x512.png",
    "revision": "fd0a4bc7e60b7f423b036129fa60cb8b"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "af1d0b74873eb6f157f5ee6ebc9a7f50"
  }, {
    "url": "manifest.webmanifest",
    "revision": "c834e8f40aab3d6d209b12233574cae8"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//, /^\/downloads\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
