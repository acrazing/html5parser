import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  target: 'es2020',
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
