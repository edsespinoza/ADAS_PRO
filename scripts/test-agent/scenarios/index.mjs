import { smokeScenario } from './smoke.mjs';
import { authScenario } from './auth.mjs';
import { adminScenario } from './admin.mjs';
import { superadminScenario } from './superadmin.mjs';
import { membrosScenario } from './membros.mjs';
import { auditScenario } from './audit.mjs';
import { apiScenario } from './api.mjs';
import { responsiveScenario } from './responsive.mjs';
import { exploratoryScenario } from './exploratory.mjs';

export const allScenarios = [
  smokeScenario,
  authScenario,
  adminScenario,
  superadminScenario,
  membrosScenario,
  auditScenario,
  apiScenario,
  responsiveScenario,
  exploratoryScenario,
];
