document.addEventListener('DOMContentLoaded', () => {
    // ===== Canvas & context =====
    const canvas = document.getElementById("game");
    const ctx = canvas.getContext("2d");
  
    // ===== HUD / Overlay =====
    const scoreEl = document.getElementById("score");
    const bestEl  = document.getElementById("best");
    const btnSound = document.getElementById("btn-sound");
    const overlay = document.getElementById("overlay");
    const pStart = document.getElementById("panel-start");
    const pPause = document.getElementById("panel-pause");
    const pOver  = document.getElementById("panel-over");
    const btnPlay = document.getElementById("btn-play");
    const btnResume = document.getElementById("btn-resume");
    const btnRestart= document.getElementById("btn-restart");
    const finalScore= document.getElementById("final-score");
    const btnFlap = document.getElementById("btn-flap");
  
    let mode = "easy";
    document.querySelectorAll('input[name="mode"]').forEach(r=>r.addEventListener('change',()=>mode=r.value));
  
    // ===== Audio (no files) =====
    let audioOn = true;
    btnSound.addEventListener("click", () => {
      audioOn = !audioOn;
      btnSound.classList.toggle("active", audioOn);
    });
    let ACtx=null; try{ ACtx = window.AudioContext ? new AudioContext() : null; }catch{}
    function blip({f=600,t=0.08,type="square",v=0.06}={}) {
      if(!audioOn || !ACtx) return;
      try{
        const o=ACtx.createOscillator(), g=ACtx.createGain();
        o.type=type; o.frequency.setValueAtTime(f, ACtx.currentTime);
        g.gain.setValueAtTime(v, ACtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ACtx.currentTime + t);
        o.connect(g).connect(ACtx.destination); o.start(); o.stop(ACtx.currentTime + t);
      }catch{}
    }
  
    // ===== Sprites (SVG inline → Image) =====
    function svgImg(svg){const i=new Image(); i.src="data:image/svg+xml;utf8,"+encodeURIComponent(svg); return i;}
    const SPR = {
      bird: svgImg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'>
        <defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#fde047'/><stop offset='100%' stop-color='#f59e0b'/></linearGradient></defs>
        <ellipse cx='22' cy='24' rx='16' ry='12' fill='url(#g)'/>
        <circle cx='30' cy='20' r='3.2' fill='#0b1024'/>
        <path d='M36 24 l8 -3 l-8 -3 z' fill='#ef4444'/>
        <path d='M15 22 q-6 2 -8 8 q8 -2 12 -6' fill='#fcd34d'/>
      </svg>`),
      pipe: svgImg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 512'>
        <rect x='0' y='0' width='64' height='512' fill='#10b981'/>
        <rect x='-6' y='0' width='76' height='26' fill='#059669'/>
      </svg>`)
    };
  
    // ===== Persistent best =====
    const BEST_KEY="flappy.best.v1";
    let best=0; try{best=Number(localStorage.getItem(BEST_KEY)||0);}catch{}
    bestEl.textContent = best;
  
    // ===== Game state =====
    let bird;
    let pipes = [];            // <-- KHỞI TẠO THÀNH MẢNG RỖNG
    let score, running=false, paused=true, over=false;
    let gravity, jumpV, pipeGap, pipeDist, pipeSpeed, groundH=100;
    let last=0;
  
    // Particles & shake
    const feathers=[];
    let shakeT=0;
  
    // Helpers
    function rand(a,b){return Math.random()*(b-a)+a|0;}
    function clamp(v,a,b){return Math.max(a, Math.min(b,v));}
  
    // Difficulty presets
    function applyMode(){
      if(mode==="easy"){ gravity=0.35; jumpV=-7.2; pipeGap=180; pipeDist=220; pipeSpeed=2.4; }
      else if(mode==="normal"){ gravity=0.38; jumpV=-7.6; pipeGap=160; pipeDist=210; pipeSpeed=2.8; }
      else { gravity=0.4; jumpV=-8.2; pipeGap=140; pipeDist=200; pipeSpeed=3.2; }
    }
  
    // Reset
    function reset(){
      applyMode();
      bird = { x: canvas.width*0.28, y: canvas.height*0.45, vy:0, angle:0, alive:true };
      pipes = [];            // làm mới mảng ống
      score = 0; updateScore();
      running = true; paused = false; over=false;
      feathers.length=0; shakeT=0;
      let x = canvas.width + 120;
      for(let i=0;i<4;i++){
        pipes.push(makePipePair(x));
        x += pipeDist;
      }
    }
    function makePipePair(x){
      const cY = rand(180, canvas.height - groundH - 180);
      const gap = pipeGap;
      return { x, w:64, topH: cY - gap/2, bottomY: cY + gap/2, passed:false };
    }
    function updateScore(){ scoreEl.textContent = score; }
  
    // Input actions
    function flap(){
      if(over) return;
      if(paused){ hidePanels(); paused=false; }
      bird.vy = jumpV;
      blip({f:720,t:.06});
      for(let i=0;i<10;i++){
        feathers.push({
          x: bird.x, y: bird.y,
          vx:(Math.random()-0.5)*180, vy:(Math.random()-0.8)*180,
          life: 400 + Math.random()*200
        });
      }
    }
    window.addEventListener("keydown",e=>{
      const k=e.key.toLowerCase();
      if(k===" "||k==="spacebar"){ flap(); e.preventDefault(); }
      if(k==="r"){ showStart(false); startGame(); }
      if(k==="p"){ togglePause(); }
    });
    canvas.addEventListener("pointerdown", flap);
    btnFlap.addEventListener("click", flap);
  
    // Overlay buttons
    btnPlay.onclick = ()=>{ showStart(false); startGame(); };
    btnResume.onclick= ()=>{ hidePanels(); paused=false; };
    btnRestart.onclick= ()=>{ showStart(false); startGame(); };
  
    function togglePause(){
      if(!running||over) return;
      paused=!paused;
      if(paused) showPause(); else hidePanels();
    }
  
    // Overlay UI
    function showStart(show=true){ overlay.classList.toggle("hidden", !show); pStart.classList.toggle("hidden", !show); pPause.classList.add("hidden"); pOver.classList.add("hidden"); }
    function showPause(){ overlay.classList.remove("hidden"); pStart.classList.add("hidden"); pOver.classList.add("hidden"); pPause.classList.remove("hidden"); }
    function showOver(){ overlay.classList.remove("hidden"); pStart.classList.add("hidden"); pPause.classList.add("hidden"); pOver.classList.remove("hidden"); finalScore.textContent = score; }
    function hidePanels(){ overlay.classList.add("hidden"); }
  
    function startGame(){ reset(); }
  
    // ===== Main loop =====
    requestAnimationFrame(loop);
    function loop(ts){
      const dt = (ts - last) || 16; last = ts;
      if(running && !paused) step(dt);
      render(dt);
      requestAnimationFrame(loop);
    }
  
    function step(dt){
      // bird physics
      bird.vy += gravity * (dt/16);
      bird.y += bird.vy;
      bird.angle = clamp(bird.vy/10, -0.7, 1.0);
  
      // pipes move
      for(const p of pipes){ p.x -= pipeSpeed * (dt/16); }
  
      // spawn new pipe
      const lastPipe = pipes[pipes.length-1];
      if(lastPipe.x < canvas.width - pipeDist){
        pipes.push(makePipePair(lastPipe.x + pipeDist));
      }
      // remove offscreen
      if(pipes[0].x + pipes[0].w < -80) pipes.shift();
  
      // score pass
      for(const p of pipes){
        if(!p.passed && p.x + p.w < bird.x){
          p.passed = true;
          score += 1; updateScore();
          blip({f:520,type:"triangle"});
          if(score>best){ best=score; bestEl.textContent=best; try{localStorage.setItem(BEST_KEY,String(best));}catch{} }
        }
      }
  
      // collision
      const birdR = 18; // hit radius
      if(bird.y > canvas.height - groundH - birdR || bird.y < birdR){
        return die();
      }
      for(const p of pipes){
        if(Math.abs((bird.x) - (p.x + p.w/2)) < (birdR + p.w/2 - 8)){
          if(bird.y - birdR < p.topH || bird.y + birdR > p.bottomY){
            return die();
          }
        }
      }
    }
  
    function die(){
      if(over) return;
      over=true; paused=true; running=true;
      canvas.classList.add("shake"); setTimeout(()=>canvas.classList.remove("shake"), 360);
      blip({f:160,t:.25,type:"sawtooth",v:.08});
      showOver();
    }
  
    // ===== Render =====
    let bgX1=0, bgX2=0, groundX=0;
    function render(dt){
      // Sky overlay
      ctx.fillStyle="rgba(7,18,37,.35)";
      ctx.fillRect(0,0,canvas.width,canvas.height);
  
      // Parallax mountains
      bgX1 -= 0.2*(dt/16); bgX2 -= 0.5*(dt/16);
      drawHills(bgX1, 90, "#0a2345", 0.7);
      drawHills(bgX2, 60, "#0b2b59", 0.9);
  
      // Pipes (AN TOÀN: duyệt mảng có thể rỗng)
      for (const p of (pipes || [])) {
        drawPipe(p);
      }
  
      // Bird
      if (bird) drawBird(bird);
  
      // Feathers particles
      for(let i=feathers.length-1;i>=0;i--){
        const f=feathers[i]; f.life-=dt;
        if(f.life<=0){ feathers.splice(i,1); continue; }
        f.x += f.vx*(dt/1000); f.y += f.vy*(dt/1000);
        f.vy += gravity*18*(dt/1000);
        const a = Math.max(0, Math.min(1, f.life/500));
        ctx.fillStyle = `rgba(252,211,77,${a})`;
        ctx.beginPath(); ctx.arc(f.x,f.y,2,0,Math.PI*2); ctx.fill();
      }
  
      // Ground
      groundX -= 2.2*(dt/16);
      drawGround(groundX);
  
      // Score
      ctx.font="900 54px ui-sans-serif,system-ui";
      ctx.textAlign="center";
      ctx.fillStyle="rgba(255,255,255,.08)";
      ctx.fillText(score ?? 0, canvas.width/2, 110);
    }
  
    function drawHills(shift, amp, color, alpha){
      const groundH = 100;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, canvas.height - groundH - 120);
      for(let x=0;x<=canvas.width;x+=4){
        const y = Math.sin((x+shift)*0.01)*amp*0.2 + Math.cos((x+shift)*0.005)*amp*0.15;
        ctx.lineTo(x, canvas.height - groundH - 160 + y);
      }
      ctx.lineTo(canvas.width, canvas.height); ctx.lineTo(0, canvas.height); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  
    function drawGround(shift){
      const y0 = canvas.height - 100;
      ctx.fillStyle="#0b142a"; ctx.fillRect(0, y0, canvas.width, 100);
      ctx.fillStyle="#0d1b34";
      const w=40; let x=(shift%w);
      for(; x<canvas.width; x+=w){ ctx.fillRect(x, y0+60, 24, 6); }
      ctx.fillStyle="#16a34a"; ctx.fillRect(0, y0, canvas.width, 6);
      ctx.fillStyle="#22c55e"; ctx.fillRect(0, y0+6, canvas.width, 4);
    }
  
    function drawPipe(p){
      const img=SPR.pipe;
      // top
      ctx.save(); ctx.translate(p.x, p.topH);
      ctx.drawImage(img, 0, -p.topH, p.w, p.topH); ctx.restore();
      // bottom
      const bottomH = canvas.height - 100 - p.bottomY;
      ctx.save(); ctx.translate(p.x, p.bottomY);
      ctx.drawImage(img, 0, 0, p.w, bottomH); ctx.restore();
      // rim
      ctx.fillStyle="rgba(255,255,255,.05)";
      ctx.fillRect(p.x, p.bottomY-6, p.w, 6);
      ctx.fillRect(p.x, p.topH, p.w, 6);
    }
  
    function drawBird(b){
      const s = 44;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.shadowColor="rgba(255,255,255,.25)";
      ctx.shadowBlur=12;
      ctx.drawImage(SPR.bird, -s/2, -s/2, s, s);
      ctx.restore();
    }
  
    // Start screen
    showStart(true);
  });
  