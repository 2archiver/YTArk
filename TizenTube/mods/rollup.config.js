import { string } from 'rollup-plugin-string';
import terser from '@rollup/plugin-terser';
import getBabelOutputPlugin from '@rollup/plugin-babel';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import replace from '@rollup/plugin-replace';
import json from '@rollup/plugin-json';

/**
 * Every language travels with the script, and a TV needs one or two of them.
 * As JavaScript objects all of them were built at every launch; as text a
 * language costs nothing until translations/index.js reads it.
 */
const translationsAsText = {
    name: 'translations-as-text',
    transform(code, id) {
        if (!/[\\/]translations[\\/]resources[\\/][^\\/]+\.json$/.test(id)) return null;
        return { code: `export default ${JSON.stringify(JSON.stringify(JSON.parse(code)))};`, map: { mappings: '' } };
    },
};

/**
 * The one engine this script runs on: TizenTubeCobalt v2.0.3 (release/version.properties)
 * is Chromium 138. Up to 5.1 it was translated for Chrome 47, which made it larger and
 * slower for no TV at all. Every APK loads its own script tag, so older installs keep theirs.
 */
const ENGINE = 'Chrome 130';

export default {
    input: "userScript.js",
    output: { file: "../dist/userScript.js", format: "iife" },
    plugins: [
        translationsAsText,
        json({ exclude: '**/translations/resources/*.json' }),
        string({
            include: "**/*.css",
        }),
        nodeResolve({
            browser: true,
            preferBuiltins: false,
        }),
        commonjs({
            include: [/node_modules/, /mods/],
            transformMixedEsModules: true,
        }),
        getBabelOutputPlugin({
            babelHelpers: 'bundled',
            presets: [
                ['@babel/preset-env', {
                    targets: ENGINE,
                }],
            ],
        }),
        terser({
            ecma: 2020,
            compress: { passes: 2 },
            mangle: true,
        }),
        replace({
            preventAssignment: false,
            '\uFFFF': '\u0000',
        })
    ]
};