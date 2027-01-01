# @textlint/script-compiler

Compile textlint, your `.textlintrc`, and its rules into a Web Worker script.
The script lints a text in a browser without a server.

## Install

Install with [npm](https://www.npmjs.com/):

    npm install --save-dev @textlint/script-compiler

Install the rules of your `.textlintrc` too.

## Usage

Run the command in the directory that has `.textlintrc` and `package.json`.

    npx textlint-script-compiler --output-dir ./dist

It outputs these files. Publish them in the same directory.

- `textlint-worker.js`: the Web Worker script
- `kuromojin.<hash>.dict`: only when a rule uses kuromojin. See [Dictionary of kuromojin](#dictionary-of-kuromojin)

Then, lint a text with the worker.

```js
const worker = new Worker("./textlint-worker.js");
worker.addEventListener("message", (event) => {
    const data = event.data;
    if (data.command === "init") {
        // The worker is ready
        worker.postMessage({
            command: "lint",
            id: crypto.randomUUID(),
            text: "お刺身が食べれない",
            ext: ".md"
        });
    } else if (data.command === "lint:result") {
        console.log(data.result.messages);
    } else if (data.command === "error") {
        console.error(data.error);
    }
});
```

### Options

| Option | Description |
| --- | --- |
| `--output-dir` | Output directory (required) |
| `--textlintrc` | Path to the config file. Default: `.textlintrc.{json,yaml,js}` |
| `--cwd` | Current working directory |
| `--mode` | `production` (default) or `development` |

The worker has metadata: `name`, `namespace`, `homepage`, and `version`.
The compiler reads it from `package.json`. If a field is missing there, set it with these options.

| Option | Field of `package.json` |
| --- | --- |
| `--metadataName` | `name` |
| `--metadataNamespace` | `homepage` |
| `--metadataHomepage` | `homepage` |
| `--metadataVersion` | `version` |

### Dictionary of kuromojin

Rules that use [kuromojin](https://github.com/textlint/kuromojin), such as many rules for Japanese, need its dictionary.
By default, the dictionary is output into `--output-dir` as `kuromojin.<hash>.dict`. Publish it in the same directory as `textlint-worker.js`.

To load the dictionary from a URL such as a CDN instead, set `KUROMOJIN_DIC_PATH` when you compile. The dictionary file is not output.

    KUROMOJIN_DIC_PATH="https://cdn.jsdelivr.net/npm/kuromojin@<version>/dict/kuromojin.dict" textlint-script-compiler --output-dir ./dist

kuromojin 3.1.0 or later is required.

## Worker API

Send a command with `worker.postMessage(command)`, and receive a response with the `message` event.
The types are exported as `TextlintWorkerCommand` and `TextlintWorkerCommandResponse`.

| Command | Response | Description |
| --- | --- | --- |
| (none) | [`init`](#init) | The worker is ready |
| [`lint`](#lint) | `lint:result` or [`error`](#error) | Lint a text |
| [`fix`](#fix) | `fix:result` or [`error`](#error) | Fix a text |
| [`merge-config`](#merge-config) | (none) | Change the options of the rules |

`lint` and `fix` need `id`, which is a unique string that you choose. A response has the `id` of its command, so you can find the command that it answers.

### `init`

The worker sends it once, when it is ready. `metadata` has `name`, `namespace`, `homepage`, `version`, and `config` (your `.textlintrc`).

```js
{ command: "init", metadata }
```

### `lint`

```js
worker.postMessage({
    command: "lint",
    id: "1",
    text: "お刺身が食べれない",
    // File extension that selects the parser: ".md" or ".txt". A plugin can add others
    ext: ".md",
    // Optional: run only this rule
    ruleId: "no-dropping-the-ra"
});
```

The response has a [TextlintResult](https://github.com/textlint/textlint/blob/master/packages/%40textlint/types/src/Message/TextlintResult.ts).

```js
{ command: "lint:result", id: "1", result: { filePath, messages } }
```

`messages[].fix` is the automatic fix. `messages[].suggestions` are alternatives that a user selects, and `fix` does not apply them.

### `fix`

It has the same properties as `lint`. The response has a `TextlintFixResult`, and `result.output` is the fixed text.

```js
{ command: "fix:result", id: "1", result: { filePath, output, messages, applyingMessages, remainingMessages } }
```

### `error`

The worker failed to run a command. `id` is missing if the error does not belong to a command.

```js
{ command: "error", id: "1", error }
```

### `merge-config`

It changes the options of the rules in the worker. The next `lint` and `fix` use them.
`textlintrc` is an object in the format of `.textlintrc`. It can not add a rule that is not in the worker.

```js
worker.postMessage({
    command: "merge-config",
    textlintrc: {
        rules: {
            "preset-ja-technical-writing": {
                "sentence-length": {
                    max: 50
                }
            }
        }
    }
});
```

A worker can not read files, so the compiler embeds the dictionary files of `textlint-rule-prh` (`rulePaths`) in the script.
`merge-config` keeps the embedded dictionary and ignores `rulePaths`.
To use another dictionary, pass the YAML text as `ruleContents`.

```js
worker.postMessage({
    command: "merge-config",
    textlintrc: {
        rules: {
            prh: {
                ruleContents: ["version: 1\nrules:\n  - expected: JavaScript\n    pattern: javascript\n"]
            }
        }
    }
});
```

## Changelog

See [Releases page](https://github.com/textlint/editor/releases).

## Running tests

Install devDependencies and Run `npm test`:

    npm test

## Contributing

Pull requests and stars are always welcome.

For bugs and feature requests, [please create an issue](https://github.com/textlint/editor/issues).

1. Fork it!
2. Create your feature branch: `git checkout -b my-new-feature`
3. Commit your changes: `git commit -am 'Add some feature'`
4. Push to the branch: `git push origin my-new-feature`
5. Submit a pull request :D

## Author

- [github/azu](https://github.com/azu)
- [twitter/azu_re](https://twitter.com/azu_re)

## License

MIT © azu
