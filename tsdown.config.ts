import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  target: 'es2020',
  // Avoid repeated TDZ checks on module-level state in the tokenizer's hot loop.
  outputOptions: { topLevelVar: true },
  sourcemap: true,
  fixedExtension: false,
  clean: false,
  dts: false,
  format: {
    esm: { dts: true },
    cjs: {},
    iife: {
      platform: 'browser',
      globalName: 'Html5parser',
      minify: true,
      outputOptions: { entryFileNames: '[name].umd.js' },
    },
  },
});
