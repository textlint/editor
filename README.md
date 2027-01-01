# @textlint/editor

Tools to run [textlint](https://github.com/textlint/textlint) in a browser with your own rules.

- Privacy first: the text is linted in the browser. It is not sent to a server.
- Your own rules: the output is generated from your `.textlintrc`.

## Usage

### Use textlint in your web page or application

[@textlint/script-compiler](packages/@textlint/script-compiler) compiles textlint, your `.textlintrc`, and its rules into a Web Worker script.

    npm install --save-dev @textlint/script-compiler
    npx textlint-script-compiler --output-dir ./dist

Your code sends a text to the worker, and receives the lint result.
See [the README of @textlint/script-compiler](packages/@textlint/script-compiler#worker-api) for the messages.

### Create a website to try your rules

[@textlint/website-generator](packages/@textlint/website-generator) generates a website with the worker and a text editor.

    npm install --save-dev @textlint/website-generator
    npx textlint-website-generator --output-dir ./dist

Examples:

- <https://azu.github.io/textlintrc/>
- <https://textlint-ja.github.io/textlint-rule-preset-japanese/>
- <https://textlint-ja.github.io/textlint-rule-preset-ja-technical-writing/>

[textlint/editor-script-template](https://github.com/textlint/editor-script-template) is a template repository.

## Packages

| Package | Description |
| --- | --- |
| [@textlint/script-compiler](packages/@textlint/script-compiler) | Compiles `.textlintrc` and the rules into a Web Worker script |
| [@textlint/website-generator](packages/@textlint/website-generator) | Generates a website with the worker and a text editor |
| [textchecker-element](packages/textchecker-element) | Shows lint errors on a `<textarea>` |
| [@textlint/script-parser](packages/@textlint/script-parser) | Reads the metadata of a generated worker script |
| [@textlint/config-inliner](packages/@textlint/config-inliner) | Embeds the files that `.textlintrc` refers to. Used by script-compiler |
| [@textlint/config-partial-parser](packages/@textlint/config-partial-parser) | Parses `.textlintrc` without loading the rules. Used by script-compiler |

## Development

This repository uses [pnpm](https://pnpm.io/).

    pnpm install
    pnpm run build

To start the development server of the text editor:

    cd packages/textchecker-element
    pnpm run dev

## Changelog

See [Releases page](https://github.com/textlint/editor/releases).

## Running tests

    pnpm install
    pnpm test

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
