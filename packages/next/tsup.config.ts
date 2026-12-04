import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/preview.tsx', 'src/edit.tsx'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  external: [
    '@mojimoto/client',
    '@mojimoto/react',
    '@mojimoto/react/edit',
    'next',
    'next/headers',
    'next/navigation',
    'react',
    'react/jsx-runtime',
  ],
  esbuildOptions(options) {
    options.jsx = 'automatic';
  },
});
