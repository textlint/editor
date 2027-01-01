import * as assert from "assert";
import * as path from "path";
import { compileWorker, lint } from "./helpers/worker";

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
