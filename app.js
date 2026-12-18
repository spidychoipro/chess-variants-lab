'use strict';
const PIECES={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
const VALUES={p:100,n:320,b:330,r:500,q:900,k:20000};
const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
let state, history=[], selected=null, legalCache=[], flipped=false, thinking=false, animating=false, muted=false, audioCtx=null, masterGainNode=null, volume=.8, engineToken=0, lastEngineMs=null, suppressClick=false;

function initialState(variant='trapdoor'){
  const board=Array.from({length:8},()=>Array(8).fill(null));
  const fen=variant==='frog'?'pppppppp/rnbqkbnr/8/8/8/8/RNBQKBNR/PPPPPPPP':START;
  fen.split('/').forEach((row,r)=>{let c=0;for(const ch of row){if(/\d/.test(ch))c+=+ch;else{board[r][c++]={type:ch.toLowerCase(),color:ch===ch.toUpperCase()?'w':'b'};}}});
  const noCastle=!['trapdoor','koth','three-check'].includes(variant);
  return {board,turn:'w',variant,castling:{wK:!noCastle,wQ:!noCastle,bK:!noCastle,bQ:!noCastle},ep:null,half:0,full:1,dropped:false,over:false,winner:null,reason:'',lastMove:null,captured:[],fallenPieces:[],positionCounts:{},checks:{w:0,b:0}};
}
const inside=(r,c)=>r>=0&&r<8&&c>=0&&c<8;
const isRim=(r,c)=>r===0||r===7||c===0||c===7;
const aliveSquare=(s,r,c)=>inside(r,c)&&(!s.dropped||!isRim(r,c));
const clone=s=>JSON.parse(JSON.stringify(s));
const opp=c=>c==='w'?'b':'w';
const sqName=(r,c)=>'abcdefgh'[c]+(8-r);
function trapdoorRemain(s){return s.dropped?0:Math.max(0,13-s.full);}

function pseudoMoves(s,r,c,allowCastle=true){
  const p=s.board[r][c]; if(!p)return[];
  const moves=[]; const add=(tr,tc,extra={})=>{if(aliveSquare(s,tr,tc)){const t=s.board[tr][tc]; if(!t||t.color!==p.color)moves.push({from:[r,c],to:[tr,tc],piece:p.type,color:p.color,capture:t?t.type:null,...extra});}};
  if(p.type==='p'){
    const dir=p.color==='w'?-1:1, start=s.variant==='frog'?(p.color==='w'?7:0):(p.color==='w'?6:1), promoRank=s.dropped?(p.color==='w'?1:6):(p.color==='w'?0:7);
    const one=r+dir;
    if(aliveSquare(s,one,c)&&!s.board[one][c]){add(one,c,{promotion:one===promoRank?'q':null}); const two=r+2*dir; if(r===start&&!s.dropped&&aliveSquare(s,two,c)&&!s.board[two][c])add(two,c,{double:true});}
    for(const dc of[-1,1]){const tr=r+dir,tc=c+dc; if(!aliveSquare(s,tr,tc))continue; const t=s.board[tr][tc]; if(t&&t.color!==p.color)add(tr,tc,{promotion:tr===promoRank?'q':null}); else if(s.ep&&s.ep[0]===tr&&s.ep[1]===tc)moves.push({from:[r,c],to:[tr,tc],piece:'p',color:p.color,capture:'p',enPassant:true});}
  }else if(p.type==='n'||p.type==='k'){
    const ds=p.type==='n'?[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]:[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
    ds.forEach(([dr,dc])=>add(r+dr,c+dc));
    if(p.type==='k'&&!s.dropped&&allowCastle){
      const home=p.color==='w'?7:0;
      if(r===home&&c===4&&!inCheck(s,p.color)){
        const rights=p.color==='w'?['wK','wQ']:['bK','bQ'];
        if(s.castling[rights[0]]&&!s.board[home][5]&&!s.board[home][6]&&s.board[home][7]?.type==='r'&&!attacked(s,home,5,opp(p.color))&&!attacked(s,home,6,opp(p.color)))moves.push({from:[r,c],to:[home,6],piece:'k',color:p.color,castle:'K'});
        if(s.castling[rights[1]]&&!s.board[home][3]&&!s.board[home][2]&&!s.board[home][1]&&s.board[home][0]?.type==='r'&&!attacked(s,home,3,opp(p.color))&&!attacked(s,home,2,opp(p.color)))moves.push({from:[r,c],to:[home,2],piece:'k',color:p.color,castle:'Q'});
      }
    }
  }else{
    const dirs=[]; if(p.type==='b'||p.type==='q')dirs.push([-1,-1],[-1,1],[1,-1],[1,1]); if(p.type==='r'||p.type==='q')dirs.push([-1,0],[1,0],[0,-1],[0,1]);
    for(const[dr,dc]of dirs){let tr=r+dr,tc=c+dc;while(aliveSquare(s,tr,tc)){const t=s.board[tr][tc];if(!t)add(tr,tc);else{if(t.color!==p.color)add(tr,tc);break;}tr+=dr;tc+=dc;}}
  }
  return moves;
}
function attacked(s,r,c,by){
  for(let rr=0;rr<8;rr++)for(let cc=0;cc<8;cc++){const p=s.board[rr][cc];if(p&&p.color===by){ // pawn attacks differ from moves
    if(p.type==='p'){const dir=by==='w'?-1:1;if(rr+dir===r&&Math.abs(cc-c)===1)return true;}
    else if(pseudoMoves(s,rr,cc,false).some(m=>m.to[0]===r&&m.to[1]===c))return true;
  }}return false;
}
function pseudoMovesNoCastle(s,r,c){const save=s.castling;s.castling={};const m=pseudoMoves(s,r,c).filter(x=>!x.castle);s.castling=save;return m;}
function findKing(s,color){for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=s.board[r][c];if(p&&p.type==='k'&&p.color===color)return[r,c];}return null;}
function inCheck(s,color){const k=findKing(s,color);return k?attacked(s,k[0],k[1],opp(color)):false;}
function applyMove(s,m,skipEnd=false){
  const n=clone(s),[fr,fc]=m.from,[tr,tc]=m.to,p=n.board[fr][fc];
  n.ep=m.double?[(fr+tr)/2,fc]:null;
  if(m.enPassant)n.board[fr][tc]=null;
  if(m.capture)n.captured=[...(n.captured||[]),{type:m.capture,color:opp(p.color)}]; n.lastMove={from:[fr,fc],to:[tr,tc]}; n.board[tr][tc]=m.promotion?{type:m.promotion,color:p.color}:p; n.board[fr][fc]=null;
  if(m.castle==='K'){n.board[fr][5]=n.board[fr][7];n.board[fr][7]=null;}
  if(m.castle==='Q'){n.board[fr][3]=n.board[fr][0];n.board[fr][0]=null;}
  if(p.type==='k'){if(p.color==='w'){n.castling.wK=n.castling.wQ=false;}else{n.castling.bK=n.castling.bQ=false;}}
  const rookRights={'7,0':'wQ','7,7':'wK','0,0':'bQ','0,7':'bK'};
  if(rookRights[fr+','+fc])n.castling[rookRights[fr+','+fc]]=false;
  if(rookRights[tr+','+tc])n.castling[rookRights[tr+','+tc]]=false;
  n.half=(p.type==='p'||m.capture)?0:(s.half||0)+1; const wasBlack=p.color==='b';
  if(wasBlack)n.full++;
  n.turn=opp(p.color);
  if(wasBlack&&s.full===12&&!n.dropped&&n.variant==='trapdoor')dropTrapdoor(n);
  if(!n.over&&n.variant==='koth'&&p.type==='k'&&[3,4].includes(tr)&&[3,4].includes(tc)){n.over=true;n.winner=p.color;n.reason='킹이 중앙 언덕에 도착했습니다';}
  if(!n.over&&n.variant==='three-check'&&inCheck(n,opp(p.color))){n.checks=n.checks||{w:0,b:0};n.checks[p.color]++;if(n.checks[p.color]>=3){n.over=true;n.winner=p.color;n.reason='체크 3회 달성';}}
  if(!skipEnd)updateGameEnd(n);
  return n;
}
function dropTrapdoor(n){
  n.dropped=true; const fallen=[];
  for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(isRim(r,c)&&n.board[r][c]){fallen.push(n.board[r][c]);n.board[r][c]=null;}
  const wk=findKing(n,'w'),bk=findKing(n,'b');
  if(!wk||!bk){n.over=true;n.winner=!wk&&!bk?null:(!wk?'b':'w');n.reason=!wk&&!bk?'양쪽 킹이 모두 떨어져 무승부':((!wk?'백':'흑')+' 킹이 함정문으로 떨어졌습니다');}
  n.fallenPieces=fallen; n.fallen=fallen.map(p=>(p.color==='w'?'백 ':'흑 ')+p.type.toUpperCase()).join(', ');
}
function legalMoves(s,color=s.turn){
  const out=[];
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=s.board[r][c];if(p&&p.color===color)for(const m of pseudoMoves(s,r,c)){const n=applyMove({...clone(s),turn:color},m,true); if(findKing(n,color)&&!inCheck(n,color))out.push(m);}}
  return out;
}
function positionKey(n){return n.board.map(row=>row.map(p=>p?(p.color+p.type):'..').join('')).join('/')+n.turn+JSON.stringify(n.castling)+(n.ep?n.ep.join(','):'-')+(n.dropped?'D':'');}
function insufficientMaterial(n){const ps=[];for(const row of n.board)for(const p of row)if(p&&p.type!=='k')ps.push(p);return ps.length===0||(ps.length===1&&['b','n'].includes(ps[0].type));}
function updateGameEnd(n){
  if(n.over)return;
  const key=positionKey(n); n.positionCounts=n.positionCounts||{}; n.positionCounts[key]=(n.positionCounts[key]||0)+1;
  if(n.half>=100){n.over=true;n.winner=null;n.reason='50수 규칙 무승부';return;}
  if(n.positionCounts[key]>=3){n.over=true;n.winner=null;n.reason='3회 반복 무승부';return;}
  if(insufficientMaterial(n)){n.over=true;n.winner=null;n.reason='기물 부족 무승부';return;}
  const moves=legalMoves(n,n.turn);
  if(moves.length===0){n.over=true;if(inCheck(n,n.turn)){n.winner=opp(n.turn);n.reason='체크메이트';}else{n.winner=null;n.reason='스테일메이트 무승부';}}
}
function moveText(m){if(m.castle)return m.castle==='K'?'O-O':'O-O-O';return (m.piece==='p'?'':m.piece.toUpperCase())+(m.capture?'x':'')+sqName(m.to[0],m.to[1])+(m.promotion?'='+m.promotion.toUpperCase():'');}

function evaluate(s){
  if(s.over)return s.winner==='w'?100000:s.winner==='b'?-100000:0;
  let score=0; const movesUntilDrop=s.dropped?99:Math.max(0,12-s.full);
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=s.board[r][c];if(!p)continue;let v=VALUES[p.type];
    const center=3.5-Math.abs(3.5-r)-Math.abs(3.5-c); v+=center*(p.type==='n'||p.type==='b'?7:4);
    if(p.type==='p')v+=(p.color==='w'?6-r:r-1)*7;
    if(p.type==='k'&&(s.full||1)<=12)v+=((c===2||c===6)?18:0);
    if(s.variant==='trapdoor'&&!s.dropped&&isRim(r,c))v-=movesUntilDrop<=2?VALUES[p.type]*0.85:movesUntilDrop<=5?VALUES[p.type]*0.35:20;
    score+=p.color==='w'?v:-v;}
  return score;
}
function search(s,depth,alpha,beta,ctx){
  if(ctx&&(++ctx.nodes&1023)===0&&Date.now()>ctx.deadline)throw new Error('timeout');
  if(depth===0||s.over)return evaluate(s);
  const moves=legalMoves(s).sort((a,b)=>((VALUES[b.capture]||0)+(b.promotion?800:0))-((VALUES[a.capture]||0)+(a.promotion?800:0)));
  if(!moves.length)return evaluate(s);
  if(s.turn==='w'){let best=-Infinity;for(const m of moves){best=Math.max(best,search(applyMove(s,m),depth-1,alpha,beta,ctx));alpha=Math.max(alpha,best);if(beta<=alpha)break;}return best;}
  let best=Infinity;for(const m of moves){best=Math.min(best,search(applyMove(s,m),depth-1,alpha,beta,ctx));beta=Math.min(beta,best);if(beta<=alpha)break;}return best;
}
function engineMove(){
  const level=typeof document==='undefined'?'medium':document.querySelector('#level').value;
  const cfg={easy:{depth:1,blunder:.5,pool:10,ms:120,noise:90},medium:{depth:2,blunder:.18,pool:5,ms:350,noise:35},hard:{depth:3,blunder:.04,pool:2,ms:900,noise:10},master:{depth:4,blunder:0,pool:1,ms:1800,noise:2}}[level];
  const moves=legalMoves(state); if(!moves.length)return null;
  const started=Date.now(); let scored=moves.map(m=>({m,score:evaluate(applyMove(state,m))}));
  for(let depth=1;depth<=cfg.depth;depth++){
    const ctx={nodes:0,deadline:started+cfg.ms};
    try{scored=moves.map(m=>({m,score:search(applyMove(state,m),depth-1,-Infinity,Infinity,ctx)+(Math.random()*cfg.noise-cfg.noise/2)}));}
    catch(e){break;}
    if(Date.now()-started>=cfg.ms)break;
  }
  lastEngineMs=Date.now()-started;
  scored.sort((a,b)=>state.turn==='w'?b.score-a.score:a.score-b.score);
  if(Math.random()<cfg.blunder)return scored[Math.floor(Math.random()*Math.min(cfg.pool,scored.length))].m;
  return scored[0].m;
}

const $=id=>typeof document==='undefined'?{textContent:'',innerHTML:'',value:'medium',appendChild(){}}:document.querySelector(id);
function render(){
  const board=$('#board');board.innerHTML='';
  const rows=flipped?[7,6,5,4,3,2,1,0]:[0,1,2,3,4,5,6,7];
  const cols=flipped?[7,6,5,4,3,2,1,0]:[0,1,2,3,4,5,6,7];
  for(const r of rows)for(const c of cols){
    const btn=document.createElement('button');const p=state.board[r][c];
    btn.className='square '+(((r+c)%2)?'dark':'light')+(state.variant==='trapdoor'&&isRim(r,c)&&!state.dropped?' rim':'')+(state.dropped&&isRim(r,c)?' fallen':'');
    if(state.lastMove&&((state.lastMove.from[0]===r&&state.lastMove.from[1]===c)||(state.lastMove.to[0]===r&&state.lastMove.to[1]===c)))btn.classList.add('last-move');
    if(p&&p.type==='k'&&inCheck(state,p.color))btn.classList.add('in-check');
    if(selected&&selected[0]===r&&selected[1]===c)btn.classList.add('selected');
    const lm=legalCache.find(m=>m.to[0]===r&&m.to[1]===c); if(lm)btn.classList.add(lm.capture?'capture':'legal');
    btn.dataset.r=r;btn.dataset.c=c;
    if(state.dropped&&isRim(r,c)&&!animating)btn.innerHTML='<span class="hole"></span>';
    else if(p){const sp=document.createElement('span');sp.className='piece '+(p.color==='w'?'white-piece':'black-piece');sp.textContent=PIECES[p.type];btn.appendChild(sp);}
    if(c===(flipped?7:0)||r===(flipped?0:7)){const co=document.createElement('span');co.className='coord';co.textContent=sqName(r,c);btn.appendChild(co);} btn.title=sqName(r,c);btn.setAttribute('role','gridcell');btn.tabIndex=(selected?selected[0]===r&&selected[1]===c:r===6&&c===4)?0:-1;
    btn.setAttribute('aria-label',sqName(r,c)+(p?` ${(p.color==='w'?'백':'흑')} ${{k:'킹',q:'퀸',r:'룩',b:'비숍',n:'나이트',p:'폰'}[p.type]}`:' 빈 칸')+(lm?' 이동 가능':''));
    btn.onclick=()=>{if(suppressClick){suppressClick=false;return;}clickSquare(r,c);};
    btn.onkeydown=e=>{const d={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key];if(!d)return;e.preventDefault();const nr=Math.min(7,Math.max(0,r+(flipped?-d[0]:d[0]))),nc=Math.min(7,Math.max(0,c+(flipped?-d[1]:d[1])));document.querySelector(`.square[data-r="${nr}"][data-c="${nc}"]`)?.focus();};
    btn.onpointerdown=e=>startDrag(e,r,c);
    board.appendChild(btn);
  }
  const turnName=state.turn==='w'?'백':'흑';
  $('#status').textContent=state.over?(state.winner?`${state.winner==='w'?'백':'흑'} 승리 — ${state.reason}`:`무승부 — ${state.reason}`):`${turnName} 차례${inCheck(state,state.turn)?' · 체크!':''}${thinking?' · 엔진 생각 중…':''}`;
  const remain=trapdoorRemain(state);
  $('#countdown').textContent=state.variant==='three-check'?`체크 백 ${state.checks?.w||0} · 흑 ${state.checks?.b||0} / 3`:state.variant!=='trapdoor'?'변종 모드':state.dropped?'열림 · 6×6':remain===1?'이번 흑 수 뒤 열림!':'흑 12수 뒤 열림';
  const cn=document.querySelector('#countdownNumber'); if(cn){cn.textContent=state.variant==='three-check'?'3✓':state.variant!=='trapdoor'?'∞':state.dropped?'6×6':remain; cn.classList.toggle('danger',!state.dropped&&remain<=3);}
  const cap=document.querySelector('#captured'); if(cap){const fmt=a=>a&&a.length?a.map(x=>PIECES[x.type]).join(' '):'없음'; cap.innerHTML=`<div>잡힌 기물: ${fmt(state.captured)}</div>`+(state.fallenPieces&&state.fallenPieces.length?`<div>추락 기물: ${fmt(state.fallenPieces)}</div>`:'');}
  const st=$('#status'); st.classList.toggle('check',!state.over&&inCheck(state,state.turn)); st.classList.toggle('game-over',!!state.over);
  $('#moves').innerHTML=history.map((h,i)=>i%2===0?`<li>${h.text}${history[i+1]?' '+history[i+1].text:''}</li>`:'').join('');
}
function showPromotion(move){const box=document.querySelector('#promotion');if(!box){doMove(move);return;}box.hidden=false;box.innerHTML='<span>승격 기물 선택</span>'+['q','r','b','n'].map(t=>`<button data-promo="${t}" aria-label="${t}">${PIECES[t]}</button>`).join('');box.querySelectorAll('button').forEach(b=>b.onclick=()=>{box.hidden=true;doMove({...move,promotion:b.dataset.promo});});}
function startDrag(e,r,c){
  if(state.over||thinking||animating||!humanTurn())return;
  const p=state.board[r][c]; if(!p||p.color!==state.turn)return;
  selected=[r,c];legalCache=legalMoves(state).filter(m=>m.from[0]===r&&m.from[1]===c);render();
  const ghost=document.createElement('div');ghost.className='drag-ghost '+(p.color==='w'?'white-piece':'black-piece');ghost.textContent=PIECES[p.type];document.body.appendChild(ghost);
  const move=ev=>{ghost.style.left=ev.clientX+'px';ghost.style.top=ev.clientY+'px';};
  move(e);
  const up=ev=>{document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);ghost.remove();
    const el=document.elementFromPoint(ev.clientX,ev.clientY)?.closest?.('.square');
    if(el&&( +el.dataset.r!==r||+el.dataset.c!==c)){suppressClick=true;clickSquare(+el.dataset.r,+el.dataset.c);}};
  document.addEventListener('pointermove',move);document.addEventListener('pointerup',up);
}
function humanTurn(){return $('#mode').value==='local'||state.turn===$('#side').value;}
function clickSquare(r,c){
  if(state.over||thinking||animating||!humanTurn())return;
  const dest=legalCache.find(m=>m.to[0]===r&&m.to[1]===c);
  if(dest){if(dest.promotion){showPromotion(dest);}else doMove(dest);return;}
  const p=state.board[r][c];
  if(p&&p.color===state.turn){selected=[r,c];legalCache=legalMoves(state).filter(m=>m.from[0]===r&&m.from[1]===c);}else{selected=null;legalCache=[];}
  render();
}

function ensureAudio(){if(muted||typeof window==='undefined')return null;try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();if(!masterGainNode){masterGainNode=audioCtx.createGain();masterGainNode.gain.value=volume;const comp=audioCtx.createDynamicsCompressor();comp.threshold.value=-18;comp.ratio.value=8;masterGainNode.connect(comp).connect(audioCtx.destination);}if(audioCtx.state==='suspended')audioCtx.resume();return audioCtx;}catch(e){return null;}}
function playTrapdoorSound(){const ctx=ensureAudio();if(!ctx)return;const t0=ctx.currentTime;
  // creak: low sawtooth wobble
  const creak=ctx.createOscillator(),cg=ctx.createGain();creak.type='sawtooth';creak.frequency.setValueAtTime(90,t0);creak.frequency.linearRampToValueAtTime(55,t0+.45);cg.gain.setValueAtTime(.0001,t0);cg.gain.exponentialRampToValueAtTime(.12,t0+.08);cg.gain.exponentialRampToValueAtTime(.0001,t0+.5);creak.connect(cg).connect(masterGainNode||ctx.destination);creak.start(t0);creak.stop(t0+.55);
  // falling scream 으악: pitch drop with vibrato
  const sc=ctx.createOscillator(),sg=ctx.createGain(),bp=ctx.createBiquadFilter(),vib=ctx.createOscillator(),vg=ctx.createGain();
  sc.type='sawtooth';sc.frequency.setValueAtTime(880,t0+.25);sc.frequency.exponentialRampToValueAtTime(140,t0+1.15);
  vib.frequency.value=28;vg.gain.value=45;vib.connect(vg).connect(sc.frequency);
  bp.type='bandpass';bp.frequency.value=1100;bp.Q.value=2;
  sg.gain.setValueAtTime(.0001,t0+.25);sg.gain.exponentialRampToValueAtTime(.13,t0+.35);sg.gain.exponentialRampToValueAtTime(.0001,t0+1.2);
  sc.connect(bp).connect(sg).connect(masterGainNode||ctx.destination);sc.start(t0+.25);vib.start(t0+.25);sc.stop(t0+1.25);vib.stop(t0+1.25);
  // thud
  const th=ctx.createOscillator(),tg=ctx.createGain();th.type='sine';th.frequency.setValueAtTime(90,t0+1.05);th.frequency.exponentialRampToValueAtTime(38,t0+1.45);tg.gain.setValueAtTime(.25,t0+1.05);tg.gain.exponentialRampToValueAtTime(.0001,t0+1.55);th.connect(tg).connect(masterGainNode||ctx.destination);th.start(t0+1.05);th.stop(t0+1.6);
}

function tone(freq,dur,type='sine',gain=.12,delay=0,slideTo=null){const ctx=ensureAudio();if(!ctx)return;const t0=ctx.currentTime+delay;const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t0);if(slideTo)o.frequency.exponentialRampToValueAtTime(slideTo,t0+dur);g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(gain,t0+.012);g.gain.exponentialRampToValueAtTime(.0001,t0+dur);o.connect(g).connect(masterGainNode||ctx.destination);o.start(t0);o.stop(t0+dur+.05);}
function thock(gain=.16,delay=0){const ctx=ensureAudio();if(!ctx)return;const t0=ctx.currentTime+delay;const len=ctx.sampleRate*.07;const buf=ctx.createBuffer(1,len,ctx.sampleRate);const d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2);const src=ctx.createBufferSource();src.buffer=buf;const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=900;const g=ctx.createGain();g.gain.setValueAtTime(gain,t0);g.gain.exponentialRampToValueAtTime(.0001,t0+.09);src.connect(f).connect(g).connect(masterGainNode||ctx.destination);src.start(t0);tone(180,.09,'sine',gain*.7,delay,90);}
function playMoveSound(m,after){
  if(after.over&&after.winner){thock(.2);tone(523,.18,'triangle',.12,.08);tone(784,.28,'triangle',.12,.2);return;}
  if(after.over){thock(.14);tone(330,.25,'triangle',.09,.08);return;}
  if(m.castle){thock(.13);thock(.13,.13);return;}
  if(m.capture){thock(.22);tone(140,.14,'square',.05,0,70);}
  else thock(.13);
  if(m.promotion)tone(880,.2,'triangle',.1,.08,1320);
  if(inCheck(after,after.turn)){tone(988,.14,'triangle',.11,.1);tone(1319,.2,'triangle',.11,.22);}
}
function animateTrapdoor(preview,after){
  animating=true;state=preview;render();
  const board=$('#board');board.classList.add('shake');
  board.querySelectorAll('.square').forEach((el,i)=>{const r=+el.dataset.r,c=+el.dataset.c;if(isRim(r,c)){el.classList.add('opening');el.style.animationDelay=((r+c)%5)*70+'ms';for(let d=0;d<4;d++){const deb=document.createElement('span');deb.className='debris';deb.style.setProperty('--dx',((d-1.5)*16)+'px');deb.style.animationDelay=((r+c)%5)*70+d*60+'ms';el.appendChild(deb);} const piece=el.querySelector('.piece');if(piece){piece.classList.add('falling');if(piece.textContent===PIECES.k)piece.classList.add('king-falling');piece.style.animationDelay=((r*3+c)%7)*80+'ms';}}});
  playTrapdoorSound();
  setTimeout(()=>{animating=false;state=after;render();maybeEngine();},1650);
}
function doMove(m){ensureAudio();
  history.push({state:clone(state),text:moveText(m)});
  const before=state, after=applyMove(state,m);selected=null;legalCache=[];
  playMoveSound(m,after);
  if(!before.dropped&&after.dropped){const previewState=clone(before);previewState.full=11;const preview=applyMove(previewState,m,true);preview.dropped=false;animateTrapdoor(preview,after);return;}
  state=after;render();maybeEngine();
}
function maybeEngine(){
  if(state.over||$('#mode').value!=='engine'||state.turn===$('#side').value)return;
  thinking=true;render();const token=++engineToken;
  setTimeout(()=>{if(token!==engineToken)return;const m=engineMove();thinking=false;const note=document.querySelector('#engineNote');if(note&&lastEngineMs!==null)note.textContent=`엔진: 내장 JS 엔진 · 생각 시간 ${lastEngineMs}ms`;if(m)doMove(m);else render();},80);
}
function newGame(){const variant=document.querySelector('#variant')?.value||'trapdoor';state=initialState(variant);const titles={trapdoor:['Trap Door Chess','흑의 12번째 수가 끝나면 바깥 테두리 칸이 떨어집니다. 테두리 위 기물은 추락하고, 킹이 떨어지면 즉시 패배합니다.'],frog:['역개구리 체스','1·2랭크와 7·8랭크를 맞바꾼 배치입니다. 기물이 앞줄, 폰이 뒷줄에서 시작합니다. 캐슬링은 없습니다.'],'no-castling':['No Castling Chess','캐슬링이 금지된 체스입니다. 킹을 직접 걸어서 안전하게 만드세요.'],koth:['King of the Hill','킹을 중앙 네 칸(d4·e4·d5·e5) 중 하나에 먼저 도착시키면 승리합니다.'],'three-check':['3-Check Chess','상대에게 체크를 3번 걸면 승리합니다. 체크메이트도 승리입니다.']};document.querySelector('h1').textContent=titles[variant][0];document.querySelector('header p').textContent=titles[variant][1];history=[];selected=null;legalCache=[];thinking=false;engineToken++;flipped=$('#side').value==='b'&&$('#mode').value==='engine';render();maybeEngine();}
if(typeof document!=='undefined'){$('#newGame').onclick=newGame;
$('#mode').onchange=newGame;$('#side').onchange=newGame;const vs=document.querySelector('#variant');if(vs)vs.onchange=newGame;
$('#flip').onclick=()=>{flipped=!flipped;render();};
$('#undo').onclick=()=>{if(!history.length)return;engineToken++;thinking=false;const steps=$('#mode').value==='engine'&&history.length>=2?2:1;let last;for(let i=0;i<steps;i++)last=history.pop();state=last.state;selected=null;legalCache=[];render();};
const muteBtn=$('#mute');if(muteBtn)muteBtn.onclick=()=>{muted=!muted;muteBtn.setAttribute('aria-pressed',String(muted));muteBtn.textContent=muted?'소리 켜기':'소리 끄기';try{localStorage.setItem('cvl-muted',muted?'1':'0');}catch(e){}if(!muted)ensureAudio();};
document.addEventListener('pointerdown',ensureAudio,{once:true});
const vol=document.querySelector('#volume');try{const sv=localStorage.getItem('cvl-volume');if(sv!==null){volume=+sv/100;if(vol)vol.value=sv;} if(localStorage.getItem('cvl-muted')==='1'&&muteBtn)muteBtn.click();}catch(e){} if(vol)vol.oninput=()=>{volume=vol.value/100;if(masterGainNode)masterGainNode.gain.value=volume;try{localStorage.setItem('cvl-volume',vol.value);}catch(e){}};
newGame();}
if(typeof module!=='undefined')module.exports={initialState,legalMoves,applyMove,dropTrapdoor,isRim,playTrapdoorSound,playMoveSound,inCheck,evaluate,trapdoorRemain};
