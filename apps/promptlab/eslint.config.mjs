import boundaries from 'eslint-plugin-boundaries';

export default [
  {
    files: ['apps/api/src/modules/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'boundaries/elements': [
        { type: 'module', pattern: 'apps/api/src/modules/*' },
        { type: 'ports', pattern: 'packages/ports' },
        { type: 'events', pattern: 'packages/events' },
        { type: 'types', pattern: 'packages/types' },
        { type: 'shared', pattern: 'apps/api/src/shared/*' },
      ],
    },
    rules: {
      'boundaries/element-types': [
        'error',
        {
          default: 'disallow',
          rules: [
            { from: 'module', allow: ['ports', 'events', 'types', 'shared'] },
            { from: 'shared', allow: ['types'] },
          ],
        },
      ],
    },
  },
];
