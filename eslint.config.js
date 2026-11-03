// https://docs.expo.dev/guides/using-eslint/
const path = require('node:path');
const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierRecommended = require('eslint-plugin-prettier/recommended');

const SRC = path.join(__dirname, 'src');

// Build plan (v1) §3: which src/ layers each layer may import. null = anything.
const ALLOWED_LAYERS = {
  domain: ['domain'],
  application: ['application', 'domain'],
  infrastructure: ['infrastructure', 'domain', 'shared'],
  ui: ['ui', 'shared', 'domain'],
  features: ['features', 'application', 'domain', 'ui', 'shared', 'di'],
  app: ['app', 'features', 'di', 'ui', 'shared'],
  shared: ['shared', 'domain'],
  di: null,
  testing: null,
};
// Layers that may only use type imports from the listed layers.
const TYPE_ONLY_LAYERS = { ui: ['domain'] };

const TEST_FILE = /\.test\.tsx?$/;

function locate(file) {
  const rel = path.relative(SRC, file);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  const [layer, feature] = rel.split(path.sep);
  return { layer, feature };
}

function resolveImport(spec, fromFile) {
  if (spec.startsWith('@/assets/')) return null;
  if (spec.startsWith('@/')) return path.join(SRC, spec.slice(2));
  if (spec.startsWith('.')) return path.resolve(path.dirname(fromFile), spec);
  return null; // package import
}

const layersRule = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    const from = locate(context.filename);
    if (!from) return {};
    const isTest = TEST_FILE.test(context.filename);

    function check(node, source, typeOnly) {
      if (!source || typeof source.value !== 'string') return;
      const target = resolveImport(source.value, context.filename);
      const to = target && locate(target);
      if (!to || !(to.layer in ALLOWED_LAYERS)) return;

      let problem = null;
      if (to.layer === 'testing' && from.layer !== 'testing' && !isTest) {
        problem = '`testing/` may only be imported by tests.';
      } else if (to.layer === 'testing') {
        return;
      } else if (
        from.layer === 'features' &&
        to.layer === 'features' &&
        from.feature !== to.feature
      ) {
        problem =
          'A feature may not import another feature; move shared code to ui/, application/ or domain/.';
      } else {
        const allowed = ALLOWED_LAYERS[from.layer];
        if (allowed && !allowed.includes(to.layer)) {
          problem = `\`${from.layer}/\` may not import \`${to.layer}/\`.`;
        } else if (TYPE_ONLY_LAYERS[from.layer]?.includes(to.layer) && !typeOnly) {
          problem = `\`${from.layer}/\` may only import types from \`${to.layer}/\` (use \`import type\`).`;
        }
      }
      if (problem) context.report({ node: source, message: problem });
    }

    const isTypeOnly = (node) =>
      node.importKind === 'type' ||
      node.exportKind === 'type' ||
      (node.specifiers?.length > 0 &&
        node.specifiers.every((s) => s.importKind === 'type' || s.exportKind === 'type'));

    return {
      ImportDeclaration: (node) => check(node, node.source, isTypeOnly(node)),
      ExportNamedDeclaration: (node) => check(node, node.source, isTypeOnly(node)),
      ExportAllDeclaration: (node) => check(node, node.source, isTypeOnly(node)),
      ImportExpression: (node) => check(node, node.source, false),
    };
  },
};

const NO_FRAMEWORK = {
  patterns: [
    {
      group: [
        'react',
        'react/*',
        'react-native',
        'react-native*',
        'expo',
        'expo-*',
        '@expo/*',
        '@react-native*',
      ],
      message: 'domain/ and application/ are pure TypeScript: no React, React Native or Expo.',
    },
  ],
};

module.exports = defineConfig([
  // Edge Functions run on Deno (Build plan §4): not the app's lint.
  globalIgnores([
    'dist/*',
    'ios/*',
    'coverage/*',
    '.expo/*',
    'expo-env.d.ts',
    'supabase/functions/*',
  ]),
  expoConfig,
  prettierRecommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { runa: { rules: { layers: layersRule } } },
    rules: {
      'runa/layers': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]',
          message: 'Color literals only in src/ui/tokens.',
        },
        {
          selector: 'Literal[value=/^(rgb|hsl)a?\\(/]',
          message: 'Color literals only in src/ui/tokens.',
        },
      ],
    },
  },
  {
    files: ['src/ui/tokens/**'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['src/domain/**', 'src/application/**'],
    rules: { 'no-restricted-imports': ['error', NO_FRAMEWORK] },
  },
]);
