import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as vm from "vm";
import webpack from "webpack";
import { createWebpackConfig } from "../src/compiler";

const KUROMOJI_DICTIONARY_URL = "https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict";
const kuromojinVersion = JSON.parse(
    fs.readFileSync(path.join(path.dirname(require.resolve("kuromojin")), "../package.json"), "utf-8")
).version;
const KUROMOJIN_DICTIONARY_URL = `https://cdn.jsdelivr.net/npm/kuromojin@${kuromojinVersion}/dict/kuromojin.dict`;

const metadata = { name: "test", namespace: "test", homepage: "https://example.com", version: "0.0.0", config: {} };

/** Bundle a module that exports `tokenize` of kuromojin */
const bundle = async (kuromojinName: string) => {
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "script-compiler-"));
    try {
        const inputFilePath = path.join(dir, "input.js");
        const outputDir = path.join(dir, "dist");
        const modulePath = JSON.stringify(require.resolve(kuromojinName));
        await fs.promises.writeFile(inputFilePath, `self.tokenize = require(${modulePath}).tokenize;`);
        const config = createWebpackConfig({ inputFilePath, outputDir, mode: "development", metadata });
        await new Promise<void>((resolve, reject) => {
            webpack(config, (error, stats) => {
                if (error || stats?.hasErrors()) {
                    return reject(error ?? new Error(stats?.toString()));
                }
                resolve();
            });
        });
        return {
            files: await fs.promises.readdir(outputDir),
            code: await fs.promises.readFile(path.join(outputDir, "textlint-worker.js"), "utf-8")
        };
    } finally {
        await fs.promises.rm(dir, { recursive: true, force: true });
    }
};

/** Run the bundle like a worker, and return the URLs that kuromojin >= 3.1.0 fetches */
const getFetchedUrls = async (code: string, globals: {} = {}) => {
    const urls: string[] = [];
    const self: any = {};
    const fetch = async (url: string) => {
        urls.push(url);
        return { ok: false, status: 404, statusText: "Not Found" };
    };
    vm.runInNewContext(code, { self, fetch, ...globals });
    await assert.rejects(self.tokenize("text"));
    return urls;
};

describe("dictionary of kuromojin", function () {
    this.timeout(60 * 1000);
    const originalDicPath = process.env.KUROMOJIN_DIC_PATH;
    beforeEach(() => {
        delete process.env.KUROMOJIN_DIC_PATH;
    });
    after(() => {
        if (originalDicPath === undefined) {
            delete process.env.KUROMOJIN_DIC_PATH;
        } else {
            process.env.KUROMOJIN_DIC_PATH = originalDicPath;
        }
    });

    it("uses the dictionary of the same version on the CDN with kuromojin >= 3.1.0", async () => {
        const { code, files } = await bundle("kuromojin");
        assert.deepStrictEqual(await getFetchedUrls(code), [KUROMOJIN_DICTIONARY_URL]);
        assert.deepStrictEqual(files, ["textlint-worker.js"], "the worker should be a single file");
    });
    it("prefers globalThis.kuromojin.dicPath to the default with kuromojin >= 3.1.0", async () => {
        const { code } = await bundle("kuromojin");
        const dicPath = "https://example.com/global.dict";
        assert.deepStrictEqual(await getFetchedUrls(code, { kuromojin: { dicPath } }), [dicPath]);
    });
    it("uses the dictionary of kuromoji.js with kuromojin 3.0.x", async () => {
        const { code } = await bundle("kuromojin-3.0");
        assert.ok(code.includes(KUROMOJI_DICTIONARY_URL));
    });
    it("uses KUROMOJIN_DIC_PATH of the compile for every version", async () => {
        const dicPath = "https://example.com/env.dict";
        process.env.KUROMOJIN_DIC_PATH = dicPath;
        const { code } = await bundle("kuromojin");
        assert.deepStrictEqual(await getFetchedUrls(code), [dicPath]);
        const old = await bundle("kuromojin-3.0");
        assert.ok(old.code.includes(dicPath));
        assert.ok(!old.code.includes(KUROMOJI_DICTIONARY_URL));
    });
});
