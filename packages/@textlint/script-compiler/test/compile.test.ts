import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { compile } from "../src/compiler";

const metadata = { name: "test", namespace: "test", homepage: "https://example.com", version: "0.0.0" };

describe("compile", function () {
    this.timeout(60 * 1000);
    let cwd: string;
    beforeEach(async () => {
        cwd = await fs.promises.mkdtemp(path.join(os.tmpdir(), "script-compiler-"));
    });
    afterEach(async () => {
        await fs.promises.rm(cwd, { recursive: true, force: true });
    });
    it("compiles in a directory that can not find the dependencies of script-compiler", async () => {
        await fs.promises.writeFile(path.join(cwd, ".textlintrc.json"), JSON.stringify({ rules: {} }));
        const outputDir = path.join(cwd, "dist");
        await compile({ cwd, compileTarget: "webworker", outputDir, mode: "development", metadata });
        assert.deepStrictEqual(await fs.promises.readdir(outputDir), ["textlint-worker.js"]);
    });
});
