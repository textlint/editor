import * as fs from "fs";
import path from "path";
import webpack, { Stats } from "webpack";
import type { TextlintScriptMetadata } from "@textlint/script-parser";
// @ts-ignore
import rimraf from "rimraf";
import NodePolyfillPlugin from "node-polyfill-webpack-plugin";
// @ts-ignore
import TerserPlugin from "terser-webpack-plugin";
import { generateCode } from "./CodeGenerator/worker-codegen";
import { CodeGeneraterOptions } from "./CodeGenerator/CodeGeneraterOptions";
import { loadConfig } from "@textlint/config-loader";
import { inlineConfig } from "@textlint/config-inliner";

export function validateTextlintScriptMetadata(metadata: {}): asserts metadata is Omit<
    TextlintScriptMetadata,
    "config"
> {
    Object.entries(metadata).forEach(([key, value]) => {
        if (value === undefined) {
            throw new Error(
                `metadata.${key} is undefined. please set ${key} metadata in package.json or --metadata${
                    key[0].toUpperCase() + key.slice(1)
                } CLI flag`
            );
        }
    });
}

// The dictionary of kuromoji.js. Every version of kuromojin can read it.
const KUROMOJI_DICTIONARY_URL = "https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict";

/**
 * kuromojin 3.1.0 and later have a default dictionary in the package.
 * webpack emits it next to the worker, because kuromojin refers to it with `new URL(path, import.meta.url)`.
 */
const hasDefaultDictionary = (module: webpack.NormalModule): boolean => {
    const packageJson: any = module.resourceResolveData?.descriptionFileData;
    return packageJson?.name === "kuromojin" && Boolean(packageJson.browser?.["./lib/defaultDictionaryPath.js"]);
};

/**
 * The code that replaces `process.env.KUROMOJIN_DIC_PATH` in a module of the worker.
 * A worker can have two or more versions of kuromojin, so the code is decided for each module.
 */
const createDictionaryPathCode = (module: webpack.NormalModule, kuromojinDictionaryUrl?: string): string => {
    if (kuromojinDictionaryUrl) {
        return JSON.stringify(kuromojinDictionaryUrl);
    }
    // `undefined` lets kuromojin look at `globalThis.kuromojin.dicPath`, and then at its default dictionary
    return hasDefaultDictionary(module) ? "undefined" : JSON.stringify(KUROMOJI_DICTIONARY_URL);
};

interface WebpackConfig {
    inputFilePath: string;
    outputDir: string;
    mode: "production" | "development";
    metadata: TextlintScriptMetadata;
    /**
     * URL of the dictionary of kuromojin. A relative URL is resolved from the URL of the worker.
     * Default: the dictionary of kuromojin >= 3.1.0 is emitted into `outputDir`.
     */
    kuromojinDictionaryUrl?: string;
}

export const createWebpackConfig = ({
    inputFilePath,
    outputDir,
    mode,
    metadata,
    kuromojinDictionaryUrl
}: WebpackConfig): webpack.Configuration => {
    const experimentalInlining = Boolean(process.env.TEXLINT_COMPILER_INLINING);
    // inline fs.readFile
    // babel-scripts did it
    const fsInliningRule = {
        test: /\.m?js$/,
        include: /textlint-rule-/,
        use: {
            loader: "babel-loader",
            options: {
                plugins: [
                    [
                        "babel-plugin-static-fs",
                        {
                            target: "browser",
                            dynamic: true,
                            onFile: function onFile(file: string) {
                                console.log("[@textlint/script-compiler] Discovered new fs.read:", file);
                            }
                        }
                    ]
                ]
            }
        }
    };
    const kuromojinDictionaryRule = {
        test: /[\\/]kuromojin\.dict$/,
        type: "asset/resource",
        generator: {
            filename: "kuromojin.[contenthash:8].dict",
            // The worker loads the dictionary from the URL, so the file is not necessary
            emit: !kuromojinDictionaryUrl
        }
    };
    return {
        mode: mode,
        devtool: false,
        entry: {
            "textlint-worker": inputFilePath
        },
        output: {
            library: "textlint",
            libraryTarget: "self",
            path: outputDir,
            hashFunction: "xxhash64"
        },
        plugins: [
            // https://github.com/textlint/kuromojin injection
            new webpack.DefinePlugin({
                "process.env.KUROMOJIN_DIC_PATH": webpack.DefinePlugin.runtimeValue(({ module }) =>
                    createDictionaryPathCode(module, kuromojinDictionaryUrl)
                ),
                "process.env.TEXTLINT_SCRIPT_METADATA": JSON.stringify(metadata)
            }),
            // kuromoji patch
            new webpack.NormalModuleReplacementPlugin(
                /kuromoji\/src\/loader\/BrowserDictionaryLoader\.js/,
                path.join(__dirname, "../patch/kuromoji.js")
            ),
            new webpack.BannerPlugin({
                banner: `textlinteditor:@@@ ${JSON.stringify(metadata)} @@@`
            }),
            // Remove the `node:` prefix
            // see: https://github.com/webpack/webpack/issues/14166
            // see: https://github.com/web-infra-dev/rsbuild/pull/1402
            new webpack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
                resource.request = resource.request.replace(/^node:/, "");
            }),
            // Node.js polyfill
            new NodePolyfillPlugin({})
        ],
        module: {
            rules: [kuromojinDictionaryRule, ...(experimentalInlining ? [fsInliningRule] : [])]
        },
        optimization: {
            minimize: true,
            minimizer: [
                // Preserve licence and banner comment
                new TerserPlugin({
                    terserOptions: {
                        format: {
                            comments: /^\**!|@preserve|@license|@cc_on/i
                        }
                    },
                    extractComments: false
                })
            ]
        },
        resolve: {
            fallback: {
                fs: false
            },
            // "module" field should be ignored
            // type=commonjs and "module" field is not compatible
            mainFields: ["browser", "main"]
        },
        performance: {
            hints: false
        }
    };
};
export type compileOptions = {
    // compiler
    compileTarget: "webworker";
    outputDir: string;
    mode: "production" | "development";
    metadata: Omit<TextlintScriptMetadata, "config">;
    /**
     * URL of the dictionary of kuromojin. A relative URL is resolved from the URL of the worker.
     * Default: the dictionary of kuromojin >= 3.1.0 is emitted into `outputDir`.
     */
    kuromojinDictionaryUrl?: string;
} & CodeGeneraterOptions;

export const loadTextlintrc = async (options: CodeGeneraterOptions) => {
    const configResult = await loadConfig({
        cwd: options.cwd,
        configFilePath: options.configFilePath,
        preLoadingPackage: (packageOptions) => {
            // TODO: default plugin handling?
            packageOptions.rawConfig.plugins = Array.isArray(packageOptions.rawConfig?.plugins)
                ? ["@textlint/text", "@textlint/markdown"].concat(packageOptions.rawConfig?.plugins ?? [])
                : {
                      "@textlint/text": true,
                      "@textlint/markdown": true,
                      ...packageOptions.rawConfig?.plugins
                  };
            return packageOptions;
        }
    });
    if (!configResult.ok) {
        console.error(configResult.error.message, configResult.error.errors);
        throw new Error(configResult.error.message);
    }
    // inline some rule config - in other word patch the config
    const inlinedConfig = await inlineConfig({
        cwd: options.cwd,
        configFilePath: configResult.configFilePath,
        config: configResult.config
    });
    return {
        config: inlinedConfig,
        rawConfig: configResult.rawConfig
    };
};

export const compile = async (options: compileOptions) => {
    if (options.cwd && !path.isAbsolute(options.cwd)) {
        throw new Error("option.cwd should be absolute path");
    }
    const cwd = options.cwd || process.cwd();
    const { config, rawConfig } = await loadTextlintrc({
        cwd,
        configFilePath: options.configFilePath
    });
    const code = await (async () => {
        if (options.compileTarget === "webworker") {
            return generateCode(config);
        }
        throw new Error(`Unknown compileTarget: ${options.compileTarget}`);
    })();
    const tempDir = path.join(cwd, "__textlint_compier_temp");
    await fs.promises.mkdir(tempDir, {
        recursive: true
    });
    const inputFilePath = path.join(tempDir, "input.js");
    await fs.promises.writeFile(inputFilePath, code, "utf-8");
    const outputFilePath = options.outputDir;
    return new Promise<void>((resolve, reject) => {
        const config = createWebpackConfig({
            inputFilePath: inputFilePath,
            outputDir: outputFilePath,
            mode: options.mode,
            metadata: {
                ...options.metadata,
                config: rawConfig
            },
            kuromojinDictionaryUrl: options.kuromojinDictionaryUrl
        });
        webpack(config, (error: null | (Error & { details?: string }), stats?: Stats) => {
            if (error) {
                console.error(error.stack || error);
                if (error.details) {
                    console.error(error.details);
                }
                return reject(error);
            }

            const info = stats?.toJson();
            if (stats?.hasErrors()) {
                console.error(info?.errors);
                return reject(info?.errors);
            }
            if (stats?.hasWarnings()) {
                console.warn(info?.warnings);
            }
            resolve();
        });
    }).finally(() => {
        return rimraf.sync(tempDir);
    });
};
