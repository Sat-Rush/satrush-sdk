import sharedConfig from '@satrush/prettier-config';

// The shared config without its Tailwind CSS settings, which nothing here needs.
const config = { ...sharedConfig };
delete config.plugins;
delete config.tailwindFunctions;
delete config.tailwindAttributes;

export default config;
