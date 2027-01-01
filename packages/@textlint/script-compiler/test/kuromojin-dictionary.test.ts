import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as vm from "vm";
import webpack from "webpack";
import { createWebpackConfig } from "../src/compiler";

const KUROMOJI_DICTIONARY_URL = "https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict";
const WORKER_URL = "https://example.com/assets/textlint-worker.js";

const metadata = { name: "test", namespace: "test", homepage: "https://example.com", version: "0.0.0", config: {} };

/** Bundle a module that exports `tokenize` of kuromojin */
const bundle = async (kuromojinName: string) => {
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "script-compiler-"));
    try {
        const inputFilePath = path.join(dir, "input.js");
        const outputDir = path.join(dir, "dist");
        const modulePath = JSON.stringify(require.resolve(kuromojinName));
        await fs.promises.writeFile(inputFilePath, `self.tokenize = require(${modulePath}).tokenize;`);
        const config = createWebpackConfig({
            inputFilePath,
            outputDir,
            mode: "development",
            metadata
        });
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
    const location = { href: WORKER_URL, toString: () => WORKER_URL };
    self.location = location;
    const fetch = async (url: string) => {
        urls.push(url);
        return { ok: false, status: 404, statusText: "Not Found" };
    };
    vm.runInNewContext(code, { self, fetch, location, importScripts() {}, URL, ...globals });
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

    it("outputs the dictionary next to the worker with kuromojin >= 3.1.0", async () => {
        const { code, files } = await bundle("kuromojin");
        const dictionaries = files.filter((file) => file !== "textlint-worker.js");
        assert.strictEqual(dictionaries.length, 1);
        assert.match(dictionaries[0], /^kuromojin\.\w+\.dict$/);
        assert.deepStrictEqual(await getFetchedUrls(code), [`https://example.com/assets/${dictionaries[0]}`]);
    });
    it("prefers globalThis.kuromojin.dicPath to the output dictionary with kuromojin >= 3.1.0", async () => {
        const { code } = await bundle("kuromojin");
        const dicPath = "https://example.com/global.dict";
        assert.deepStrictEqual(await getFetchedUrls(code, { kuromojin: { dicPath } }), [dicPath]);
    });
    it("loads the dictionary from KUROMOJIN_DIC_PATH at compile time, and outputs only the worker", async () => {
        const dicPath = "https://example.com/option.dict";
        process.env.KUROMOJIN_DIC_PATH = dicPath;
        const { code, files } = await bundle("kuromojin");
        assert.deepStrictEqual(await getFetchedUrls(code), [dicPath]);
        assert.deepStrictEqual(files, ["textlint-worker.js"]);
    });
    it("loads the dictionary of kuromoji.js from the CDN with kuromojin 3.0.x", async () => {
        const { code, files } = await bundle("kuromojin-3.0");
        assert.ok(code.includes(KUROMOJI_DICTIONARY_URL));
        assert.deepStrictEqual(files, ["textlint-worker.js"]);
    });
    it("loads the dictionary from KUROMOJIN_DIC_PATH at compile time with kuromojin 3.0.x", async () => {
        const dicPath = "https://example.com/dict";
        process.env.KUROMOJIN_DIC_PATH = dicPath;
        const { code } = await bundle("kuromojin-3.0");
        assert.ok(code.includes(dicPath));
        assert.ok(!code.includes(KUROMOJI_DICTIONARY_URL));
    });
});
