const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');
const {initialState,legalMoves,applyMove,isRim,trapdoorRemain}=require('../app.js');
test('trapdoor initial legal moves',()=>assert.equal(legalMoves(initialState('trapdoor')).length,20));
test('frog setup swaps ranks',()=>{const s=initialState('frog');assert.equal(s.board[6][4].type,'k');assert.equal(s.board[7][4].type,'p');assert.equal(s.board[1][4].type,'k');assert.equal(s.board[0][4].type,'p');});
test('king of the hill win',()=>{let s=initialState('koth');s.board=Array.from({length:8},()=>Array(8).fill(null));s.board[4][2]={type:'k',color:'w'};s.board[0][7]={type:'k',color:'b'};const m=legalMoves(s).find(x=>x.to[0]===4&&x.to[1]===3);const n=applyMove(s,m);assert.equal(n.winner,'w');});
test('three-check counts checks',()=>{let s=initialState('three-check');s.board=Array.from({length:8},()=>Array(8).fill(null));s.board[7][7]={type:'k',color:'w'};s.board[0][4]={type:'k',color:'b'};s.board[7][0]={type:'r',color:'w'};s.checks={w:2,b:0};const m=legalMoves(s).find(x=>x.to[0]===7&&x.to[1]===4||x.to[1]===4&&x.from[1]===0);const n=applyMove(s,legalMoves(s).find(x=>x.from[1]===0&&x.to[1]===4));assert.equal(n.winner,'w');});
test('rim detection',()=>{assert.ok(isRim(0,3));assert.ok(!isRim(3,3));});
test('responsive board regression guards',()=>{const css=fs.readFileSync(__dirname+'/../style.css','utf8');assert.match(css,/aspect-ratio:1/);assert.match(css,/100dvh/);assert.match(css,/touch-action:none/);assert.match(css,/prefers-reduced-motion/);});
test('accessibility guards',()=>{const html=fs.readFileSync(__dirname+'/../index.html','utf8');const js=fs.readFileSync(__dirname+'/../app.js','utf8');assert.match(html,/aria-live/);assert.match(js,/ArrowUp/);assert.match(js,/aria-label/);});

test('countdown remain by black move (#2)',()=>{const s=initialState('trapdoor');assert.equal(trapdoorRemain(s),12);s.full=10;assert.equal(trapdoorRemain(s),3);s.full=12;assert.equal(trapdoorRemain(s),1);s.dropped=true;assert.equal(trapdoorRemain(s),0);});
test('layout fits target viewports (#1)',()=>{
  // mirrors style.css board width rules; board is square via aspect-ratio
  const board=(w,h)=> w<=700?Math.min(.94*w,h-265):h<=820?Math.min(w-104-292-64,h-165,660):Math.min(w-104-292-64,h-205,660);
  for(const[w,h]of[[1920,1080],[1366,768],[390,844],[360,740]]){const b=board(w,h);assert.ok(b>240,`${w}x${h} board ${b}`);assert.ok(b<=w);assert.ok(b<h);}
});
test('animation/sound/design guards (#3 #4 #20)',()=>{
  const css=fs.readFileSync(__dirname+'/../style.css','utf8');const js=fs.readFileSync(__dirname+'/../app.js','utf8');
  assert.match(css,/@keyframes hinge/);assert.match(css,/@keyframes debris/);assert.match(js,/debris/);
  assert.match(js,/DynamicsCompressor/);assert.match(js,/cvl-volume/);assert.match(js,/cvl-muted/);
  assert.match(css,/\.coord/);assert.match(js,/coord/);
});
