import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt(
  { ignores: ['.data/**', '.output/**', 'dist/**', '.nuxt/**', 'node_modules/**'] },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      'vue/no-unused-vars': 'error',
      'vue/attributes-order': 'error',
    },
  },
  {
    files: ['app/components/**/*.vue'],
    rules: { 'vue/multi-word-component-names': 'error' },
  },
  {
    files: ['pwa/**/*.js', 'scripts/**/*.mjs'],
    rules: { '@typescript-eslint/no-unused-vars': 'off', 'no-unused-vars': 'error' },
  },
)
