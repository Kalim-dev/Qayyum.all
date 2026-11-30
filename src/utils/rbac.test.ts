import test from 'node:test';
import assert from 'node:assert/strict';
import { filterRecordsForAgent, getAccessibleModules, hasPermission } from './rbac';

test('owner has full rights across all modules', () => {
  assert.equal(hasPermission('owner', 'admin', 'approve'), true);
  assert.equal(hasPermission('owner', 'accounting', 'delete'), true);
  assert.equal(hasPermission('owner', 'settings', 'edit'), true);
  assert.equal(hasPermission('owner', 'cms', 'edit'), true);
  assert.equal(hasPermission('owner', 'reports', 'export'), true);
  assert.equal(getAccessibleModules('owner').length, 11);
});

test('partner is strictly read-only on carpenter factory and dashboard', () => {
  assert.equal(hasPermission('partner', 'carpenter', 'view'), true);
  assert.equal(hasPermission('partner', 'carpenter', 'edit'), false);
  assert.equal(hasPermission('partner', 'real_estate', 'view'), false);
  assert.equal(hasPermission('partner', 'settings', 'view'), false);
  assert.equal(hasPermission('partner', 'cms', 'view'), false);
  assert.equal(hasPermission('partner', 'admin', 'view'), false);
  assert.equal(hasPermission('manager', 'cms', 'edit'), true);
  assert.equal(hasPermission('agent', 'cms', 'view'), false);
});

test('sales agent sees only own records via row-level scoping', () => {
  const leads = [
    { id: '1', assignedAgentId: 'u-agent-1' },
    { id: '2', assignedAgentId: 'u-agent-2' },
  ];
  const scoped = filterRecordsForAgent(leads, 'agent', 'u-agent-1');
  assert.equal(scoped.length, 1);
  assert.equal(scoped[0].id, '1');

  const ownerScoped = filterRecordsForAgent(leads, 'owner', 'u-owner');
  assert.equal(ownerScoped.length, 2);
});

import { findUserByLoginIdentifier } from '../../server/auth';
import { createInitialDatabase } from '../../server/seedData';

test('client role has read-only division/report access and zero admin or edit rights', () => {
  assert.equal(hasPermission('client', 'dashboard', 'view'), true);
  assert.equal(hasPermission('client', 'reports', 'view'), true);
  assert.equal(hasPermission('client', 'reports', 'export'), true);
  assert.equal(hasPermission('client', 'real_estate', 'view'), true);
  assert.equal(hasPermission('client', 'real_estate', 'edit'), false);
  assert.equal(hasPermission('client', 'admin', 'view'), false);
  assert.equal(hasPermission('client', 'settings', 'view'), false);
});

test('findUserByLoginIdentifier resolves user by id, email, normalized phone digits, and name', () => {
  const db = createInitialDatabase();
  const owner = findUserByLoginIdentifier(db.users, 'owner@markazgroup.pk');
  assert.equal(owner?.id, 'u-owner');

  const byPhone = findUserByLoginIdentifier(db.users, '03008410001');
  assert.equal(byPhone?.id, 'u-owner');

  const byName = findUserByLoginIdentifier(db.users, 'bilal ahmed');
  assert.equal(byName?.id, 'u-agent-1');

  const missing = findUserByLoginIdentifier(db.users, 'unknown@example.com');
  assert.equal(missing, undefined);
});

