import * as assert from "assert";
import * as path from "path";
import { compileWorker, lint } from "./helpers/worker";

describe("lint", function () {
    this.timeout(60 * 1000);
    // https://github.com/textlint/editor/pull/115
    it("lints Markdown with character references in a worker, which has no `document`", async () => {
        const code = await compileWorker(path.join(__dirname, "fixtures/prh"));
        assert.deepStrictEqual(await lint(code, "&gt; javascript &copy;"), ["javascript => JavaScript"]);
    });
});
