import { build } from 'esbuild';
const shim = { name: 'shim', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: new URL('./three-shim.js', import.meta.url).pathname })); } };
await build({ entryPoints: [new URL('./entry.js', import.meta.url).pathname], bundle: true, minify: true, format: 'iife', globalName: 'T2', target: 'es2019', legalComments: 'eof', outfile: new URL('../../three-loader.js', import.meta.url).pathname, plugins: [shim],
  // three.js の MIT の表示（前のファイルの末尾にあった物と同じ。先頭は var T2= のままにする＝bench/human-running.test.cjs）
  footer: { js: '/*! three.js r160 | Copyright 2010-2023 Three.js Authors | SPDX-License-Identifier: MIT */' }, nodePaths: ['node_modules'] });
