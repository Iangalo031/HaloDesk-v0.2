
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css=readFileSync('components/marketing/halodesk-landing.css','utf8');
const global=readFileSync('app/globals.css','utf8');
const component=readFileSync('components/marketing/HaloDeskLanding.tsx','utf8');
test('approved v12.6 hero overrides legacy .hero-visual white-card styles',()=>{
  assert.match(global,/\.hero-visual\{max-width:460px/);
  assert.match(css,/#hd-marketing \.hero-visual \{[\s\S]*?max-width:none;[\s\S]*?background-color:transparent;[\s\S]*?transform:none;/);
});
test('marketing shell and background remain full-bleed',()=>{
  assert.match(css,/#hd-marketing \.site-shell \{[\s\S]*?max-width:none;/);
  assert.match(css,/#hd-marketing \.hero \{[\s\S]*?gap:0;/);
});
test('cinematic canvas and upload panel remain native to homepage',()=>{
  for(const expected of ['id=\\"techGrid','id=\\"fileDropTarget','id=\\"openChatLive','id=\\"pricing']){
    assert.ok(component.includes(expected), expected+' missing');
  }
});
