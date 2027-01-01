# patch file

## kuromoji.js

- Add Cache
- Fix url loading bug

## kuromojin-default-dictionary-loader.js

- Load the default dictionary of kuromojin >= 3.1.0 from jsDelivr
- A worker has to be a single file, so the dictionary in the package can not be emitted next to it
