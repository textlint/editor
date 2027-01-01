import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as vm from "vm";
import { compile } from "../src/compiler";

const metadata = { name: "test", namespace: "test", homepage: "https://example.com", version: "0.0.0" };

const compileWorker = async (cwd: string) => {
    const outputDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "script-compiler-"));
    try {
        await compile({ cwd, compileTarget: "webworker", outputDir, mode: "development", metadata });
        return await fs.promises.readFile(path.join(outputDir, "textlint-worker.js"), "utf-8");
    } finally {
        await fs.promises.rm(outputDir, { recursive: true, force: true });
    }
};

/** Start the worker, send `merge-config` for each of `rulesList`, and return the messages of the lint result */
const lint = async (code: string, text: string, rulesList: {}[]): Promise<string[]> => {
    const responses: any[] = [];
    let onMessage: (event: { data: {} }) => Promise<void> | void = () => {
        throw new Error("The worker does not listen to messages");
    };
    const location = { href: "https://example.com/textlint-worker.js", toString: () => location.href };
    const self = {
        location,
        addEventListener(type: string, listener: typeof onMessage) {
            if (type === "message") {
                onMessage = listener;
            }
        },
        postMessage(response: {}) {
            responses.push(response);
        }
    };
    vm.runInNewContext(code, { self, location, importScripts() {}, console });
    for (const rules of rulesList) {
        onMessage({ data: { command: "merge-config", textlintrc: { rules } } });
    }
    await onMessage({ data: { command: "lint", text, ext: ".md" } });
    const response = responses[responses.length - 1];
    if (response.command !== "lint:result") {
        throw response.error.cause ?? response.error;
    }
    return Array.from(response.result.messages, (message: any) => message.message);
};

describe("merge-config", function () {
    this.timeout(60 * 1000);
    const text = "javascript and typescript";
    const embedded = ["javascript => JavaScript"];
    const ruleContents = ["version: 1\nrules:\n  - expected: TypeScript\n    pattern: typescript\n"];
    let code: string;
    before(async () => {
        code = await compileWorker(path.join(__dirname, "fixtures/prh"));
    });
    it("uses the embedded dictionary of prh without merge-config", async () => {
        assert.deepStrictEqual(await lint(code, text, []), embedded);
    });
    it("keeps the embedded dictionary when prh is true", async () => {
        assert.deepStrictEqual(await lint(code, text, [{ prh: true }]), embedded);
    });
    it("resets the other options of the build when prh is true", async () => {
        // The fixture has `checkHeader: false`
        assert.deepStrictEqual(await lint(code, "# javascript", []), []);
        assert.deepStrictEqual(await lint(code, "# javascript", [{ prh: true }]), embedded);
    });
    it("keeps the embedded dictionary when the options have no dictionary", async () => {
        assert.deepStrictEqual(await lint(code, text, [{ prh: { severity: "warning" } }]), embedded);
    });
    it("keeps the embedded dictionary when the options have rulePaths", async () => {
        assert.deepStrictEqual(await lint(code, text, [{ prh: { rulePaths: ["./prh.yml"] } }]), embedded);
    });
    it("replaces the embedded dictionary with ruleContents", async () => {
        const expected = ["typescript => TypeScript"];
        assert.deepStrictEqual(await lint(code, text, [{ prh: { ruleContents } }]), expected);
        assert.deepStrictEqual(await lint(code, text, [{ prh: { rulePaths: ["./prh.yml"], ruleContents } }]), expected);
    });
    it("disables prh, and enables it again with the embedded dictionary", async () => {
        assert.deepStrictEqual(await lint(code, text, [{ prh: false }]), []);
        assert.deepStrictEqual(await lint(code, text, [{ prh: false }, { prh: true }]), embedded);
    });
});
