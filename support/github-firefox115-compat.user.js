// ==UserScript==
// @name         GitHub Firefox 115 compatibility patch
// @namespace    local.github.firefox115.compat
// @version      1.0.0
// @description  Adds Promise.withResolvers for older Firefox builds so GitHub's newer UI can initialize.
// @match        https://github.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  // Firefox 115 does not implement Promise.withResolvers (added in Firefox 121).
  // Define the missing method before GitHub's page scripts execute.
  if (typeof Promise.withResolvers !== 'function') {
    Object.defineProperty(Promise, 'withResolvers', {
      configurable: true,
      writable: true,
      value: function withResolvers() {
        const PromiseConstructor = this;
        let resolve;
        let reject;
        const promise = new PromiseConstructor((res, rej) => {
          resolve = res;
          reject = rej;
        });
        return { promise, resolve, reject };
      },
    });
  }
})();
