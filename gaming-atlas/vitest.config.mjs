import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const srcDir = fileURLToPath(new URL('./src', import.meta.url));

// Shared by every test project: the @/ import alias, and JSX support in .js files.
// Next compiles JSX in .js files itself; Vite only does it for .jsx unless told otherwise.
const shared = {
  oxc: {
    include: /\.(js|jsx)$/,
    exclude: /node_modules/,
    lang: 'jsx',
    jsx: { runtime: 'automatic' },
  },
  resolve: { alias: { '@': srcDir } },
};

export default defineConfig({
  ...shared,
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js', 'scripts/**/*.js'],
    },
    projects: [
      {
        ...shared,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.js'],
        },
      },
      {
        ...shared,
        test: {
          name: 'components',
          environment: 'jsdom',
          include: ['tests/components/**/*.test.js'],
          setupFiles: ['tests/setup/components.js'],
        },
      },
      {
        ...shared,
        test: {
          name: 'integration',
          environment: 'node',
          include: ['tests/integration/**/*.test.js'],
          // Once per run: rebuild the test database from the migrations.
          globalSetup: ['tests/setup/integrationGlobal.js'],
          // Before each test file: point the app's database pool at the test database.
          setupFiles: ['tests/setup/integration.js'],
          // Integration tests share one database, so test files run one at a time.
          fileParallelism: false,
        },
      },
    ],
  },
});
