import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: true,
    // So categories don't reference old content addressible main file
    // version
    chunkImportMap: true,
    rolldownOptions: {
      output: {
        // Keep image filenames stable. Guidebooks reference images by their
        // versioned names, so hashing every image would invalidate the whole
        // cache whenever any image or the app changed.
        assetFileNames: (assetInfo) => {
          const name = assetInfo.names[0] ?? '';
          if (/\.(?:avif|gif|jpe?g|png|svg|webp|svg)$/i.test(name)) {
            return 'assets/[name][extname]';
          }
          return 'assets/[name]-[hash][extname]';
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    restoreMocks: true,
  },
});
