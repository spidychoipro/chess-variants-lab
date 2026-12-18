'use strict';
const PIECES={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
const VALUES={p:100,n:320,b:330,r:500,q:900,k:20000};
const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
let state, history=[], selected=null, legalCache=[], flipped=false, thinking=false, lastMove=null, pendingPromo=null, muted=false, audioCtx=null;

function initialState(){
  const board=Array.from({length:8},()=>Array(8).fill(null));
  START.split('/').forEach((row,r)=>{let c=0;for(const ch of row){if(/\d/.test(ch))c+=+ch;else{board[r][c++]={type:ch.toLowerCase(),color:ch===ch.toUpperCase()?'w':'b'};}}});
  return {board,turn:'w',castling:{wK:true,wQ:true,bK:true,bQ:true},ep:null,half:0,full:1,dropped:false,over:false,winner:null,reason:''};
}
const inside=(r,c)=>r>=0&&r<8&&c>=0&&c<8;
const isRim=(r,c)=>r===0||r===7||c===0||c===7;
const aliveSquare=(s,r,c)=>inside(r,c)&&(!s.dropped||!isRim(r,c));
const clone=s=>JSON.parse(JSON.stringify(s));
const opp=c=>c==='w'?'b':'w';
const sqName=(r,c)=>'abcdefgh'[c]+(8-r);

function pseudoMoves(s,r,c,allowCastle=true){
  const p=s.board[r][c]; if(!p)return[];
  const moves=[]; const add=(tr,tc,extra={})=>{if(aliveSquare(s,tr,tc)){const t=s.board[tr][tc]; if(!t||t.color!==p.color)moves.push({from:[r,c],to:[tr,tc],piece:p.type,color:p.color,capture:t?t.type:null,...extra});}};
  if(p.type==='p'){
    const dir=p.color==='w'?-1:1, start=p.color==='w'?6:1, promoRank=s.dropped?(p.color==='w'?1:6):(p.color==='w'?0:7);
    const one=r+dir;
    if(aliveSquare(s,one,c)&&!s.board[one][c]){add(one,c,{promotion:one===promoRank?'q':null}); const two=r+2*dir; if(r===start&&!s.dropped&&!s.board[two][c])add(two,c,{double:true});}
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
  n.board[tr][tc]=m.promotion?{type:m.promotion,color:p.color}:p; n.board[fr][fc]=null;
  if(m.castle==='K'){n.board[fr][5]=n.board[fr][7];n.board[fr][7]=null;}
  if(m.castle==='Q'){n.board[fr][3]=n.board[fr][0];n.board[fr][0]=null;}
  if(p.type==='k'){if(p.color==='w'){n.castling.wK=n.castling.wQ=false;}else{n.castling.bK=n.castling.bQ=false;}}
  const rookRights={'7,0':'wQ','7,7':'wK','0,0':'bQ','0,7':'bK'};
  if(rookRights[fr+','+fc])n.castling[rookRights[fr+','+fc]]=false;
  if(rookRights[tr+','+tc])n.castling[rookRights[tr+','+tc]]=false;
  const wasBlack=p.color==='b';
  if(wasBlack)n.full++;
  n.turn=opp(p.color);
  if(wasBlack&&s.full===12&&!n.dropped)dropTrapdoor(n);
  if(!skipEnd)updateGameEnd(n);
  return n;
}
function dropTrapdoor(n){
  n.dropped=true; const fallen=[];
  for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(isRim(r,c)&&n.board[r][c]){fallen.push(n.board[r][c]);n.board[r][c]=null;}
  const wk=findKing(n,'w'),bk=findKing(n,'b');
  if(!wk||!bk){n.over=true;n.winner=!wk&&!bk?null:(!wk?'b':'w');n.reason=!wk&&!bk?'양쪽 킹이 모두 떨어져 무승부':((!wk?'백':'흑')+' 킹이 함정문으로 떨어졌습니다');}
  n.fallen=fallen;
}
function legalMoves(s,color=s.turn){
  const out=[];
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=s.board[r][c];if(p&&p.color===color)for(const m of pseudoMoves(s,r,c)){const n=applyMove({...clone(s),turn:color},m,true); if(findKing(n,color)&&!inCheck(n,color))out.push(m);}}
  return out;
}
function updateGameEnd(n){
  if(n.over)return;
  const moves=legalMoves(n,n.turn);
  if(moves.length===0){n.over=true;if(inCheck(n,n.turn)){n.winner=opp(n.turn);n.reason='체크메이트';}else{n.winner=null;n.reason='스테일메이트 무승부';}}
}
function moveText(m){if(m.castle)return m.castle==='K'?'O-O':'O-O-O';return (m.piece==='p'?'':m.piece.toUpperCase())+(m.capture?'x':'')+sqName(m.to[0],m.to[1])+(m.promotion?'='+m.promotion.toUpperCase():'');}

function evaluate(s){
  if(s.over)return s.winner==='w'?100000:s.winner==='b'?-100000:0;
  let score=0; const movesUntilDrop=s.dropped?99:Math.max(0,12-s.full);
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=s.board[r][c];if(!p)continue;let v=VALUES[p.type];
    const center=3.5-Math.abs(3.5-r)-Math.abs(3.5-c); v+=center*4;
    if(!s.dropped&&isRim(r,c))v-=movesUntilDrop<=2?VALUES[p.type]*0.85:movesUntilDrop<=5?VALUES[p.type]*0.35:20;
    score+=p.color==='w'?v:-v;}
  return score;
}
function search(s,depth,alpha,beta){
  if(depth===0||s.over)return evaluate(s);
  const moves=legalMoves(s).sort((a,b)=>(VALUES[b.capture]||0)-(VALUES[a.capture]||0));
  if(!moves.length)return evaluate(s);
  if(s.turn==='w'){let best=-Infinity;for(const m of moves){best=Math.max(best,search(applyMove(s,m),depth-1,alpha,beta));alpha=Math.max(alpha,best);if(beta<=alpha)break;}return best;}
  let best=Infinity;for(const m of moves){best=Math.min(best,search(applyMove(s,m),depth-1,alpha,beta));beta=Math.min(beta,best);if(beta<=alpha)break;}return best;
}
function engineMove(){
  const level=document.querySelector('#level').value;
  const cfg={easy:{depth:1,blunder:.65,pool:14,noise:90},medium:{depth:2,blunder:.18,pool:5,noise:25},hard:{depth:3,blunder:.04,pool:2,noise:6},master:{depth:3,blunder:0,pool:1,noise:0}}[level];
  const moves=legalMoves(state); if(!moves.length)return null;
  const scored=moves.map(m=>({m,score:search(applyMove(state,m),cfg.depth-1,-Infinity,Infinity)+(Math.random()*cfg.noise-cfg.noise/2)}));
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
    btn.className='square '+(((r+c)%2)?'dark':'light')+(isRim(r,c)&&!state.dropped?' rim':'')+(state.dropped&&isRim(r,c)?' fallen':'');
    if(selected&&selected[0]===r&&selected[1]===c)btn.classList.add('selected'); if(lastMove&&((lastMove.from[0]===r&&lastMove.from[1]===c)||(lastMove.to[0]===r&&lastMove.to[1]===c)))btn.classList.add('last'); if(p&&p.type==='k'&&inCheck(state,p.color))btn.classList.add('check');
    const lm=legalCache.find(m=>m.to[0]===r&&m.to[1]===c); if(lm)btn.classList.add(lm.capture?'capture':'legal');
    btn.textContent=state.dropped&&isRim(r,c)?'✕':p?PIECES[p.type]:'';
    if(p)btn.classList.add(p.color==='w'?'white-piece':'black-piece');
    btn.title=sqName(r,c); btn.onclick=()=>clickSquare(r,c); board.appendChild(btn);
  }
  const turnName=state.turn==='w'?'백':'흑';
  $('#status').textContent=state.over?(state.winner?`${state.winner==='w'?'백':'흑'} 승리 — ${state.reason}`:`무승부 — ${state.reason}`):`${turnName} 차례${inCheck(state,state.turn)?' · 체크!':''}${thinking?' · 엔진 생각 중…':''}`;
  const rounds=Math.max(0,13-state.full); const cd=$('#countdown'); cd.textContent=state.dropped?'🕳️ 함정문 열림 · 6×6 보드':rounds<=2?`⚠️ 위험! 흑 ${state.full}수 · 테두리에서 나가세요`:`함정문까지 ${rounds}라운드`; cd.className='countdown'+(state.dropped?' open':rounds<=2?' danger':''); const fallenEl=$('#fallen'); if(fallenEl)fallenEl.textContent=state.fallen&&state.fallen.length?'추락: '+state.fallen.map(p=>PIECES[p.type]).join(' '):'';
  $('#moves').innerHTML=history.map((h,i)=>i%2===0?`<li>${h.text}${history[i+1]?' '+history[i+1].text:''}</li>`:'').join('');
}
function humanTurn(){return $('#mode').value==='local'||state.turn===$('#side').value;}
function clickSquare(r,c){
  if(state.over||thinking||!humanTurn())return;
  const dest=legalCache.find(m=>m.to[0]===r&&m.to[1]===c);
  if(dest){if(dest.promotion&&humanTurn()){pendingPromo=dest;showPromo(dest.color);return;}doMove(dest);return;}
  const p=state.board[r][c];
  if(p&&p.color===state.turn){selected=[r,c];legalCache=legalMoves(state).filter(m=>m.from[0]===r&&m.from[1]===c);}else{selected=null;legalCache=[];}
  render();
}
function showPromo(color){const box=$('#promo'),choices=$('#promoChoices');choices.innerHTML='';['q','r','b','n'].forEach(t=>{const b=document.createElement('button');b.textContent=PIECES[t];b.className=color==='w'?'white-piece':'black-piece';b.onclick=()=>{box.classList.add('hidden');doMove({...pendingPromo,promotion:t});pendingPromo=null;};choices.appendChild(b);});box.classList.remove('hidden');}

function playTrapdoorSound(){
  if(muted||typeof window==='undefined')return;
  try{
    audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();
    const ctx=audioCtx, now=ctx.currentTime;
    if(ctx.state==='suspended')ctx.resume();
    // falling scream: sawtooth pitch drop with vibrato + bandpass, like "으아아악"
    const osc=ctx.createOscillator(), gain=ctx.createGain(), filter=ctx.createBiquadFilter();
    osc.type='sawtooth';
    osc.frequency.setValueAtTime(1150,now);
    osc.frequency.exponentialRampToValueAtTime(720,now+0.18);
    osc.frequency.exponentialRampToValueAtTime(180,now+0.95);
    const vib=ctx.createOscillator(), vibGain=ctx.createGain();
    vib.frequency.value=28; vibGain.gain.value=45; vib.connect(vibGain); vibGain.connect(osc.frequency);
    filter.type='bandpass'; filter.frequency.setValueAtTime(1400,now);
    filter.frequency.exponentialRampToValueAtTime(500,now+0.95); filter.Q.value=2.2;
    gain.gain.setValueAtTime(0.0001,now);
    gain.gain.exponentialRampToValueAtTime(0.22,now+0.07);
    gain.gain.setValueAtTime(0.22,now+0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001,now+1.0);
    osc.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    osc.start(now); vib.start(now); osc.stop(now+1.02); vib.stop(now+1.02);
    // thud at landing
    const t0=now+0.92, len=ctx.sampleRate*0.35, buf=ctx.createBuffer(1,len,ctx.sampleRate), d=buf.getChannelData(0);
    for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.4);
    const noise=ctx.createBufferSource(); noise.buffer=buf;
    const low=ctx.createBiquadFilter(); low.type='lowpass'; low.frequency.value=220;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(0.9,t0); ng.gain.exponentialRampToValueAtTime(0.001,t0+0.35);
    noise.connect(low); low.connect(ng); ng.connect(ctx.destination); noise.start(t0);
    const boom=ctx.createOscillator(), bg=ctx.createGain();
    boom.type='sine'; boom.frequency.setValueAtTime(110,t0); boom.frequency.exponentialRampToValueAtTime(42,t0+0.32);
    bg.gain.setValueAtTime(0.55,t0); bg.gain.exponentialRampToValueAtTime(0.001,t0+0.34);
    boom.connect(bg); bg.connect(ctx.destination); boom.start(t0); boom.stop(t0+0.36);
  }catch(e){}
}

function doMove(m){lastMove=m; const wasDropped=state.dropped;
  history.push({state:clone(state),text:moveText(m)});
  state=applyMove(state,m);selected=null;legalCache=[];if(!wasDropped&&state.dropped)playTrapdoorSound();render();maybeEngine();
}
function maybeEngine(){
  if(state.over||$('#mode').value!=='engine'||state.turn===$('#side').value)return;
  thinking=true;render();
  setTimeout(()=>{const m=engineMove();thinking=false;if(m)doMove(m);else render();},80);
}
function newGame(){state=initialState();history=[];selected=null;legalCache=[];thinking=false;lastMove=null;pendingPromo=null;flipped=$('#side').value==='b'&&$('#mode').value==='engine';render();maybeEngine();}
if(typeof document!=='undefined'){$('#newGame').onclick=newGame;
$('#mode').onchange=newGame;$('#side').onchange=newGame;
const muteBtn=$('#mute'); if(muteBtn)muteBtn.onclick=()=>{muted=!muted;muteBtn.textContent=muted?'🔇 소리 끔':'🔊 소리 켬';};
$('#flip').onclick=()=>{flipped=!flipped;render();};
$('#undo').onclick=()=>{if(thinking||!history.length)return;const steps=$('#mode').value==='engine'&&history.length>=2?2:1;let last;for(let i=0;i<steps;i++)last=history.pop();state=last.state;selected=null;legalCache=[];lastMove=null;render();};
newGame();}
if(typeof module!=='undefined')module.exports={initialState,legalMoves,applyMove,dropTrapdoor,isRim};
