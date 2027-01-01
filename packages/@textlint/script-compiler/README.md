# @textlint/script-compiler

textlint compiler tool

## Install

Install with [npm](https://www.npmjs.com/):

    npm install @textlint/script-compiler

## Usage

    Usage
      $ textlint-script-compiler 
 
    Options
      --cwd                       [path:String] current working directory
      --textlintrc                [path:String] path to .textlintrc file.
                                  Default: .textlintrc.{json,yaml,js}
      --output-dir                [path:String] output file path that is written of reported result.
      --mode                      [String] build mode: "production" or "development"
      
    Metadata Options

      Metadata is inferred from package.json by default.
      If you want to set metadata by manually, please use these flags.
    
      --metadataName              [String] generated script name
      --metadataNamespace         [String] generated script namespace
      --metadataHomepage          [String] generated script homepage url
      --metadataVersion           [String] generated script version
 
    Examples
      $ textlint-script-compiler --output-dir ./dist --metadataName "test" --metadataNamespace "https://example.com"

### Dictionary of kuromojin

Rules that use [kuromojin](https://github.com/textlint/kuromojin), such as many rules for Japanese, need its dictionary.
By default, the dictionary is output into `--output-dir` as `kuromojin.<hash>.dict`. Publish it in the same directory as `textlint-worker.js`.

To load the dictionary from a URL such as a CDN instead, set `KUROMOJIN_DIC_PATH` when you compile. The dictionary file is not output.

    KUROMOJIN_DIC_PATH="https://cdn.jsdelivr.net/npm/kuromojin@<version>/dict/kuromojin.dict" textlint-script-compiler --output-dir ./dist

kuromojin 3.1.0 or later is required.

## Demo

    yarn run compile:textlint
    yarn dev

## Command

```js
const worker = new Worker('textlint.js');
worker.addEventListener('message', function (event) {
    if (event.data.command === "init") {
        // override user config
        worker.postMessage({
            command: "merge-config",
            textlintrc: {
                "rules": {
                    "preset-ja-technical-writing": {
                        "sentence-length": {
                            "max": 5
                        }
                    }
                }
            },
        });
        const id = crypto.randomUUID();
        setTimeout(() => {
            // lint
            worker.postMessage({
                id,
                command: "lint",
                text: "お刺身が食べれない",
                ext: ".md"
            })
        })
    } else if (event.data.command === "lint:result") {
        // receive lint result
        console.log(event.data.result);
        console.timeEnd("lint")
    }
});
```

`merge-config` replaces the options of the rules in `textlintrc`.

A worker can not read files, so the compiler embeds the dictionary files of `textlint-rule-prh` (`rulePaths`) in the script.
`merge-config` keeps the embedded dictionary and ignores `rulePaths`.
To use another dictionary, pass the YAML text as `ruleContents`.

```js
worker.postMessage({
    command: "merge-config",
    textlintrc: {
        "rules": {
            "prh": {
                "ruleContents": ["version: 1\nrules:\n  - expected: JavaScript\n    pattern: javascript\n"]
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
