import * as assert from "assert";
import * as path from "path";
import { compileWorker, lint, startWorker } from "./helpers/worker";

describe("lint", function () {
    this.timeout(60 * 1000);
    let code: string;
    before(async () => {
        code = await compileWorker(path.join(__dirname, "fixtures/prh"));
    });
    // https://github.com/textlint/editor/pull/115
    it("lints Markdown with character references in a worker, which has no `document`", async () => {
        assert.deepStrictEqual(await lint(code, "&gt; javascript &copy;"), ["javascript => JavaScript"]);
    });
    for (const command of ["lint", "fix"]) {
        it(`returns a response with the id of the ${command} command`, async () => {
            const responses = await startWorker(code).send({ command, id: "a", text: "javascript", ext: ".md" });
            assert.strictEqual(responses.length, 1);
            assert.strictEqual(responses[0].command, `${command}:result`);
            assert.strictEqual(responses[0].id, "a");
        });
        it(`returns only an error for the ${command} command without id`, async () => {
            const responses = await startWorker(code).send({ command, text: "javascript", ext: ".md" });
            assert.strictEqual(responses.length, 1);
            assert.strictEqual(responses[0].command, "error");
            assert.match(responses[0].error.message, /'id' is missing/);
        });
    }
});
