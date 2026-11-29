module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      2,
      'always',
      [
        'api',
        'mobile',
        'web',
        'admin',
        'ui',
        'api-client',
        'domain',
        'i18n',
        'contract-tests',
        'ci',
        'deps',
        'docs',
        'release',
        'repo',
      ],
    ],
    'scope-empty': [2, 'never'],
    'subject-case': [2, 'always', 'lower-case'],
  },
};
