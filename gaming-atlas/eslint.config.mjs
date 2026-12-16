import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import prettier from 'eslint-config-prettier/flat';

const eslintConfig = defineConfig([
  ...nextVitals,
  // Turns off style rules that would fight with Prettier's formatting.
  prettier,
  globalIgnores(['.next/**', 'out/**', 'build/**', 'coverage/**']),
]);

export default eslintConfig;
