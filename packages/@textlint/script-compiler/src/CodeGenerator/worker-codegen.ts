import type {
    TextlintConfigDescriptor,
    TextlintConfigFilterRule,
    TextlintConfigPlugin,
    TextlintConfigRule
} from "@textlint/config-loader";
import type { TextlintFixResult, TextlintResult } from "@textlint/types";
import type { TextlintRcConfig, TextlintScriptMetadata } from "@textlint/script-parser";

export type MessageId = string;
export type TextlintWorkerCommandLint = {
    id: MessageId;
    command: "lint";
    text: string;
    ext: string;
    ruleId?: string;
};
export type TextlintWorkerCommandFix = {
    id: MessageId;
    command: "fix";
    text: string;
    ext: string;
    ruleId?: string;
};
export type TextlintWorkerCommandMergeConfig = {
    command: "merge-config";
    textlintrc: TextlintRcConfig;
};
export type TextlintWorkerCommand =
    | TextlintWorkerCommandLint
    | TextlintWorkerCommandFix
    | TextlintWorkerCommandMergeConfig;

export type TextlintWorkerCommandResponseInit = {
    command: "init";
    metadata: TextlintScriptMetadata;
};
export type TextlintWorkerCommandResponseLint = {
    id: MessageId;
    command: "lint:result";
    result: TextlintResult;
};
export type TextlintWorkerCommandResponseFix = {
    id: MessageId;
    command: "fix:result";
    result: TextlintFixResult;
};
export type TextlintWorkerCommandResponseError = {
    id?: MessageId;
    command: "error";
    error: Error;
};
export type TextlintWorkerCommandResponse =
    | TextlintWorkerCommandResponseInit
    | TextlintWorkerCommandResponseLint
    | TextlintWorkerCommandResponseFix
    | TextlintWorkerCommandResponseError;

export const generateCode = async (config: TextlintConfigDescriptor) => {
    // macro replacement
    // !__moduleInterop(require('${rule.moduleName}').rules['${ruleName}'])__! -> moduleInterop(require('${rule.moduleName}').rules['${ruleName}'])
    const stringify = (item: any[]): string => {
        // unwrap code
        return JSON.stringify(item, null, 4).replace(/"!__(.*)__!"/g, "$1");
    };

    /*
      import __rule1 from "rule1"
      const rules = [
        {
          ruleId: "rule1",
          rule: moduleInterop(__rule1),
          options: {}
        }
      ];
     */
    const normalizeModuleName = (moduleName: string) => {
        // window path -> posix path
        return moduleName.replace(/\\/g, "/");
    };
    // A file path can have characters that need an escape in a string literal
    const toImportPath = (filePath: string) => JSON.stringify(normalizeModuleName(filePath));
    // The generated code is in the directory of the user, where the dependencies of this package may not be found.
    // pnpm, for example, does not put them in the `node_modules` of the user.
    const resolveRuntimeModule = (moduleName: string) => toImportPath(require.resolve(moduleName));
    const createImportCode = (a: TextlintConfigRule, index: number) => {
        if (a.type === "Rule") {
            return `import __rule${index} from "${normalizeModuleName(a.moduleName)}";`;
        } else if (a.type === "RuleInPreset") {
            return `import __rulePreset${index} from "${normalizeModuleName(a.moduleName)}";
const __rule${index} = moduleInterop(__rulePreset${index}).rules["${a.ruleKey}"];`;
        } else {
            throw new Error("Unknown type");
        }
    };
    const createFilterRuleImportCode = (a: TextlintConfigFilterRule, index: number) => {
        return `import __filterRule${index} from "${normalizeModuleName(a.moduleName)}";`;
    };
    const createPluginImportCode = (a: TextlintConfigPlugin, index: number) => {
        // The default plugins are dependencies of this package. See `resolveRuntimeModule`
        const isDefaultPlugin = /^@textlint\/textlint-plugin-(text|markdown)$/.test(a.moduleName);
        return `import __plugin${index} from ${toImportPath(isDefaultPlugin ? a.filePath : a.moduleName)};`;
    };
    return `// Generated webworker code by textlint-script-compiler
import { TextlintKernel } from ${resolveRuntimeModule("@textlint/kernel")};
import { moduleInterop } from ${resolveRuntimeModule("@textlint/module-interop")};
import { parseOptionsFromConfig } from ${resolveRuntimeModule("@textlint/config-partial-parser")};
// import rules
${config.rules.map(createImportCode).join("\n")}
// import filterRules
${config.filterRules.map(createFilterRuleImportCode).join("\n")}
// import plugins
${config.plugins.map(createPluginImportCode).join("\n")}
// ====
const kernel = new TextlintKernel();
const rules = ${stringify(
        config.rules.map((rule, index) => {
            return {
                ruleId: rule.ruleId,
                rule: `!__moduleInterop(__rule${index})__!`,
                options: rule.options
            };
        })
    )};
const filterRules = ${stringify(
        config.filterRules.map((rule, index) => {
            return {
                ruleId: rule.ruleId,
                rule: `!__moduleInterop(__filterRule${index})__!`,
                options: rule.options
            };
        })
    )};
    
const plugins = ${stringify(
        config.plugins.map((plugin, index) => {
            return {
                pluginId: plugin.pluginId,
                plugin: `!__moduleInterop(__plugin${index})__!`,
                options: plugin.options
            };
        })
    )};
const config = {
    rules: rules,
    filterRules: filterRules,
    plugins: plugins
};
// The compiler embeds the files of "rulePaths" as "ruleContents", because a worker can not read files.
// Keep the embedded contents unless the user passes other "ruleContents"
const mergeRule = (rule, override) => {
    const compiledOptions = rules.find(r => r.ruleId === rule.ruleId).options;
    if (!override || !override.options || !compiledOptions || !compiledOptions.ruleContents) {
        return { ...rule, ...override };
    }
    return {
        ...rule,
        options: {
            // "true" has no properties to spread, so the other options get the default values
            ...override.options,
            rulePaths: [],
            ruleContents: override.options.ruleContents || compiledOptions.ruleContents
        }
    };
};
// merge config
const assignConfig = (textlintrc) => {
    const userDefinedConfig = parseOptionsFromConfig(textlintrc);
    if (userDefinedConfig.rules) {
        config.rules = config.rules.map(rule => {
            const override = userDefinedConfig.rules.find(o => o.ruleId === rule.ruleId);
            return mergeRule(rule, override);
        });
    }
    if (userDefinedConfig.filterRules) {
        config.filterRules = config.filterRules.map(rule => {
            const override = userDefinedConfig.filterRules.find(o => o.ruleId === rule.ruleId);
            return { ...rule, ...override };
        });
    }
    if (userDefinedConfig.plugins) {
        config.plugins = config.plugins.map(rule => {
            const override = userDefinedConfig.plugins.find(o => o.pluginId === rule.pluginId);
            return { ...rule, ...override };
        });
    }
};
self.addEventListener('error', (event) => {
    self.postMessage({
        command: "error",
        // wrapping any type error with Error
        error: new Error("unexpected error", {
            cause: event.error
        })
    })
});
self.addEventListener('unhandledrejection', (event) => {
    self.postMessage({
        command: "error",
        // wrapping any type error with Error
        error: new Error("unexpected unhandled promise rejection", {
            cause: event.reason
        })
    })
});
self.addEventListener('message', (event) => {
    const data = event.data;
    const rules = data.ruleId === undefined
        ? config.rules
        : config.rules.filter(rule => rule.ruleId === data.ruleId);
    switch (data.command) {
        case "merge-config":
            return assignConfig(data.textlintrc);
        case "lint":
            if (data.id === undefined) {
                return self.postMessage({
                    command: "error",
                    error: new TypeError("Property 'id' is missing but required for lint command message")
                });
            }
            return kernel.lintText(data.text, {
                rules: rules,
                filterRules: config.filterRules,
                plugins: config.plugins,
                filePath: "/path/to/README" + data.ext,
                ext: data.ext,
            }).then(result => {
                return self.postMessage({
                    id: data.id,
                    command: "lint:result",
                    result
                });
            }).catch(error => {
                return self.postMessage({
                    id: data.id,
                    command: "error",
                    // wrapping any type error with Error
                    error: new Error("failed to lint text", {
                        cause: error
                    })
                })
            });
        case "fix":
            if (data.id === undefined) {
                return self.postMessage({
                    command: "error",
                    error: new TypeError("Property 'id' is missing but required for fix command message")
                });
            }
            return kernel.fixText(data.text, {
                rules: rules,
                filterRules: config.filterRules,
                plugins: config.plugins,
                filePath: "/path/to/README" + data.ext,
                ext: data.ext,
            }).then(result => {
                return self.postMessage({
                    id: data.id,
                    command: "fix:result",
                    result
                });
            }).catch(error => {
                return self.postMessage({
                    id: data.id,
                    command: "error",
                    error
                })
            });
        default:
            console.log("Unknown command: " + data.command);
    }
});
// ====
self.postMessage({
    command: "init",
    metadata: process.env.TEXTLINT_SCRIPT_METADATA
});
`;
};
