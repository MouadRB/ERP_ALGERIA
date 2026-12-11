const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROLES } = require('../src/config/roles');

const repo = path.resolve(__dirname, '..', '..', '..', '..');

test('BFF role list matches the shared frontend role list', () => {
  const ts = fs.readFileSync(path.join(repo, 'frontend/packages/shared/src/constants/roles.ts'), 'utf8');
  const shared = [...ts.matchAll(/^\s*'([A-Z_]+)',$/gm)].map((m) => m[1]);
  assert.deepEqual(shared, [...ROLES]);
});

test('every official role exists in the Keycloak realm', () => {
  const realm = JSON.parse(
    fs.readFileSync(path.join(repo, 'infrastructure/auth/keycloak/realm-export.json'), 'utf8'),
  );
  const realmRoles = realm.roles.realm.map((r) => r.name);
  assert.deepEqual(ROLES.filter((r) => !realmRoles.includes(r)), []);
});
