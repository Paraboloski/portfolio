/* 
  CACHE DATI LIVE 
  Qui vengono salvati i dati dinamici GitHub per evitare caricamenti ripetuti.
*/
const LIVE = {
  github: null,   //  repos, followers, following, bio, ecc.
  loading: { github: false }
}

/* 
  API GITHUB  — api.github.com (non richiede autenticazione)
  Per le modifiche -> buildRepoCards().
*/
async function fetchGitHub() {
  if (LIVE.github || LIVE.loading.github) return
  LIVE.loading.github = true

  const username = PORTFOLIO_CONFIG.contact.github.split('/').filter(Boolean).pop()

  try {
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`),
      fetch(`https://api.github.com/users/${username}/repos?per_page=100&sort=updated`)
    ])

    const userData = await userRes.json()
    const reposData = await reposRes.json()

    LIVE.github = {
      followers: userData.followers ?? '—',
      following: userData.following ?? '—',
      repos: userData.public_repos ?? '—',
      bio: userData.bio ?? '',
      repoList: Array.isArray(reposData)
        ? reposData.map(repo => ({
          name: repo.name,
          description: repo.description || 'No description provided.',
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          language: repo.language || null,
          url: repo.html_url,
          updated: new Date(repo.updated_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
        })).sort((a, b) => b.stars - a.stars)
        : []
    }
  } catch (err) {
    console.warn('GitHub API failed:', err)
    LIVE.github = { followers: '—', following: '—', repos: '—', bio: '', repoList: [] }
  }

  LIVE.loading.github = false
}


fetchGitHub()

/* 
  HELPER DI ATTESA Controlla ogni 250ms se i dati sono arrivati
*/
function retryWhenReady(key, callback, maxAttempts = 30) {
  let attempts = 0
  const poll = setInterval(() => {
    attempts++
    if (LIVE[key]) { clearInterval(poll); callback(LIVE[key]); return }
    if (attempts >= maxAttempts) { clearInterval(poll) }
  }, 250)
}

function spinner(msg) {
  return `<div class="loading-spinner">${msg || 'LOADING...'}</div>`
}

const AUDIO = {
  ctx: null,
  sfxOn: true,
  musicOn: true,
  sfxGain: null,
  started: false,
  musicGain: null,
  musicNode: null,  
}

function getAudioCtx() {
  if (!AUDIO.ctx) {
    AUDIO.ctx = new (window.AudioContext || window.webkitAudioContext)()
    AUDIO.musicGain = AUDIO.ctx.createGain()
    AUDIO.sfxGain = AUDIO.ctx.createGain()
    AUDIO.musicGain.gain.value = 0.18
    AUDIO.sfxGain.gain.value = 0.5
    AUDIO.musicGain.connect(AUDIO.ctx.destination)
    AUDIO.sfxGain.connect(AUDIO.ctx.destination)
  }
  return AUDIO.ctx
}

function startBGM() {
  if (!AUDIO.musicOn) return
  const ctx = getAudioCtx()
  if (AUDIO.musicNode) return

  // Accordo ambientale C3 Eb3 G3 Bb3.
  const padNotes = [130.8, 155.6, 196.0, 233.1]

  // arpeggio lento con atmosfera pentatonica minore.
  const arp = [
    196.0, 233.1, 261.6, 311.1,
    261.6, 233.1, 196.0, 174.6,
    174.6, 196.0, 233.1, 261.6,
    233.1, 196.0, 174.6, 130.8,
  ]
  const arpBeat = 60 / 72 // BPM.
  let t = ctx.currentTime + 0.2

  // Oscillatori
  padNotes.forEach(freq => {
    const gain = ctx.createGain()
    const lfoG = ctx.createGain()
    const osc = ctx.createOscillator()
    const lfo = ctx.createOscillator()
    
    osc.type = 'sawtooth'
    osc.frequency.value = freq
    osc.detune.value = (Math.random() - 0.5) * 8 // Leggera scordatura .

    lfoG.gain.value = 0.04
    lfo.frequency.value = 0.25
    lfo.type = 'sine' // Tremolo

    lfo.connect(lfoG)
    lfoG.connect(gain.gain)

    gain.gain.setValueAtTime(0, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(0.07, ctx.currentTime + 2.5) // Sfumatura in ingresso.
    
    osc.connect(gain)
    gain.connect(AUDIO.musicGain)

    lfo.start()
    osc.start()
    AUDIO.padOscs = AUDIO.padOscs || []
    AUDIO.padOscs.push({ osc, gain, lfo })
  })

  // arpeggio.
  function scheduleArp() {
    arp.forEach((freq, i) => {
      const gain = ctx.createGain()
      const osc = ctx.createOscillator()

      osc.type = 'triangle'
      gain.gain.setValueAtTime(0, t + i * arpBeat)
      osc.frequency.setValueAtTime(freq, t + i * arpBeat)
      gain.gain.linearRampToValueAtTime(0.18, t + i * arpBeat + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * arpBeat + arpBeat * 0.9)

      osc.connect(gain)
      gain.connect(AUDIO.musicGain)

      osc.start(t + i * arpBeat)
      osc.stop(t + i * arpBeat + arpBeat)
    })
    const total = arp.length * arpBeat
    AUDIO.musicNode = setTimeout(() => {
      t = ctx.currentTime + 0.05
      if (AUDIO.musicOn) scheduleArp() 
      else AUDIO.musicNode = null
    }, (total - 0.3) * 1000)
  }
  scheduleArp()
}

function stopBGM() {
  if (AUDIO.padOscs && AUDIO.padOscs.length) {
    const ctx = getAudioCtx()
    AUDIO.padOscs.forEach(({ osc, gain, lfo }) => {
      gain.gain.cancelScheduledValues(ctx.currentTime)
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime)
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4)
      setTimeout(() => { try { osc.stop(); lfo.stop() } catch (e) { } }, 500)
    })
    AUDIO.padOscs = []
  }
  if (AUDIO.musicNode) {
    clearTimeout(AUDIO.musicNode)
    AUDIO.musicNode = null
  }
}

function playClick() {
  if (!AUDIO.sfxOn) return
  const ctx = getAudioCtx()
  const gain = ctx.createGain()
  const osc = ctx.createOscillator()

  osc.type = 'square'
  gain.gain.setValueAtTime(0.6, ctx.currentTime)
  osc.frequency.setValueAtTime(880, ctx.currentTime)
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.08)
  osc.frequency.linearRampToValueAtTime(440, ctx.currentTime + 0.06)

  osc.connect(gain)
  gain.connect(AUDIO.sfxGain)

  osc.start()
  osc.stop(ctx.currentTime + 0.1)
}

function playZoneEnter() {
  if (!AUDIO.sfxOn) return
  const ctx = getAudioCtx()
  const notes = [523.3, 659.3, 783.9]
  notes.forEach((freq, i) => {
    const gain = ctx.createGain()
    const osc = ctx.createOscillator()

    osc.type = 'sine'
    gain.gain.setValueAtTime(0, ctx.currentTime + i * 0.08)
    osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.08)
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + i * 0.08 + 0.15)
    gain.gain.linearRampToValueAtTime(0.4, ctx.currentTime + i * 0.08 + 0.01)

    osc.connect(gain)
    gain.connect(AUDIO.sfxGain)

    osc.start(ctx.currentTime + i * 0.08)
    osc.stop(ctx.currentTime + i * 0.08 + 0.2)
  })
}

function playXPGain() {
  if (!AUDIO.sfxOn) return
  const ctx = getAudioCtx()
  const gain = ctx.createGain()
  const osc = ctx.createOscillator()

  osc.type = 'sine'
  gain.gain.setValueAtTime(0.3, ctx.currentTime)
  osc.frequency.setValueAtTime(440, ctx.currentTime)
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.2)
  osc.frequency.linearRampToValueAtTime(880, ctx.currentTime + 0.15)

  osc.connect(gain)
  gain.connect(AUDIO.sfxGain)

  osc.start()
  osc.stop(ctx.currentTime + 0.25)
}

function playPressStart() {
  if (!AUDIO.sfxOn) return
  const ctx = getAudioCtx()
  const notes = [261.6, 329.6, 392.0, 523.3, 392.0, 523.3, 659.3, 784.0]
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = i % 2 === 0 ? 'square' : 'sine'
    osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.07)
    gain.gain.setValueAtTime(0, ctx.currentTime + i * 0.07)
    gain.gain.linearRampToValueAtTime(0.4, ctx.currentTime + i * 0.07 + 0.01)
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + i * 0.07 + 0.12)
    osc.connect(gain)
    gain.connect(AUDIO.sfxGain)
    osc.start(ctx.currentTime + i * 0.07)
    osc.stop(ctx.currentTime + i * 0.07 + 0.15)
  })
}

function playBackToMap() {
  if (!AUDIO.sfxOn) return
  const ctx = getAudioCtx()
  const gain = ctx.createGain()
  const osc = ctx.createOscillator()

  osc.type = 'triangle'
  gain.gain.setValueAtTime(0.35, ctx.currentTime)
  osc.frequency.setValueAtTime(523.3, ctx.currentTime)
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.2)
  osc.frequency.linearRampToValueAtTime(261.6, ctx.currentTime + 0.15)

  osc.connect(gain)
  gain.connect(AUDIO.sfxGain)

  osc.start()
  osc.stop(ctx.currentTime + 0.25)
}

function toggleMusic() {
  AUDIO.musicOn = !AUDIO.musicOn
  const btn = document.getElementById('btn-music')
  if (AUDIO.musicOn) {
    btn.classList.add('active')
    btn.querySelector('.audio-icon').textContent = '♪'
    btn.querySelector('.audio-label').textContent = 'BGM MUSIC'
    startBGM()
  } else {
    btn.classList.remove('active')
    btn.querySelector('.audio-icon').textContent = '—'
    btn.querySelector('.audio-label').textContent = 'BGM MUSIC'
    stopBGM() 
  }
  playClick()
}

function toggleSFX() {
  AUDIO.sfxOn = !AUDIO.sfxOn
  const btn = document.getElementById('btn-sfx')
  if (AUDIO.sfxOn) {
    btn.classList.add('active')
    btn.querySelector('.audio-icon').textContent = '▶'
    btn.querySelector('.audio-label').textContent = 'SFX'
    playClick() 
  } else {
    btn.classList.remove('active')
    btn.querySelector('.audio-icon').textContent = '—'
    btn.querySelector('.audio-label').textContent = 'SFX'
  }
}


function initAudio() {
  if (AUDIO.started) return
  AUDIO.started = true
  getAudioCtx()
  if (AUDIO.ctx.state === 'suspended') AUDIO.ctx.resume()
  startBGM()
}

document.addEventListener('click', initAudio, { once: true })
document.addEventListener('keydown', initAudio, { once: true })

const canvas = document.getElementById('stars')
const ctx = canvas.getContext('2d')
let stars = []

function initStars() {
  canvas.width = window.innerWidth
  canvas.height = window.innerHeight
  stars = []
  for (let i = 0; i < 180; i++) {
    stars.push({ x: Math.random() * canvas.width, y: Math.random() * canvas.height, repo: Math.random() * 1.5, opacity: Math.random() })
  }
}

function drawStars() {
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  stars.forEach(s => {
    s.opacity += (Math.random() - 0.5) * 0.05
    s.opacity = Math.max(0.1, Math.min(1, s.opacity))
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.repo, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(200,220,255,${s.opacity})`
    ctx.fill()
  })
  requestAnimationFrame(drawStars)
}

window.addEventListener('resize', initStars)
initStars()
drawStars()

/* 
  AVVIO 
  se modifichi index.html, modifica qua.
*/
function bootFromConfig() {
  const profile = PORTFOLIO_CONFIG.profile
  const date = new Date().getFullYear()

  document.title = `${profile.name} | Quest for the Code`
  document.getElementById('t-avatar').textContent = profile.avatar
  document.getElementById('hud-level').textContent = profile.level
  document.getElementById('t-tagline').textContent = profile.tagline
  document.getElementById('t-name').textContent = `⚔ ${profile.name} ⚔`
  document.getElementById('t-role').textContent = `${profile.title} • ${profile.company}`
  document.getElementById('t-copy').textContent = `© ${date} ${profile.name} — ALL RIGHTS RESERVED`
  document.getElementById('hud-name').textContent = `${profile.avatar} ${profile.name.split(' ')[0].toUpperCase()}`
  updateXPBar()

}

const XP_START = 20
const XP_GAIN_PER_ZONE = 15

let xpLevel = XP_START
let hasLeveledUp = false
const awardedXPZones = new Set()

function updateXPBar() {
  const xpbar = document.getElementById('xp-bar')
  if (!xpbar) return
  xpbar.style.width = xpLevel + '%'
  xpbar.classList.remove('xp-pulse')
  void xpbar.offsetWidth
  xpbar.classList.add('xp-pulse')
}

function showXPFloater(text, isMax = false) {
  const xpbar = document.getElementById('xp-bar')
  if (!xpbar) return
  const rect = xpbar.getBoundingClientRect()
  const floater = document.createElement('div')

  floater.textContent = text
  floater.className = isMax ? 'xp-float xp-float-max' : 'xp-float'

  floater.style.top = (rect.bottom + 10) + 'px'
  floater.style.left = (rect.left + rect.width / 2) + 'px'

  document.body.appendChild(floater)
  setTimeout(() => floater.remove(), 1200)
}

function celebrateMaxXP() {
  if (hasLeveledUp) return
  hasLeveledUp = true

  showDialog('YOU LEVELED UP', 'Congratulations! Now you know everything about me.')

  const colors = ['var(--gold)', 'var(--green)', 'var(--border)', 'var(--purple)', 'var(--accent)', 'var(--xp-blue)']
  const fireworks = [
    { x: 18, y: 24 }, { x: 50, y: 18 }, { x: 82, y: 24 },
    { x: 32, y: 42 }, { x: 68, y: 42 }
  ]

  fireworks.forEach((burst, burstIndex) => {
    for (let i = 0; i < 18; i++) {
      const angle = (Math.PI * 2 * i) / 18
      const distance = 70 + Math.random() * 85
      const particle = document.createElement('div')

      particle.className = 'xp-firework'
      particle.style.top = burst.y + 'vh'
      particle.style.left = burst.x + 'vw'

      const color = colors[(i + burstIndex) % colors.length]

      particle.style.color = color
      particle.style.background = color
      particle.style.animationDelay = (burstIndex * 0.12) + 's'
      particle.style.setProperty('--tx', Math.cos(angle) * distance + 'px')
      particle.style.setProperty('--ty', Math.sin(angle) * distance + 'px')

      document.body.appendChild(particle)
      setTimeout(() => particle.remove(), 1700)
    }
  })
}

function awardZoneXP(zone) {
  if (zone) {
    if (awardedXPZones.has(zone)) return
    awardedXPZones.add(zone)
  }

  if (xpLevel >= 100) {
    showXPFloater('XP MAX', true)
    celebrateMaxXP()
    return
  }

  xpLevel = Math.min(100, xpLevel + XP_GAIN_PER_ZONE)
  updateXPBar()
  playXPGain()
  showXPFloater(xpLevel >= 100 ? 'XP MAX' : `+${XP_GAIN_PER_ZONE} XP`, xpLevel >= 100)
  if (xpLevel >= 100) celebrateMaxXP()
}

function gainXP() {
  awardZoneXP()
}

function startGame() {
  playPressStart()

  document.getElementById('hud').classList.add('visible')
  document.getElementById('bottom-nav').classList.add('visible')
  document.getElementById('world-screen').classList.add('active')
  document.getElementById('title-screen').classList.remove('active')

  updateActiveNav('map')

  const profile = PORTFOLIO_CONFIG.profile
  setTimeout(() => {
    showDialog('SYSTEM', `Welcome! Explore each zone to know more about me. Every zone visited grants XP when the bar is full, you will LEVEL UP!`)
  }, 600)
}

function backToMap() {
  playBackToMap()

  document.getElementById('world-screen').classList.add('active')
  document.getElementById('panel-screen').classList.remove('active')

  updateActiveNav('map')
}

function updateActiveNav(zone) {
  document.querySelectorAll('.nav-btn, .bnav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.zone === zone)
  })
}


function showDialog(name, text) {
  document.getElementById('dialog-name').textContent = name
  document.getElementById('dialog-text').textContent = text
  document.getElementById('dialog-box').classList.add('visible')
}
function closeDialog() {
  document.getElementById('dialog-box').classList.remove('visible')
}

/* 
  SEZIONI
 */
const ZONE_ORDER = ['about', 'skills', 'experience', 'projects', 'education', 'contact']

const ZONE_NAMES = {
  skills: '⚡ SKILLS',
  about: '👤 CHARACTER',
  contact: '📡 PARABOLA',
  projects: '🏗 PROJECTS',
  education: '🎓 EDUCATION',
  experience: '💼 EXPERIENCE',
}

function showZone(zone) {
  playZoneEnter()
  document.getElementById('panel-screen').scrollTop = 0
  document.getElementById('panel-screen').classList.add('active')
  document.getElementById('world-screen').classList.remove('active')
  updateActiveNav(zone)
  awardZoneXP(zone)

  const content = document.getElementById('panel-content')
  content.innerHTML = ''

  const zoneIndex = ZONE_ORDER.indexOf(zone)
  const backBar = document.createElement('div')
  backBar.className = 'back-bar'
  backBar.innerHTML = `
    <button class="back-btn" onclick="backToMap()">◀ BACK TO MAP</button>
    <div class="zone-breadcrumb">WORLD MAP → <span>${ZONE_NAMES[zone] || zone.toUpperCase()}</span></div>
    <div class="panel-nav">
      ${zoneIndex > 0 ? `<button class="back-btn panel-nav-prev" onclick="showZone('${ZONE_ORDER[zoneIndex - 1]}')">◀ PREV</button>` : ''}
      ${zoneIndex < ZONE_ORDER.length - 1 ? `<button class="back-btn panel-nav-next" onclick="showZone('${ZONE_ORDER[zoneIndex + 1]}')">NEXT ▶</button>` : ''}
    </div>
  `
  content.appendChild(backBar)

  const inner = document.createElement('div')
  content.appendChild(inner)

  const keymap = {
    about: renderAbout,
    skills: renderSkills,
    contact: renderContact,
    projects: renderProjects,
    education: renderEducation,
    experience: renderExperience,
  }
  if (keymap[zone]) keymap[zone](inner)

  if (zone === 'skills') {
    setTimeout(() => {
      document.querySelectorAll('.skill-fill').forEach(element => {
        element.style.width = element.dataset.pct + '%'
      })
    }, 100)
  }
}

/*
  PROFILO
*/
function renderAbout(element) {
  const profile = PORTFOLIO_CONFIG.profile
  const github = LIVE.github
  const roleLine = [profile.title, profile.company].filter(Boolean).join(' @ ')

  element.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">👤</span>
      <div class="panel-title">CHARACTER PROFILE</div>
    </div>
    <div class="character-profile">
      <div class="character-avatar">${profile.avatar}</div>
      <div class="character-details">
        <div class="character-name">${profile.name}</div>
        <div class="character-role">${roleLine}</div>
        <div class="character-bio">${profile.bio}</div>
      </div>
    </div>
    <div class="stat-grid">
      <div class="stat-box"><div class="stat-label">CLASS</div><div class="stat-value highlight">${profile.title}</div></div>
      <div class="stat-box"><div class="stat-label">COMPANY</div><div class="stat-value">${profile.company || 'Independent'}</div></div>
      <div class="stat-box"><div class="stat-label">LOCATION</div><div class="stat-value">${profile.location}</div></div>
      <div class="stat-box">
        <div class="stat-label">🐙 GITHUB REPOS <span class="live-label">LIVE</span></div>
        <div class="stat-value highlight" id="ab-repos">${github ? github.repos : spinner('...')}</div>
      </div>
    </div>
  `

  if (!github) {
    retryWhenReady('github', (g) => {
      const repo = document.getElementById('ab-repos')
      if (repo) repo.textContent = g.repos
    })
  }
}

/* 
  COMPETENZE 
*/
function renderSkills(element) {
  const skills = PORTFOLIO_CONFIG.skills
  element.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">⚡</span>
      <div class="panel-title">SKILLS</div>
    </div>
    ${skills.map(s => `
      <div class="skill-row">
        <span class="skill-name">${s.name}</span>
        <div class="skill-bar"><div class="skill-fill" data-pct="${s.pct}" style="width:0%"></div></div>
        <span class="skill-pct">${s.pct}%</span>
      </div>
    `).join('')}
  `
}

/*
  ESPERIENZE
*/
function renderExperience(element) {
  const exp = PORTFOLIO_CONFIG.experience
  element.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">💼</span>
      <div class="panel-title">EXPERIENCES</div>
    </div>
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
  `
}

/*
  PROGETTI
*/
function renderProjects(element) {
  const projects = PORTFOLIO_CONFIG.projects
  const github = LIVE.github

  element.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">🏗</span>
      <div class="panel-title">PROJECTS</div>
    </div>

    <div class="section-label" style="margin-top:26px">
      🐙 GITHUB REPOSITORIES
      <span class="live-label">⚡ LIVE</span>
      <span id="github-meta" class="github-meta">
        ${github ? `${github.repos} repos · ${github.followers} followers` : '⏳ fetching...'}
      </span>
    </div>
    <div id="github-repo-list">
      ${github ? buildRepoCards(github.repoList) : spinner('FETCHING GITHUB REPOS...')}
    </div>
  `

  if (!github) {
    retryWhenReady('github', (g) => {
      const meta = document.getElementById('github-meta')
      const list = document.getElementById('github-repo-list')

      if (list) list.innerHTML = buildRepoCards(g.repoList)
      if (meta) meta.textContent = `${g.repos} repos · ${g.followers} followers`
    })
  }
}

function buildRepoCards(repos) {
  // Se vuoi mostrare piu/meno repo cambia slice.
  if (!repos || repos.length === 0) return `<div class="repo-empty">No public repos found.</div>`
  return repos.slice(0, 2).map(repo => `
    <div class="project-card repo-card" onclick="window.open('${repo.url}','_blank')">
      <div class="repo-card-header">
        <div class="project-name repo-name">🐙 ${repo.name} <span class="repo-link-icon">↗</span></div>
        <div class="repo-stats">
          <span title="Stars">⭐ ${repo.stars}</span>
          <span title="Forks">🍴 ${repo.forks}</span>
        </div>
      </div>
      <div class="repo-description">${repo.description}</div>
      <div class="repo-footer">
        ${repo.language ? `<span class="tag repo-language">${repo.language}</span>` : ''}
        <span class="repo-updated">Updated ${repo.updated}</span>
      </div>
    </div>
  `).join('')
}

/*
  FORMAZIONE
*/
function renderEducation(element) {
  const edu = PORTFOLIO_CONFIG.education
  const specs = PORTFOLIO_CONFIG.specializations
  element.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">🎓</span>
      <div class="panel-title">EDUCATION</div>
    </div>
    <div class="section-label">DEGREES</div>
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
    <div class="section-label" style="margin-top:26px">SPECIALIZATIONS</div>
    <div class="badges-grid">
      ${specs.map(s => `
        <div class="badge">
          <span class="badge-icon">${s.icon}</span>
          <div class="badge-name">${s.name}</div>
          <div class="badge-desc">${s.desc}</div>
        </div>
      `).join('')}
    </div>
  `
}

/* 
  CONTATTI
*/
function brandIcon(name) {
  const icons = {
    linkedin: `
      <svg class="brand-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V8.98h3.42v1.57h.05c.48-.9 1.64-1.85 3.37-1.85 3.61 0 4.27 2.37 4.27 5.46v6.29ZM5.32 7.41a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12Zm1.78 13.04H3.53V8.98H7.1v11.47ZM22.22 0H1.77C.8 0 0 .77 0 1.72v20.56C0 23.23.8 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0Z"/>
      </svg>
    `,
    github: `
      <svg class="brand-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M12 .3A12 12 0 0 0 8.2 23.7c.6.1.82-.26.82-.58v-2.03c-3.34.73-4.04-1.6-4.04-1.6-.55-1.4-1.34-1.77-1.34-1.77-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.08 1.84 2.82 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.66-.3-5.46-1.34-5.46-5.94 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.53.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.63-5.47 5.93.43.37.82 1.1.82 2.22v3.3c0 .32.21.69.82.57A12 12 0 0 0 12 .3Z"/>
      </svg>
    `
  }
  return icons[name] || ''
}

function renderContact(element) {
  const contact = PORTFOLIO_CONFIG.contact
  const profile = PORTFOLIO_CONFIG.profile
  const github = LIVE.github

  const links = [
    contact.linkedin ? { href: contact.linkedin, icon: brandIcon('linkedin'), label: 'LinkedIn', value: (contact.linkedin.split('/in/')[1] || 'View Profile').replace(/\/$/, '') } : null,
    contact.github ? { href: contact.github, icon: brandIcon('github'), label: 'GitHub', value: github ? `@Paraboloski · ${github.repos} repos · ${github.followers} followers` : '⏳ loading...', id: 'ct-github' } : null,
  ].filter(Boolean)

  element.innerHTML = `
    <div class="panel-header">
      <span class="panel-icon">📡</span>
      <div class="panel-title">PARABOLA</div>
    </div>
    <div class="contact-grid">
      ${links.map(l => `
        <a class="contact-item" href="${l.href}" target="_blank">
          <span class="contact-icon">${l.icon}</span>
          <div class="contact-copy">
            <div class="contact-label">${l.label}</div>
            <div class="contact-value" ${l.id ? `id="${l.id}"` : ''}>${l.value}</div>
          </div>
        </a>
      `).join('')}
    </div>
    <div class="section-label contact-section-label">STATUS</div>
    <div class="contact-status">
      <span class="contact-status-dot">●</span>
      <span class="contact-status-text">${profile.status}</span>
    </div>
    <div class="contact-form">
      <div class="section-label" style="margin-top:0">LEAVE A MESSAGE</div>
      <div id="form-feedback" class="form-feedback"></div>
      <input id="msg-name" class="message-input" type="text" placeholder="Your Name...">
      <input id="msg-email" class="message-input" type="email" placeholder="Your Email...">
      <textarea id="msg-body" class="message-input message-textarea" placeholder="Your message to the hero..."></textarea>
      <button id="msg-btn" class="message-button" onclick="sendMessage()">▶ SEND MESSAGE</button>
    </div>
  `

  if (!github) retryWhenReady('github', (g) => {
    const element = document.getElementById('ct-github')
    if (element) element.textContent = `@Paraboloski · ${g.repos} repos · ${g.followers} followers`
  })
}

function sendMessage() {
  const button = document.getElementById('msg-btn')
  const feedback = document.getElementById('form-feedback')
  const name = document.getElementById('msg-name')?.value.trim()
  const body = document.getElementById('msg-body')?.value.trim()
  const email = document.getElementById('msg-email')?.value.trim()

  if (!name || !email || !body) {
    showDialog('SYSTEM', 'Please fill in your name, email and message before sending!')
    return
  }
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  if (!emailOk) {
    showDialog('SYSTEM', 'Please enter a valid email address!')
    return
  }

  const formUrl = PORTFOLIO_CONFIG.contact.formspreeUrl
  if (!formUrl) {
    showDialog('SYSTEM', 'Contact form not configured. Please reach out via email directly!')
    return
  }

  button.textContent = '⏳ SENDING...'
  button.style.opacity = '0.6'
  button.disabled = true

  fetch(formUrl, {
    method: 'POST',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, message: body })
  })
    .then(response => {
      if (response.ok) {
        document.getElementById('msg-name').value = ''
        document.getElementById('msg-email').value = ''
        document.getElementById('msg-body').value = ''
        button.textContent = '✅ SENT!'
        button.style.borderColor = 'var(--green)'
        showDialog('SYSTEM', 'Message delivered!')
        setTimeout(() => {
          button.textContent = '▶ SEND MESSAGE'
          button.style.opacity = '1'
          button.disabled = false
        }, 3000)
      } else {
        return response.json().then(data => { throw new Error(data?.errors?.[0]?.message || 'Send failed') })
      }
    })
    .catch(err => {
      button.textContent = '▶ SEND MESSAGE'
      button.style.opacity = '1'
      button.disabled = false
      showDialog('SYSTEM', '⚠️ Message failed to send. Please use the Email button above to reach out directly!')
      console.error('Formspree error:', err)
    })
}

bootFromConfig()
