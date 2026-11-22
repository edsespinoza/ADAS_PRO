import process from 'node:process';

export const config = {
  baseUrl: (process.env.TEST_BASE_URL || 'https://adaspro.com.br').replace(/\/$/, ''),
  headless: process.env.TEST_HEADLESS !== 'false',
  timeout: Number(process.env.TEST_TIMEOUT || 30000),
  slowMo: Number(process.env.TEST_SLOWMO || 0),
  allowDestructive: process.env.TEST_ALLOW_DESTRUCTIVE === 'true',
  allowWrites: process.env.TEST_ALLOW_WRITES !== 'false', // default true for full testing, but destructive guarded separately
  outputDir: process.env.TEST_OUTPUT_DIR || 'reports/system-test-agent',
  users: {
    superadmin: { email: process.env.TEST_SUPERADMIN_EMAIL || process.env.TEST_USER_EMAIL || '', password: process.env.TEST_SUPERADMIN_PASSWORD || process.env.TEST_USER_PASSWORD || '' },
    admin:      { email: process.env.TEST_ADMIN_EMAIL || '', password: process.env.TEST_ADMIN_PASSWORD || '' },
    gestor:     { email: process.env.TEST_GESTOR_EMAIL || '', password: process.env.TEST_GESTOR_PASSWORD || '' },
    membro:     { email: process.env.TEST_MEMBER_EMAIL || '', password: process.env.TEST_MEMBER_PASSWORD || '' },
  },
  targetUserEmail: process.env.TEST_TARGET_USER_EMAIL || '', // user to manage in admin tests
  only: (process.env.TEST_ONLY || '').split(',').map(s => s.trim()).filter(Boolean),
  skip: (process.env.TEST_SKIP || '').split(',').map(s => s.trim()).filter(Boolean),
};
