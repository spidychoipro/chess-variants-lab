const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');
const {initialState,legalMoves,applyMove,isRim}=require('../app.js');
test('trapdoor initial legal moves',()=>assert.equal(legalMoves(initialState('trapdoor')).length,20));
test('frog setup swaps ranks',()=>{const s=initialState('frog');assert.equal(s.board[6][4].type,'k');assert.equal(s.board[7][4].type,'p');assert.equal(s.board[1][4].type,'k');assert.equal(s.board[0][4].type,'p');});
test('king of the hill win',()=>{let s=initialState('koth');s.board=Array.from({length:8},()=>Array(8).fill(null));s.board[4][2]={type:'k',color:'w'};s.board[0][7]={type:'k',color:'b'};const m=legalMoves(s).find(x=>x.to[0]===4&&x.to[1]===3);const n=applyMove(s,m);assert.equal(n.winner,'w');});
test('three-check counts checks',()=>{let s=initialState('three-check');s.board=Array.from({length:8},()=>Array(8).fill(null));s.board[7][7]={type:'k',color:'w'};s.board[0][4]={type:'k',color:'b'};s.board[7][0]={type:'r',color:'w'};s.checks={w:2,b:0};const m=legalMoves(s).find(x=>x.to[0]===7&&x.to[1]===4||x.to[1]===4&&x.from[1]===0);const n=applyMove(s,legalMoves(s).find(x=>x.from[1]===0&&x.to[1]===4));assert.equal(n.winner,'w');});
test('rim detection',()=>{assert.ok(isRim(0,3));assert.ok(!isRim(3,3));});
test('responsive board regression guards',()=>{const css=fs.readFileSync(__dirname+'/../style.css','utf8');assert.match(css,/aspect-ratio:1/);assert.match(css,/100dvh/);assert.match(css,/touch-action:none/);assert.match(css,/prefers-reduced-motion/);});
test('accessibility guards',()=>{const html=fs.readFileSync(__dirname+'/../index.html','utf8');const js=fs.readFileSync(__dirname+'/../app.js','utf8');assert.match(html,/aria-live/);assert.match(js,/ArrowUp/);assert.match(js,/aria-label/);});
