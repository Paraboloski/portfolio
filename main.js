/* ═══════════════════════════════════════════════════════════
   PARABOLOSKI — PORTFOLIO JAVASCRIPT
   Quest for the Code | main.js
   Richiede che portfolio-config.js venga caricato PRIMA di questo file.

   GUIDA RAPIDA
   - Dati testuali e liste: modifica portfolio-config.js.
   - Card statiche della mappa: modifica index.html > MAPPA MONDO.
   - Contenuto aperto da ogni card: modifica i renderX() nella sezione RENDERER DELLE SEZIONI.
   - Ordine delle sezioni: aggiorna ZONE_ORDER, ZONE_NAMES, funzioni render e la navigazione in index.html.

   SORGENTI DATI DINAMICHE:
   ✅ GitHub  → api.github.com  (pubblico, nessuna chiave richiesta)
═══════════════════════════════════════════════════════════ */

/* ══════════════════════════════════════════
   CACHE DATI LIVE  (caricati una sola volta per sessione)
   Qui vengono salvati i dati dinamici GitHub per evitare caricamenti ripetuti.
   Se aggiungi altre sorgenti dinamiche, aggiungi una chiave qui e una funzione di caricamento dedicata.
══════════════════════════════════════════ */
const LIVE = {
  github: null,   // Oggetto normalizzato: { repos, followers, following, bio, repoList[] }.
  loading: { github: false }
};

/* ══════════════════════════════════════════
   API GITHUB  — api.github.com (non richiede autenticazione)
   Recupera follower, numero repository e lista dei repository pubblici.
   Usa l'URL in portfolio-config.js > contact.github per capire quale profilo caricare.
   Per cambiare quanti repo mostrare, modifica buildRepoCards().
══════════════════════════════════════════ */
async function fetchGitHub() {
  if (LIVE.github || LIVE.loading.github) return;
  LIVE.loading.github = true;

  const username = PORTFOLIO_CONFIG.contact.github.split('/').filter(Boolean).pop();

  try {
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`),
      fetch(`https://api.github.com/users/${username}/repos?per_page=100&sort=updated`)
    ]);

    const userData = await userRes.json();
    const reposData = await reposRes.json();

    LIVE.github = {
      followers: userData.followers ?? '—',
      following: userData.following ?? '—',
      repos: userData.public_repos ?? '—',
      bio: userData.bio ?? '',
      repoList: Array.isArray(reposData)
        ? reposData.map(r => ({
          name: r.name,
          description: r.description || 'No description provided.',
          stars: r.stargazers_count,
          forks: r.forks_count,
          language: r.language || null,
          url: r.html_url,
          updated: new Date(r.updated_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
        })).sort((a, b) => b.stars - a.stars)
        : []
    };
    console.log('✅ GitHub loaded:', LIVE.github.repos, 'repos,', LIVE.github.followers, 'followers');
  } catch (err) {
    console.warn('⚠️ GitHub API failed:', err);
    LIVE.github = { followers: '—', following: '—', repos: '—', bio: '', repoList: [] };
  }

  LIVE.loading.github = false;
}

/* ══════════════════════════════════════════
   PRECARICAMENTO — parte subito al caricamento della pagina
   I dati sono gia pronti quando l'utente apre una sezione.
   Aggiungi qui eventuali caricamenti dinamici che vuoi far partire appena si apre la pagina.
══════════════════════════════════════════ */
fetchGitHub();

/* ══════════════════════════════════════════
   HELPER DI ATTESA
   Controlla ogni 250ms se i dati dinamici sono arrivati,
   poi esegue la callback ricevuta per aggiornare il DOM.
   Usalo quando una funzione render deve mostrare subito un indicatore di caricamento e aggiornarsi dopo il caricamento.
══════════════════════════════════════════ */
function retryWhenReady(key, callback, maxAttempts = 30) {
  let attempts = 0;
  const poll = setInterval(() => {
    attempts++;
    if (LIVE[key]) { clearInterval(poll); callback(LIVE[key]); return; }
    if (attempts >= maxAttempts) { clearInterval(poll); }
  }, 250);
}

/* ══════════════════════════════════════════
   INDICATORE DI CARICAMENTO
   HTML riutilizzabile per stati di caricamento dentro i pannelli.
   Per cambiare testo passa spinner('TESTO'); per cambiare stile modifica questa stringa o styles.css.
══════════════════════════════════════════ */
function spinner(msg) {
  return `<div style="text-align:center; padding:36px; font-family:'Press Start 2P',monospace;
    font-size:9px; color:var(--dim); animation:blink 1s step-end infinite;">${msg || 'LOADING...'}</div>`;
}

/* ══════════════════════════════════════════
   SFONDO STELLATO
   Gestisce il canvas #stars in index.html.
   Per piu/meno stelle modifica il numero nel ciclo di initStars().
══════════════════════════════════════════ */

/* ══════════════════════════════════════════════════════════════
   MOTORE AUDIO — Web Audio API (nessun file esterno)
   Genera tutti i suoni via codice, senza download aggiuntivi.
   I pulsanti audio sono in index.html > HUD SUPERIORE.
   Per cambiare volume usa AUDIO.musicGain / AUDIO.sfxGain in getAudioCtx().
══════════════════════════════════════════════════════════════ */

const AUDIO = {
  ctx: null,
  musicOn: true,
  sfxOn: true,
  musicNode: null,   // Sorgente della musica di sottofondo attualmente in riproduzione.
  musicGain: null,
  sfxGain: null,
  started: false,
};

function getAudioCtx() {
  if (!AUDIO.ctx) {
    AUDIO.ctx = new (window.AudioContext || window.webkitAudioContext)();
    AUDIO.musicGain = AUDIO.ctx.createGain();
    AUDIO.sfxGain = AUDIO.ctx.createGain();
    AUDIO.musicGain.gain.value = 0.18;
    AUDIO.sfxGain.gain.value = 0.5;
    AUDIO.musicGain.connect(AUDIO.ctx.destination);
    AUDIO.sfxGain.connect(AUDIO.ctx.destination);
  }
  return AUDIO.ctx;
}

/* ── MUSICA DI SOTTOFONDO ─────────────────────────────────────────
   Atmosfera RPG ambientale con pad profondi e arpeggio lento.
   Entra ed esce gradualmente quando viene attivata/disattivata.
──────────────────────────────────────────────────────────────*/
function startBGM() {
  if (!AUDIO.musicOn) return;
  const ctx = getAudioCtx();
  if (AUDIO.musicNode) return;

  // Accordo ambientale di pad: Cm, cioe C3 Eb3 G3 Bb3.
  const padNotes = [130.8, 155.6, 196.0, 233.1];

  // Melodia di arpeggio lenta sopra il pad, con atmosfera pentatonica minore.
  const arp = [
    196.0, 233.1, 261.6, 311.1,
    261.6, 233.1, 196.0, 174.6,
    174.6, 196.0, 233.1, 261.6,
    233.1, 196.0, 174.6, 130.8,
  ];
  const arpBeat = 60 / 72; // 72 BPM, piu lento e atmosferico.
  let t = ctx.currentTime + 0.2;

  // Oscillatori del pad sostenuto: restano attivi e sfumano in ingresso tramite guadagno.
  padNotes.forEach(freq => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    // Leggera scordatura per dare piu calore al suono.
    osc.detune.value = (Math.random() - 0.5) * 8;
    // Tremolo LFO: oscillazione molto lenta.
    lfo.type = 'sine';
    lfo.frequency.value = 0.25;
    lfoG.gain.value = 0.04;
    lfo.connect(lfoG);
    lfoG.connect(gain.gain);
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.07, ctx.currentTime + 2.5); // Sfumatura in ingresso.
    osc.connect(gain);
    gain.connect(AUDIO.musicGain);
    lfo.start();
    osc.start();
    // Conserva i riferimenti per poter fermare gli oscillatori piu tardi.
    AUDIO.padOscs = AUDIO.padOscs || [];
    AUDIO.padOscs.push({ osc, gain, lfo });
  });

  // Ciclo dell'arpeggio.
  function scheduleArp() {
    arp.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * arpBeat);
      gain.gain.setValueAtTime(0, t + i * arpBeat);
      gain.gain.linearRampToValueAtTime(0.18, t + i * arpBeat + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * arpBeat + arpBeat * 0.9);
      osc.connect(gain);
      gain.connect(AUDIO.musicGain);
      osc.start(t + i * arpBeat);
      osc.stop(t + i * arpBeat + arpBeat);
    });
    const total = arp.length * arpBeat;
    AUDIO.musicNode = setTimeout(() => {
      t = ctx.currentTime + 0.05;
      if (AUDIO.musicOn) scheduleArp();
      else AUDIO.musicNode = null;
    }, (total - 0.3) * 1000);
  }
  scheduleArp();
}

function stopBGM() {
  // Abbassa subito i pad in modo graduale.
  if (AUDIO.padOscs && AUDIO.padOscs.length) {
    const ctx = getAudioCtx();
    AUDIO.padOscs.forEach(({ osc, gain, lfo }) => {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
      setTimeout(() => { try { osc.stop(); lfo.stop(); } catch (e) { } }, 500);
    });
    AUDIO.padOscs = [];
  }
  if (AUDIO.musicNode) {
    clearTimeout(AUDIO.musicNode);
    AUDIO.musicNode = null;
  }
}

/* ── EFFETTI SONORI ────────────────────────────────────────────*/

function playClick() {
  if (!AUDIO.sfxOn) return;
  const ctx = getAudioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(880, ctx.currentTime);
  osc.frequency.linearRampToValueAtTime(440, ctx.currentTime + 0.06);
  gain.gain.setValueAtTime(0.6, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.08);
  osc.connect(gain);
  gain.connect(AUDIO.sfxGain);
  osc.start();
  osc.stop(ctx.currentTime + 0.1);
}

function playZoneEnter() {
  if (!AUDIO.sfxOn) return;
  const ctx = getAudioCtx();
  const notes = [523.3, 659.3, 783.9];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.08);
    gain.gain.setValueAtTime(0, ctx.currentTime + i * 0.08);
    gain.gain.linearRampToValueAtTime(0.4, ctx.currentTime + i * 0.08 + 0.01);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + i * 0.08 + 0.15);
    osc.connect(gain);
    gain.connect(AUDIO.sfxGain);
    osc.start(ctx.currentTime + i * 0.08);
    osc.stop(ctx.currentTime + i * 0.08 + 0.2);
  });
}

function playXPGain() {
  if (!AUDIO.sfxOn) return;
  const ctx = getAudioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(440, ctx.currentTime);
  osc.frequency.linearRampToValueAtTime(880, ctx.currentTime + 0.15);
  gain.gain.setValueAtTime(0.3, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.2);
  osc.connect(gain);
  gain.connect(AUDIO.sfxGain);
  osc.start();
  osc.stop(ctx.currentTime + 0.25);
}

function playPressStart() {
  if (!AUDIO.sfxOn) return;
  const ctx = getAudioCtx();
  const notes = [261.6, 329.6, 392.0, 523.3, 392.0, 523.3, 659.3, 784.0];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = i % 2 === 0 ? 'square' : 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.07);
    gain.gain.setValueAtTime(0, ctx.currentTime + i * 0.07);
    gain.gain.linearRampToValueAtTime(0.4, ctx.currentTime + i * 0.07 + 0.01);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + i * 0.07 + 0.12);
    osc.connect(gain);
    gain.connect(AUDIO.sfxGain);
    osc.start(ctx.currentTime + i * 0.07);
    osc.stop(ctx.currentTime + i * 0.07 + 0.15);
  });
}

function playBackToMap() {
  if (!AUDIO.sfxOn) return;
  const ctx = getAudioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(523.3, ctx.currentTime);
  osc.frequency.linearRampToValueAtTime(261.6, ctx.currentTime + 0.15);
  gain.gain.setValueAtTime(0.35, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.2);
  osc.connect(gain);
  gain.connect(AUDIO.sfxGain);
  osc.start();
  osc.stop(ctx.currentTime + 0.25);
}

/* ── CONTROLLI DI ATTIVAZIONE AUDIO ──────────────────────────────────────────*/
function toggleMusic() {
  AUDIO.musicOn = !AUDIO.musicOn;
  const btn = document.getElementById('btn-music');
  if (AUDIO.musicOn) {
    btn.classList.add('active');
    btn.querySelector('.audio-icon').textContent = '♪';
    btn.querySelector('.audio-label').textContent = 'ANTHEM';
    startBGM();
  } else {
    btn.classList.remove('active');
    btn.querySelector('.audio-icon').textContent = '—';
    btn.querySelector('.audio-label').textContent = 'ANTHEM';
    stopBGM(); // Sfuma in uscita tramite la rampa del guadagno.
  }
  playClick();
}

function toggleSFX() {
  AUDIO.sfxOn = !AUDIO.sfxOn;
  const btn = document.getElementById('btn-sfx');
  if (AUDIO.sfxOn) {
    btn.classList.add('active');
    btn.querySelector('.audio-icon').textContent = '▶';
    btn.querySelector('.audio-label').textContent = 'SPELL';
    playClick(); // Conferma sonora quando gli effetti vengono riattivati.
  } else {
    btn.classList.remove('active');
    btn.querySelector('.audio-icon').textContent = '—';
    btn.querySelector('.audio-label').textContent = 'SPELL';
  }
}

/* ── AVVIO AUDIO: parte alla prima interazione dell'utente ─────────────*/
function initAudio() {
  if (AUDIO.started) return;
  AUDIO.started = true;
  getAudioCtx();
  if (AUDIO.ctx.state === 'suspended') AUDIO.ctx.resume();
  startBGM();
}

document.addEventListener('click', initAudio, { once: true });
document.addEventListener('keydown', initAudio, { once: true });

const canvas = document.getElementById('stars');
const ctx = canvas.getContext('2d');
let stars = [];

function initStars() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  stars = [];
  for (let i = 0; i < 180; i++) {
    stars.push({ x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: Math.random() * 1.5, opacity: Math.random() });
  }
}

function drawStars() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  stars.forEach(s => {
    s.opacity += (Math.random() - 0.5) * 0.05;
    s.opacity = Math.max(0.1, Math.min(1, s.opacity));
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(200,220,255,${s.opacity})`;
    ctx.fill();
  });
  requestAnimationFrame(drawStars);
}

window.addEventListener('resize', initStars);
initStars();
drawStars();

/* ══════════════════════════════════════════
   AVVIO — Popola la pagina dalla config al caricamento
   Riempie title screen, HUD e titolo browser usando portfolio-config.js > profile.
   Se aggiungi nuovi placeholder statici in index.html, valorizzali qui.
══════════════════════════════════════════ */
function bootFromConfig() {
  const p = PORTFOLIO_CONFIG.profile;
  const yr = new Date().getFullYear();

  document.getElementById('t-name').textContent = `⚔ ${p.name} ⚔`;
  document.getElementById('t-avatar').textContent = p.avatar;
  document.getElementById('t-role').textContent = `${p.title} • ${p.company}`;
  document.getElementById('t-tagline').textContent = p.tagline;
  document.getElementById('t-copy').textContent = `© ${yr} ${p.name} — ALL RIGHTS RESERVED`;
  document.getElementById('hud-name').textContent = `${p.avatar} ${p.name.split(' ')[0].toUpperCase()}`;
  document.getElementById('hud-level').textContent = p.level;
  document.title = `${p.name} | Quest for the Code`;
  updateXPBar();

}

/* ══════════════════════════════════════════
   STATO DEL GIOCO
   Stato leggero del "gioco": XP e animazione quando si apre una sezione.
   Per cambiare incremento XP modifica XP_GAIN_PER_ZONE.
══════════════════════════════════════════ */
const XP_START = 20;
const XP_GAIN_PER_ZONE = 12;
let xpLevel = XP_START;
let hasCelebratedMaxXP = false;

function updateXPBar() {
  const bar = document.getElementById('xp-bar');
  if (!bar) return;
  bar.style.width = xpLevel + '%';
  bar.classList.remove('xp-pulse');
  void bar.offsetWidth;
  bar.classList.add('xp-pulse');
}

function showXPFloater(text, isMax = false) {
  const bar = document.getElementById('xp-bar');
  if (!bar) return;
  const rect = bar.getBoundingClientRect();
  const floater = document.createElement('div');
  floater.className = isMax ? 'xp-float xp-float-max' : 'xp-float';
  floater.textContent = text;
  floater.style.left = (rect.left + rect.width / 2) + 'px';
  floater.style.top = (rect.bottom + 10) + 'px';
  document.body.appendChild(floater);
  setTimeout(() => floater.remove(), 1200);
}

function celebrateMaxXP() {
  if (hasCelebratedMaxXP) return;
  hasCelebratedMaxXP = true;

  showDialog('XP MAX', 'message.');

  const colors = ['var(--gold)', 'var(--green)', 'var(--border)', 'var(--purple)', 'var(--accent)', 'var(--xp-blue)'];
  const bursts = [
    { x: 18, y: 24 }, { x: 50, y: 18 }, { x: 82, y: 24 },
    { x: 32, y: 42 }, { x: 68, y: 42 }
  ];

  bursts.forEach((burst, burstIndex) => {
    for (let i = 0; i < 18; i++) {
      const particle = document.createElement('div');
      const angle = (Math.PI * 2 * i) / 18;
      const distance = 70 + Math.random() * 85;
      particle.className = 'xp-firework';
      particle.style.left = burst.x + 'vw';
      particle.style.top = burst.y + 'vh';
      const color = colors[(i + burstIndex) % colors.length];
      particle.style.background = color;
      particle.style.color = color;
      particle.style.setProperty('--tx', Math.cos(angle) * distance + 'px');
      particle.style.setProperty('--ty', Math.sin(angle) * distance + 'px');
      particle.style.animationDelay = (burstIndex * 0.12) + 's';
      document.body.appendChild(particle);
      setTimeout(() => particle.remove(), 1700);
    }
  });
}

function awardZoneXP() {
  if (xpLevel >= 100) {
    showXPFloater('XP MAX', true);
    celebrateMaxXP();
    return;
  }

  xpLevel = Math.min(100, xpLevel + XP_GAIN_PER_ZONE);
  updateXPBar();
  playXPGain();
  showXPFloater(xpLevel >= 100 ? 'XP MAX' : `+${XP_GAIN_PER_ZONE} XP`, xpLevel >= 100);
  if (xpLevel >= 100) celebrateMaxXP();
}
function gainXP() {
  awardZoneXP();
}

/* ══════════════════════════════════════════
   NAVIGAZIONE TRA SCHERMATE
   startGame(), backToMap() e updateBottomNav() gestiscono il passaggio tra schermate.
   Se aggiungi una zona, aggiungi la chiave anche nell'array order di updateBottomNav().
══════════════════════════════════════════ */
function startGame() {
  playPressStart();
  document.getElementById('title-screen').classList.remove('active');
  document.getElementById('hud').classList.add('visible');
  document.getElementById('bottom-nav').classList.add('visible');
  document.getElementById('world-screen').classList.add('active');
  updateBottomNav('map');

  const p = PORTFOLIO_CONFIG.profile;
  setTimeout(() => {
    showDialog('SYSTEM', `Welcome, adventurer! You have entered the realm of ${p.name} — ${p.title} & Code Architect. Explore each zone to uncover the epic journey. Every zone visited grants XP; when the bar is full, you will see XP MAX!`);
  }, 600);
}

function backToMap() {
  playBackToMap();
  document.getElementById('panel-screen').classList.remove('active');
  document.getElementById('world-screen').classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  updateBottomNav('map');
}

function updateBottomNav(zone) {
  const order = ['map', 'about', 'skills', 'experience', 'projects', 'education', 'achievements', 'contact'];
  document.querySelectorAll('.bnav-btn').forEach(b => b.classList.remove('active'));
  const idx = order.indexOf(zone);
  const btns = document.querySelectorAll('.bnav-btn');
  if (btns[idx]) btns[idx].classList.add('active');
}

/* ══════════════════════════════════════════
   DIALOGO
   showDialog(name, text) mostra messaggi nel box #dialog-box di index.html.
   Utile per onboarding, errori del form e feedback azioni.
══════════════════════════════════════════ */
function showDialog(name, text) {
  document.getElementById('dialog-name').textContent = name;
  document.getElementById('dialog-text').textContent = text;
  document.getElementById('dialog-box').classList.add('visible');
}
function closeDialog() {
  document.getElementById('dialog-box').classList.remove('visible');
}

/* ══════════════════════════════════════════
   SISTEMA DELLE SEZIONI
   ZONE_ORDER decide ordine, pulsanti PREV/NEXT e active state.
   ZONE_NAMES decide il percorso mostrato nel pannello.
   Per aggiungere una zona: card in index.html, chiave qui, nome qui, funzione render in showZone().
══════════════════════════════════════════ */
const ZONE_ORDER = ['about', 'skills', 'experience', 'projects', 'education', 'achievements', 'contact'];

const ZONE_NAMES = {
  about: '👤 CHARACTER',
  skills: '⚡ SKILLS FORGE',
  experience: '💼 BATTLE LOG',
  projects: '🏗 ARTIFACT HALL',
  education: '🎓 ACADEMY',
  achievements: '🏆 TROPHY VAULT',
  contact: '📡 SIGNAL TOWER'
};

function showZone(zone) {
  playZoneEnter();
  document.getElementById('world-screen').classList.remove('active');
  document.getElementById('panel-screen').classList.add('active');
  document.getElementById('panel-screen').scrollTop = 0;
  updateBottomNav(zone);
  awardZoneXP();

  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const btns = document.querySelectorAll('.nav-btn');
  const idx = ZONE_ORDER.indexOf(zone);
  if (btns[idx]) btns[idx].classList.add('active');

  const content = document.getElementById('panel-content');
  content.innerHTML = '';

  // Barra comune a tutte le sezioni: torna alla mappa + navigazione PREV/NEXT.
  // I pulsanti PREV/NEXT leggono ZONE_ORDER, quindi cambiano automaticamente se riordini l'array.
  const zIdx = ZONE_ORDER.indexOf(zone);
  const backBar = document.createElement('div');
  backBar.className = 'back-bar';
  backBar.innerHTML = `
    <button class="back-btn" onclick="backToMap()">◀ BACK TO MAP</button>
    <div class="zone-breadcrumb">WORLD MAP → <span>${ZONE_NAMES[zone] || zone.toUpperCase()}</span></div>
    <div style="margin-left:auto; display:flex; gap:7px;">
      ${zIdx > 0 ? `<button class="back-btn" style="border-color:var(--dim);color:var(--dim);" onclick="showZone('${ZONE_ORDER[zIdx - 1]}')">◀ PREV</button>` : ''}
      ${zIdx < ZONE_ORDER.length - 1 ? `<button class="back-btn" style="border-color:var(--green);color:var(--green);" onclick="showZone('${ZONE_ORDER[zIdx + 1]}')">NEXT ▶</button>` : ''}
    </div>
  `;
  content.appendChild(backBar);

  const inner = document.createElement('div');
  content.appendChild(inner);

  const renderers = {
    // Mappa chiave-zona -> funzione di renderizzazione.
    // Il nome deve combaciare con showZone('...') usato in index.html.
    about: renderAbout,
    skills: renderSkills,
    experience: renderExperience,
    projects: renderProjects,
    education: renderEducation,
    achievements: renderAchievements,
    contact: renderContact,
  };
  if (renderers[zone]) renderers[zone](inner);

  if (zone === 'skills') {
    setTimeout(() => {
      document.querySelectorAll('.skill-fill').forEach(el => {
        el.style.width = el.dataset.pct + '%';
      });
    }, 100);
  }
}

/* ══════════════════════════════════════════
   RENDERER DELLE SEZIONI
   Ogni funzione renderX(el) costruisce il contenuto della sezione dentro #panel-content.
   Di solito i dati arrivano da portfolio-config.js; qui resta la struttura HTML e la logica live.
══════════════════════════════════════════ */

/* ── PROFILO PERSONALE ───────────
   Dati principali da modificare: portfolio-config.js > profile.
   Statistiche GitHub dinamiche: fetchGitHub() + retryWhenReady('github', ...).
───────────────────────────────────────── */
function renderAbout(el) {
  const p = PORTFOLIO_CONFIG.profile;
  const gh = LIVE.github;

  el.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">👤</span>
      <div class="panel-title">CHARACTER PROFILE</div>
    </div>
    <div style="display:flex; gap:22px; flex-wrap:wrap; margin-bottom:22px;">
      <div style="font-size:88px; filter:drop-shadow(0 0 20px var(--purple)); flex-shrink:0;">${p.avatar}</div>
      <div style="flex:1; min-width:200px;">
        <div style="font-family:'Orbitron',monospace; font-size:20px; color:var(--gold); margin-bottom:5px;">${p.name}</div>
        <div style="font-size:15px; color:var(--border); margin-bottom:14px;">${p.title} @ ${p.company}</div>
        <div style="font-size:15px; color:var(--text); line-height:1.8;">${p.bio}</div>
      </div>
    </div>
    <div class="stat-grid">
      <div class="stat-box"><div class="stat-label">CLASS</div><div class="stat-value highlight">${p.title}</div></div>
      <div class="stat-box"><div class="stat-label">GUILD</div><div class="stat-value">${p.company}</div></div>
      <div class="stat-box"><div class="stat-label">REALM</div><div class="stat-value">${p.location}</div></div>
      <div class="stat-box"><div class="stat-label">POWER LEVEL</div><div class="stat-value highlight">${p.level} 🔥</div></div>
      <div class="stat-box">
        <div class="stat-label">🐙 GITHUB REPOS <span style="color:var(--green); font-size:10px;">LIVE</span></div>
        <div class="stat-value highlight" id="ab-repos">${gh ? gh.repos : spinner('...')}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">🐙 GH FOLLOWERS <span style="color:var(--green); font-size:10px;">LIVE</span></div>
        <div class="stat-value highlight" id="ab-followers">${gh ? gh.followers : spinner('...')}</div>
      </div>
    </div>
    <div class="section-label">HERO'S CREED</div>
    <div style="border-left:3px solid var(--purple); padding-left:14px; font-size:16px; color:var(--dim); line-height:1.8; font-style:italic;">
      "${p.creed}"
    </div>
  `;

  if (!gh) {
    retryWhenReady('github', (g) => {
      const r = document.getElementById('ab-repos');
      const f = document.getElementById('ab-followers');
      if (r) r.textContent = g.repos;
      if (f) f.textContent = g.followers;
    });
  }
}

/* ── COMPETENZE ───────────────
   Modifica barre percentuali in portfolio-config.js > skills.
   Modifica tag tecnici in portfolio-config.js > techTags.
───────────────────────────────────────── */
function renderSkills(el) {
  const skills = PORTFOLIO_CONFIG.skills;
  const tags = PORTFOLIO_CONFIG.techTags;
  el.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">⚡</span>
      <div class="panel-title">SKILLS FORGE</div>
    </div>
    <div class="section-label">MASTERED ABILITIES</div>
    ${skills.map(s => `
      <div class="skill-row">
        <span class="skill-name">${s.name}</span>
        <div class="skill-bar"><div class="skill-fill" data-pct="${s.pct}" style="width:0%"></div></div>
        <span class="skill-pct">${s.pct}%</span>
      </div>
    `).join('')}
    <div class="section-label" style="margin-top:26px;">ARSENAL</div>
    <div style="display:flex; flex-wrap:wrap; gap:8px;">
      ${tags.map(t => `<div class="tag" style="font-size:14px; border-color:var(--border); color:var(--border);">${t}</div>`).join('')}
    </div>
  `;
}

/* ── ESPERIENZA ─────────────
   Modifica esperienze in portfolio-config.js > experience.
   Ogni elemento supporta icon, title, company, date e desc.
───────────────────────────────────────── */
function renderExperience(el) {
  const exp = PORTFOLIO_CONFIG.experience;
  el.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">💼</span>
      <div class="panel-title">BATTLE LOG</div>
    </div>
    <div class="section-label">PROFESSIONAL CAMPAIGNS</div>
    ${exp.map(e => `
      <div class="timeline-item">
        <div class="timeline-dot">${e.icon}</div>
        <div class="timeline-body">
          <div class="timeline-title">${e.title}</div>
          <div class="timeline-company">🏰 ${e.company}</div>
          <div class="timeline-date">📅 ${e.date}</div>
          <div class="timeline-desc">${e.desc}</div>
        </div>
      </div>
    `).join('')}
  `;
}

/* ── PROGETTI ────────────
   Progetti manuali: portfolio-config.js > projects.
   Repository dinamici: fetchGitHub() e buildRepoCards().
   Per cambiare limite repo modifica repos.slice(0, 12) in buildRepoCards().
───────────────────────────────────────── */
function renderProjects(el) {
  const projects = PORTFOLIO_CONFIG.projects;
  const gh = LIVE.github;

  el.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">🏗</span>
      <div class="panel-title">ARTIFACT HALL</div>
    </div>
    <div class="section-label">LEGENDARY CREATIONS</div>
    ${projects.map(p => `
      <div class="project-card" ${p.link ? `onclick="window.open('${p.link}','_blank')" style="cursor:pointer;"` : ''}>
        <div class="project-name">${p.name}${p.link ? ' <span style="font-size:11px;color:var(--dim);">↗</span>' : ''}</div>
        <div style="font-size:15px; color:var(--text); line-height:1.6;">${p.desc}</div>
        <div class="project-tags">${p.tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>
      </div>
    `).join('')}

    <div class="section-label" style="margin-top:26px;">
      🐙 GITHUB REPOSITORIES
      <span style="color:var(--green); font-size:10px; margin-left:6px;">⚡ LIVE</span>
      <span id="gh-meta" style="font-size:12px; color:var(--dim); margin-left:6px;">
        ${gh ? `${gh.repos} repos · ${gh.followers} followers` : '⏳ fetching...'}
      </span>
    </div>
    <div id="gh-repo-list">
      ${gh ? buildRepoCards(gh.repoList) : spinner('FETCHING GITHUB REPOS...')}
    </div>
  `;

  if (!gh) {
    retryWhenReady('github', (g) => {
      const list = document.getElementById('gh-repo-list');
      const meta = document.getElementById('gh-meta');
      if (list) list.innerHTML = buildRepoCards(g.repoList);
      if (meta) meta.textContent = `${g.repos} repos · ${g.followers} followers`;
    });
  }
}

function buildRepoCards(repos) {
  // Trasforma i dati GitHub normalizzati in schede cliccabili.
  // Se vuoi mostrare piu/meno repo, cambia il valore di slice().
  if (!repos || repos.length === 0) return `<div style="color:var(--dim);font-size:15px;padding:12px;">No public repos found.</div>`;
  return repos.slice(0, 12).map(r => `
    <div class="project-card" onclick="window.open('${r.url}','_blank')" style="cursor:pointer; margin-bottom:10px;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
        <div class="project-name" style="font-size:13px;">🐙 ${r.name} <span style="font-size:11px;color:var(--dim);">↗</span></div>
        <div style="display:flex; gap:12px; font-size:13px; color:var(--dim); flex-shrink:0;">
          <span title="Stars">⭐ ${r.stars}</span>
          <span title="Forks">🍴 ${r.forks}</span>
        </div>
      </div>
      <div style="font-size:14px; color:var(--text); margin:5px 0;">${r.description}</div>
      <div style="display:flex; gap:10px; align-items:center; margin-top:7px; flex-wrap:wrap;">
        ${r.language ? `<span class="tag" style="border-color:var(--accent);color:var(--accent);">${r.language}</span>` : ''}
        <span style="font-size:12px; color:var(--dim);">Updated ${r.updated}</span>
      </div>
    </div>
  `).join('');
}

/* ── FORMAZIONE ─────────
   Modifica percorso di studio in portfolio-config.js > education.
   Modifica specializzazioni/certificazioni in portfolio-config.js > specializations.
───────────────────────────────────────── */
function renderEducation(el) {
  const edu = PORTFOLIO_CONFIG.education;
  const specs = PORTFOLIO_CONFIG.specializations;
  el.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">🎓</span>
      <div class="panel-title">ACADEMY RECORDS</div>
    </div>
    <div class="section-label">KNOWLEDGE SCROLLS</div>
    ${edu.map(e => `
      <div class="timeline-item">
        <div class="timeline-dot">${e.icon}</div>
        <div class="timeline-body">
          <div class="timeline-title">${e.degree}</div>
          <div class="timeline-company">🎓 ${e.school}</div>
          <div class="timeline-date">📅 ${e.year}</div>
          <div class="timeline-desc">${e.desc}</div>
        </div>
      </div>
    `).join('')}
    <div class="section-label" style="margin-top:26px;">SPECIALIZATIONS</div>
    <div class="badges-grid">
      ${specs.map(s => `
        <div class="badge">
          <span class="badge-icon">${s.icon}</span>
          <div class="badge-name">${s.name}</div>
          <div class="badge-desc">${s.desc}</div>
        </div>
      `).join('')}
    </div>
  `;
}

/* ── RISULTATI ─────────
   Modifica badge in portfolio-config.js > achievements.
   Statistiche statiche: portfolio-config.js > profile.
   Statistiche GitHub dinamiche: fetchGitHub().
───────────────────────────────────────── */
function renderAchievements(el) {
  const badges = PORTFOLIO_CONFIG.achievements;
  const p = PORTFOLIO_CONFIG.profile;
  const gh = LIVE.github;

  el.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">🏆</span>
      <div class="panel-title">TROPHY VAULT</div>
    </div>
    <div class="section-label">LEGENDARY ACHIEVEMENTS</div>
    <div class="badges-grid">
      ${badges.map(b => `
        <div class="badge">
          <span class="badge-icon">${b.icon}</span>
          <div class="badge-name">${b.name}</div>
          <div class="badge-desc">${b.desc}</div>
        </div>
      `).join('')}
    </div>
    <div class="section-label" style="margin-top:26px;">
      HERO STATS
      <span style="color:var(--green); font-size:10px; margin-left:6px;">⚡ LIVE</span>
    </div>
    <div class="stat-grid">
      <div class="stat-box"><div class="stat-label">YEARS EXP</div><div class="stat-value highlight">${p.yearsExp}</div></div>
      <div class="stat-box"><div class="stat-label">PROJECTS SHIPPED</div><div class="stat-value highlight">${p.projectsShipped}</div></div>
      <div class="stat-box"><div class="stat-label">TECH STACK</div><div class="stat-value highlight">${p.techStackSize}</div></div>
      <div class="stat-box">
        <div class="stat-label">🐙 GITHUB REPOS</div>
        <div class="stat-value highlight" id="ac-repos">${gh ? gh.repos : '⏳'}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">🐙 GH FOLLOWERS</div>
        <div class="stat-value highlight" id="ac-followers">${gh ? gh.followers : '⏳'}</div>
      </div>
    </div>
  `;

  if (!gh) retryWhenReady('github', (g) => {
    const r = document.getElementById('ac-repos');
    const f = document.getElementById('ac-followers');
    if (r) r.textContent = g.repos;
    if (f) f.textContent = g.followers;
  });
}

/* ── CONTATTI ──────────────
   Link contatto: portfolio-config.js > contact.
   Stato disponibilita: portfolio-config.js > profile.status.
   Modulo contatti: sendMessage() usa contact.formspreeUrl.
───────────────────────────────────────── */
function renderContact(el) {
  const c = PORTFOLIO_CONFIG.contact;
  const p = PORTFOLIO_CONFIG.profile;
  const gh = LIVE.github;

  const links = [
    c.linkedin ? { href: c.linkedin, icon: '💼', label: 'LinkedIn', value: (c.linkedin.split('/in/')[1] || 'View Profile').replace(/\/$/, '') } : null,
    c.github ? { href: c.github, icon: '🐙', label: 'GitHub', value: gh ? `@Paraboloski · ${gh.repos} repos · ${gh.followers} followers` : '⏳ loading...', id: 'ct-github' } : null,
  ].filter(Boolean);

  el.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">📡</span>
      <div class="panel-title">PARABOLA</div>
    </div>
    <div class="section-label">REACH THE HERO</div>
    <div class="contact-grid">
      ${links.map(l => `
        <a class="contact-item" href="${l.href}" target="_blank">
          <span class="contact-icon">${l.icon}</span>
          <div style="min-width:0;">
            <div class="contact-label">${l.label}</div>
            <div class="contact-value" ${l.id ? `id="${l.id}"` : ''}>${l.value}</div>
          </div>
        </a>
      `).join('')}
    </div>
    <div class="section-label" style="margin-top:26px;">STATUS</div>
    <div style="display:flex; align-items:center; gap:10px; font-size:16px; margin-bottom:22px;">
      <span style="color:var(--green); font-size:20px;">●</span>
      <span style="color:var(--text);">${p.status} — Reach out to begin the quest together!</span>
    </div>
    <div style="background:var(--panel); border:1px solid var(--dim); padding:18px;">
      <div class="section-label" style="margin-top:0">LEAVE A MESSAGE</div>
      <div id="form-feedback" style="display:none; margin-bottom:10px; font-size:15px;"></div>
      <input id="msg-name"  type="text"  placeholder="Your Name..."           style="width:100%;background:#0a0a1a;border:1px solid var(--dim);color:var(--text);padding:9px;font-family:'VT323',monospace;font-size:16px;margin-bottom:9px;outline:none;display:block;">
      <input id="msg-email" type="email" placeholder="Your Email..."           style="width:100%;background:#0a0a1a;border:1px solid var(--dim);color:var(--text);padding:9px;font-family:'VT323',monospace;font-size:16px;margin-bottom:9px;outline:none;display:block;">
      <textarea id="msg-body" placeholder="Your message to the hero..."        style="width:100%;background:#0a0a1a;border:1px solid var(--dim);color:var(--text);padding:9px;font-family:'VT323',monospace;font-size:16px;height:75px;resize:none;outline:none;display:block;margin-bottom:9px;"></textarea>
      <button id="msg-btn" onclick="sendMessage()" style="font-family:'Press Start 2P',monospace;font-size:8px;padding:9px 18px;background:transparent;border:2px solid var(--green);color:var(--green);cursor:pointer;">▶ SEND MESSAGE</button>
    </div>
  `;

  if (!gh) retryWhenReady('github', (g) => {
    const el = document.getElementById('ct-github');
    if (el) el.textContent = `@Paraboloski · ${g.repos} repos · ${g.followers} followers`;
  });
}

function sendMessage() {
  // Gestisce validazione e invio del modulo Contatti.
  // Per attivarlo inserisci l'endpoint in portfolio-config.js > contact.formspreeUrl.
  // Per cambiare campi input modifica il markup in renderContact() e il corpo JSON qui sotto.
  const name = document.getElementById('msg-name')?.value.trim();
  const email = document.getElementById('msg-email')?.value.trim();
  const body = document.getElementById('msg-body')?.value.trim();
  const btn = document.getElementById('msg-btn');
  const fb = document.getElementById('form-feedback');

  // Valida i campi obbligatori.
  if (!name || !email || !body) {
    showDialog('SYSTEM', 'Please fill in your name, email and message before sending!');
    return;
  }
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!emailOk) {
    showDialog('SYSTEM', 'Please enter a valid email address!');
    return;
  }

  // Legge l'URL Formspree dalla configurazione.
  const formUrl = PORTFOLIO_CONFIG.contact.formspreeUrl;
  if (!formUrl) {
    showDialog('SYSTEM', 'Contact form not configured. Please reach out via email directly!');
    return;
  }

  // Disabilita il pulsante e mostra lo stato di invio.
  btn.textContent = '⏳ SENDING...';
  btn.style.opacity = '0.6';
  btn.disabled = true;

  fetch(formUrl, {
    method: 'POST',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, message: body })
  })
    .then(res => {
      if (res.ok) {
        // Invio riuscito.
        document.getElementById('msg-name').value = '';
        document.getElementById('msg-email').value = '';
        document.getElementById('msg-body').value = '';
        btn.textContent = '✅ SENT!';
        btn.style.borderColor = 'var(--green)';
        showDialog('SYSTEM', 'Message delivered! The hero will respond to your email shortly. +50 XP awarded for making contact!');
        setTimeout(() => {
          btn.textContent = '▶ SEND MESSAGE';
          btn.style.opacity = '1';
          btn.disabled = false;
        }, 3000);
      } else {
        return res.json().then(data => { throw new Error(data?.errors?.[0]?.message || 'Send failed'); });
      }
    })
    .catch(err => {
      btn.textContent = '▶ SEND MESSAGE';
      btn.style.opacity = '1';
      btn.disabled = false;
      showDialog('SYSTEM', '⚠️ Message failed to send. Please use the Email button above to reach out directly!');
      console.error('Formspree error:', err);
    });
}

/* ══════════════════════════════════════════
   AVVIO FINALE
   Punto di avvio finale. Deve restare dopo la definizione di bootFromConfig().
══════════════════════════════════════════ */
bootFromConfig();
