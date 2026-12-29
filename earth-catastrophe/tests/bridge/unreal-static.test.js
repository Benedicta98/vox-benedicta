// What can be checked of the Unreal project without an Unreal Engine: descriptors, header rules,
// the field names the plugin reads, and the editor scripts' pure-Python part. This is NOT a compile test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { snapshot, worldInfo, terrainMessage, localScene } from '../../sim/bridge/protocol.js';
import { BridgeHost } from '../../tools/lib/host.js';
import { mkFloodSim, wire } from './helpers.js';

const ROOT = fileURLToPath(new URL('../../unreal/EarthCatastrophe/', import.meta.url));
const MODULE = join(ROOT, 'Plugins/ECBridge/Source/ECBridge');
const read = (...p) => readFileSync(join(...p), 'utf8');
const files = (dir, ext) => readdirSync(join(MODULE, dir)).filter((f) => f.endsWith(ext)).map((f) => join(MODULE, dir, f));
const headers = [...files('Public', '.h'), ...files('Private', '.h')], sources = files('Private', '.cpp');

/** Code without comments and string contents. */
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(?:\\.|[^"\\\n])*"/g, '""').replace(/\/\/.*$/gm, '');

test('unreal: project, plugin and module descriptors agree', () => {
  const project = JSON.parse(read(ROOT, 'EarthCatastrophe.uproject'));
  const plugin = JSON.parse(read(ROOT, 'Plugins/ECBridge/ECBridge.uplugin'));
  assert.equal(project.EngineAssociation, '5.9');
  for (const m of project.Modules) assert.ok(existsSync(join(ROOT, 'Source', m.Name, `${m.Name}.Build.cs`)), m.Name);
  for (const m of plugin.Modules) {
    assert.ok(read(ROOT, 'Plugins/ECBridge/Source', m.Name, `${m.Name}.Build.cs`).includes(`class ${m.Name} : ModuleRules`));
    assert.ok(sources.some((f) => readFileSync(f, 'utf8').includes(`IMPLEMENT_MODULE(FDefaultModuleImpl, ${m.Name})`)));
  }
  const enabled = new Set(project.Plugins.filter((p) => p.Enabled).map((p) => p.Name));
  assert.ok(enabled.has('ECBridge'));
  for (const p of plugin.Plugins) assert.ok(enabled.has(p.Name), `${p.Name} enabled in the project`);
  assert.match(read(ROOT, 'Config/DefaultGame.ini'), /ServerUrl=http:\/\/127\.0\.0\.1:8792/);
});

test('unreal: headers follow the reflection rules', () => {
  const own = new Set(headers.map((f) => basename(f)));
  for (const f of [...headers, ...sources]) {
    const text = readFileSync(f, 'utf8'), code = bare(text), name = basename(f);
    for (const [a, b] of ['{}', '()', '[]']) assert.equal(code.split(a).length, code.split(b).length, `${name}: ${a}${b} balanced`);
    for (const [, inc] of text.matchAll(/#include "(EC[^"]+)"/g)) assert.ok(own.has(inc.replace('.generated', '')), `${name} includes ${inc}`);
    if (!f.endsWith('.h')) continue;
    assert.ok(text.includes('#pragma once'), name);
    const types = (code.match(/^\s*(UCLASS|USTRUCT)\(/gm) || []).length;
    assert.equal((code.match(/GENERATED_BODY\(\)/g) || []).length, types, `${name}: one GENERATED_BODY per type`);
    const includes = [...text.matchAll(/#include "([^"]+)"/g)].map((m) => m[1]);
    if (types) assert.equal(includes.at(-1), name.replace('.h', '.generated.h'), `${name}: generated header is last`);
    // Object pointers must be visible to the garbage collector.
    const lines = code.split('\n');
    lines.forEach((line, i) => {
      if (/^\s*TObjectPtr<|^\s*TMap<int32, TObjectPtr</.test(line)) assert.match(lines[i - 1], /UPROPERTY\(/, `${name}:${i + 1}`);
      if (/^\s*UFUNCTION\(.*Blueprint/.test(line)) assert.match(line, /Category =/, `${name}:${i + 1}`);
    });
  }
});

test('unreal: every field the plugin reads exists in the messages', async () => {
  const sim = mkFloodSim(7, 30, { naturalHazards: false });
  const host = new BridgeHost({ game: { sim, initialConfig: wire(sim.config) } });
  const messages = [host.hello(), snapshot(sim), worldInfo(sim, { layers: ['elevation'] })];
  const cursor = host.cursor;
  await host.step(48);
  messages.push(JSON.parse(host.deltaResponse(cursor)), JSON.parse(host.deltaResponse('')));
  const id = sim.events.active[0].id;
  messages.push(localScene(sim, { eventId: id }), terrainMessage(sim, { lat: 30, lon: 25, radiusKm: 50, samples: 9 }));
  messages.push(await host.cinematic({ eventId: id }), JSON.parse(read(ROOT, 'Scenes/pinatubo.json')), JSON.parse(read(ROOT, 'Scenes/nankai.json')));
  const known = new Set();
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') for (const k of Object.keys(v)) { known.add(k); walk(v[k]); }
  };
  walk(wire(messages));
  // Only present in special cases: threats of storms, an explicit phase change, errors.
  for (const k of ['threats', 'eta', 'level', 'hazard', 'city', 'track', 'error', 'message', 'const', 'value', 'data', 'eventId']) known.add(k);
  const missing = [];
  for (const f of ['ECJson.cpp', 'ECSceneFile.cpp', 'ECBridgeSubsystem.cpp']) {
    const text = read(MODULE, 'Private', f);
    for (const [, key] of text.matchAll(/(?:Get|Child|Children|ReadNames|ReadPoint|Find|At)\([^;]*?TEXT\("([A-Za-z0-9]+)"\)/g)) if (!known.has(key)) missing.push(`${f}: ${key}`);
  }
  assert.deepEqual([...new Set(missing)], []);
});

test('unreal: the fictional-simulation label is built into cameras, overlay and globe', () => {
  for (const f of ['ECCameraRig.cpp', 'ECBroadcastOverlay.cpp', 'ECGlobe.cpp']) assert.ok(read(MODULE, 'Private', f).includes('Fikt\\u00EDv szimul\\u00E1ci\\u00F3 / Fictional simulation'), f);
});

test('unreal: editor scripts parse; the scene part plans gapless films', (t) => {
  const py = (...args) => execFileSync('python3', args, { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  try { py('--version'); } catch { t.skip('python3 is not installed'); return; }
  const dir = join(ROOT, 'Content/Python');
  py('-c', 'import ast,sys\nfor f in sys.argv[1:]: ast.parse(open(f,encoding="utf-8").read(), f)', ...readdirSync(dir).filter((f) => f.endsWith('.py')).map((f) => join(dir, f)));
  const check = `
import json, sys
sys.path.insert(0, sys.argv[1])
import ec_scene as s
for f in sys.argv[2:]:
    scene = s.load(f)
    plan = s.time_plan(scene, 60)
    assert all(b[0] > a[0] and b[1] > a[1] for a, b in zip(plan, plan[1:])), plan
    for x in (0, 3.3, plan[-1][0] / 2): assert abs(s.second_at(plan, s.tick_at(plan, x)) - x) < 1e-3
    shots = s.shot_list(scene, plan)
    assert shots[0]["start"] == 0 and shots[-1]["end"] == plan[-1][0]
    assert all(a["end"] == b["start"] for a, b in zip(shots, shots[1:]))
    assert all(x["keys"] and x["end"] > x["start"] for x in shots)
    if s.effect_kind(scene) == "earthquake":
        q = s.second_at(plan, scene["event"]["startTick"])
        assert abs((s.tick_at(plan, q + 10) - s.tick_at(plan, q)) * 3600 - 10) < 1e-6  # real time
del scene["disclaimer"]
try: s.validate(scene)
except s.SceneError: print("ok")
`;
  assert.match(py('-c', check, dir, join(ROOT, 'Scenes/pinatubo.json'), join(ROOT, 'Scenes/nankai.json')), /ok/);
});
