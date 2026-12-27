import { deskConfig } from '@desk/config/eslint'

export default deskConfig(
  import.meta.dirname,
  [
    {
      // A feature folder may import packages, src/shared, src/lib and its own files, never another feature.
      files: ['src/features/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                // one level up is another feature (src/features/<other>); ../../shared and ../../lib are fine
                regex: '^\\.\\./(?!\\.\\./)',
                message:
                  'A feature may not import another feature: move shared code to src/shared or a package.',
              },
            ],
          },
        ],
      },
    },
  ],
  [],
)
