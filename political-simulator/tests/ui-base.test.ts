/** A felület közös alapjai: kétnyelvű szöveg a hívás helyén és a mozgás-beállítás. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { L, setLang, t } from '../src/i18n/ui.ts';
import { calm, getMotion, motionLevel, setMotion, still } from '../src/app/motion.ts';

test('kétnyelvű szöveg: magyarul a magyar változat változatlanul, angolul az angol', () => {
  setLang('hu'); assert.equal(L('Beállítások', 'Settings'), 'Beállítások'); const n = 3; assert.equal(L(`${n} mandátum`, `${n} seats`), '3 mandátum'); assert.equal(t('Világ'), 'Világ');
  setLang('en'); assert.equal(L('Beállítások', 'Settings'), 'Settings'); assert.equal(L(`${n} mandátum`, `${n} seats`), '3 seats'); assert.equal(t('Világ'), 'World'); assert.equal(t('nincs ilyen kulcs'), 'nincs ilyen kulcs');
  setLang('hu');
});
test('mozgás-beállítás: az „auto” rendszerbeállítás nélkül teljes mozgás; a szintek egymásra épülnek', () => {
  assert.equal(getMotion(), 'auto'); assert.equal(motionLevel(), 'full'); assert.equal(calm(), false); assert.equal(still(), false);
  setMotion('less'); assert.equal(motionLevel(), 'less'); assert.equal(calm(), true); assert.equal(still(), false);
  setMotion('off'); assert.equal(motionLevel(), 'off'); assert.equal(calm(), true); assert.equal(still(), true);
  setMotion('full'); assert.equal(calm(), false); setMotion('auto'); assert.equal(motionLevel(), 'full');
});
