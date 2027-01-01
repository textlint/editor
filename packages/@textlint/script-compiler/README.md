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

Rules that use [kuromojin](https://github.com/textlint/kuromojin) load a dictionary when the worker runs.
The default dictionary depends on the version of kuromojin that the rule uses.

| kuromojin | Default dictionary |
| --- | --- |
| 3.1.0 or later | `https://cdn.jsdelivr.net/npm/kuromojin@<version>/dict/kuromojin.dict` |
| 3.0.x or earlier | `https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict` |

The dictionary of kuromojin 3.1.0 is one file. It is smaller and loads faster, so update kuromojin in your lockfile if it is older.

To use another dictionary, such as a self-hosted one, set the `KUROMOJIN_DIC_PATH` environment variable when you compile the worker.

    KUROMOJIN_DIC_PATH="https://example.com/dict/kuromojin.dict" textlint-script-compiler --output-dir ./dist

kuromojin 3.0.x and earlier can not read `kuromojin.dict`.
If your rules also use these versions, set the URL of the `dict` directory of kuromoji.js, which every version can read.

Without the environment variable, kuromojin 3.1.0 or later also uses `globalThis.kuromojin.dicPath` of the worker if it is set.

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
