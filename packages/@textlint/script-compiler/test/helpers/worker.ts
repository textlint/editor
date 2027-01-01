import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as vm from "vm";
import { compile } from "../../src/compiler";

const metadata = { name: "test", namespace: "test", homepage: "https://example.com", version: "0.0.0" };

export const compileWorker = async (cwd: string) => {
    const outputDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "script-compiler-"));
    try {
        await compile({ cwd, compileTarget: "webworker", outputDir, mode: "development", metadata });
        return await fs.promises.readFile(path.join(outputDir, "textlint-worker.js"), "utf-8");
    } finally {
        await fs.promises.rm(outputDir, { recursive: true, force: true });
    }
};

/** Start the worker. `send` returns the responses that the worker sends until the command finishes */
export const startWorker = (code: string) => {
    let responses: any[] = [];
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
    return {
        async send(command: {}): Promise<any[]> {
            responses = [];
            await onMessage({ data: command });
            return responses;
        }
    };
};

/** Start the worker, send `merge-config` for each of `rulesList`, and return the messages of the lint result */
export const lint = async (code: string, text: string, rulesList: {}[] = []): Promise<string[]> => {
    const worker = startWorker(code);
    for (const rules of rulesList) {
        await worker.send({ command: "merge-config", textlintrc: { rules } });
    }
    const [response] = await worker.send({ command: "lint", id: "1", text, ext: ".md" });
    if (response.command !== "lint:result") {
        throw response.error.cause ?? response.error;
    }
    return Array.from(response.result.messages, (message: any) => message.message);
};
