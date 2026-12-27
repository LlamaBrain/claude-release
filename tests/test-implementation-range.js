import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {computeBump} from '../src/compute-bump.js';

const cwd = process.cwd(), repo = mkdtempSync(path.join(tmpdir(), 'df017-'));
const git = (...args) => execFileSync('git', args, {encoding:'utf8', windowsHide:true}).trim();
const commit = msg => { git('commit','--allow-empty','-qm',msg); return git('rev-parse','HEAD'); };
const squash = (message, key='a') => 'chore: squash work\n\nCaptain-Changes: ' +
  Buffer.from(JSON.stringify({schema_version:1,commits:[{oid:key.repeat(40),message}]})).toString('base64url');
try {
  process.chdir(repo);
  git('init','-q','-b','main');
  git('config','user.name','Developer');
  git('config','user.email','dev@example.invalid');
  commit('chore: release');
  git('tag','v1.0.0');
  const art = commit('art(icons): refresh toolbar glyphs');
  const legacy = commit('checkpoint: local review');
  git('switch','-qc','human');
  const old = commit('manual checkpoint');
  const oldWrapper = commit(squash('historic: older squash child','b'));
  git('switch','-q','main');
  commit('feat: release-wide change');
  git('merge','--no-ff','-m','chore: import prior human work','human');
  const base = git('rev-parse','HEAD');
  git('config','user.name','Captain');
  const target = commit('fix(deps): restore project dependencies');
  const opts = {baseline:'v1.0.0',target,compatibilityBase:base,implementationBase:base};
  assert.throws(()=>computeBump({...opts,implementationBase:undefined}),/invalid Conventional/);
  const report = computeBump(opts);
  assert.equal(report.next_version,'v1.1.0');
  assert.equal(report.implementation_base,base);
  assert.equal(report.historical_incompatibilities.find(i=>i.commit==='b'.repeat(40)).wrapper,oldWrapper);
  assert.deepEqual(report.historical_incompatibilities.map(i=>i.commit).sort(),[art,legacy,old,'b'.repeat(40)].sort());
  assert.ok(report.historical_incompatibilities.every(i=>i.action));
  assert.equal(computeBump({...opts,target:commit(squash('fix: child'))}).next_version,'v1.1.0');
  const invalid = commit('art(icons): new asset');
  assert.throws(()=>computeBump({...opts,target:invalid}),/invalid Conventional/);
  assert.equal(computeBump({...opts,target:invalid,typeMap:{art:'patch'}}).next_version,'v1.1.0');
  // Branch from the valid candidate so an unrelated invalid ancestor cannot satisfy these assertions.
  git('switch','-qc','bad-child',target);
  assert.throws(()=>computeBump({...opts,target:commit(squash('oops: invalid'))}),/invalid Conventional Commit in Captain-Changes/);
  git('switch','-qc','bad-wrapper',target);
  const wrapper = squash('fix: valid child').replace('chore: squash work','oops: invalid summary');
  assert.throws(()=>computeBump({...opts,target:commit(wrapper)}),/invalid squash Conventional Commit/);
  assert.throws(()=>computeBump({...opts,implementationBase:invalid}),/ancestor/);
  console.log('DF-017 attribution passed');
} finally {
  process.chdir(cwd);
  rmSync(repo,{recursive:true,force:true,maxRetries:3});
}
