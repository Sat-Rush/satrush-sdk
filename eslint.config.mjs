import config from '@satrush/eslint-config/base';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig(
  globalIgnores(['**/dist', '**/target', 'packages/*/client/src/generated']),
  config
);
