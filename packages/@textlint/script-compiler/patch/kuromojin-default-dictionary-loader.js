"use strict";
const fs = require("fs");
const path = require("path");
/**
 * webpack loader for `kuromojin/lib/defaultDictionaryPath.browser.mjs` (kuromojin >= 3.1.0)
 *
 * The original file refers to the dictionary with `new URL("../dict/kuromojin.dict", import.meta.url)`.
 * webpack emits the dictionary as another file for it, but a worker has to be a single file:
 * the browser extension runs the worker from a Blob URL.
 * This loader replaces the path with the URL of the same version on the CDN.
 */
module.exports = function () {
    const packageJsonPath = path.join(this.context, "../package.json");
    this.addDependency(packageJsonPath);
    const { version } = JSON.parse(fs.readFileSync(packageJsonPath, "utf-8"));
    const url = `https://cdn.jsdelivr.net/npm/kuromojin@${version}/dict/kuromojin.dict`;
    return `export const defaultDictionaryPath = () => ${JSON.stringify(url)};`;
};
