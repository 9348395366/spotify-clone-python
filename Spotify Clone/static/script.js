let currentSong = null;
let isPlaying = false;
let currentPlaylist = [];
let currentIndex = 0;
let isShuffle = false;
let repeatMode = 0; 
let audio = new Audio();

const playBtn = document.querySelector('.player-control-icon.play');
const playPauseBtn = document.getElementById('playPauseBtn');
const progressBar = document.querySelector('.progress-bar');
const currTimeEl = document.querySelector('.curr-time');
const totTimeEl = document.querySelector('.tot-time');
const albumDiv = document.querySelector('.album');
const playerControlIcons = document.querySelectorAll('.player-control-icon');
const volumeButton = document.querySelector('.volume-button');
const volumeSlider = document.querySelector('.volume-slider');

document.addEventListener('DOMContentLoaded', () => {
    loadSongs();
    setupEventListeners();
    setupCardClickListeners();
    initVolume();
    // set player height CSS variable so visuals avoid overlapping the player
    try{
        const player = document.querySelector('.music-player');
        if (player) {
            const h = player.offsetHeight || 72;
            document.documentElement.style.setProperty('--player-height', h + 'px');
            // safe bottom inset for border
            document.documentElement.style.setProperty('--safe-bottom', (h + 12) + 'px');
            // safe right inset for dancer placement (leave room for border + padding)
            document.documentElement.style.setProperty('--safe-right', '24px');
        }
        // update on resize
        window.addEventListener('resize', () => {
            const p = document.querySelector('.music-player');
            if (p) {
                const hh = p.offsetHeight || 72;
                document.documentElement.style.setProperty('--player-height', hh + 'px');
                document.documentElement.style.setProperty('--safe-bottom', (hh + 12) + 'px');
            }
            // keep safe-right consistent if layout changes on resize
            document.documentElement.style.setProperty('--safe-right', '24px');
        });
    }catch(e){}
});

// PWA install prompt handling
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e)=>{
    e.preventDefault();
    deferredPrompt = e;
    const installBtn = document.getElementById('installBtn');
    if (installBtn) installBtn.style.display = 'inline-flex';
});

const installBtn = document.getElementById('installBtn');
if (installBtn){
    installBtn.addEventListener('click', async (ev)=>{
        if (deferredPrompt){
            deferredPrompt.prompt();
            const choice = await deferredPrompt.userChoice;
            deferredPrompt = null;
            installBtn.style.display = 'none';
        } else {
            // try open native install UI or show message
            alert('If your browser supports install, you should see a prompt.');
        }
    });
}

// RGB toggle button
const rgbToggleBtn = document.getElementById('rgbToggleBtn');
// rgbBorder is defined further down; reuse existing reference
function applyRgbEnabled(enabled){
    try{
        if (!rgbBorder) return;
        if (enabled) rgbBorder.classList.remove('rgb-off');
        else rgbBorder.classList.add('rgb-off');
        localStorage.setItem('rgbEnabled', enabled ? '1' : '0');
    }catch(e){}
}
if (rgbToggleBtn){
    rgbToggleBtn.addEventListener('click', (e)=>{
        e.preventDefault();
        const cur = localStorage.getItem('rgbEnabled') !== '0';
        applyRgbEnabled(!cur);
        const ico = document.getElementById('rgbToggleIcon');
        if (ico) ico.textContent = !cur ? '✨' : '✖️';
    });
    // initialize
    const saved = localStorage.getItem('rgbEnabled');
    const enabled = (saved === null) ? true : (saved !== '0');
    applyRgbEnabled(enabled);
    const ico = document.getElementById('rgbToggleIcon');
    if (ico) ico.textContent = enabled ? '✨' : '✖️';
}

// Register simple service worker for PWA offline support
if ('serviceWorker' in navigator){
    try{ navigator.serviceWorker.register('/static/sw.js'); }catch(e){}
}

async function loadSongs() {
    try {
        const response = await fetch('/api/songs');
        const songs = await response.json();
        currentPlaylist = songs;
        
        if (songs.length > 0) {
            loadSong(0);
        }
    } catch (error) {
        console.error('Error loading songs:', error);
    }
}

// --- Favorites / Like handling ---
const playerLikeBtn = document.getElementById('playerLikeBtn');
const playerLikeIcon = document.getElementById('playerLikeIcon');

async function toggleFavoriteForSongId(songId){
    try{
        const res = await fetch('/favorite', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({song_id: songId}) });
        const data = await res.json();
        if (res.ok && data.ok){
            return data;
        }
    }catch(e){
        console.warn('favorite error', e);
    }
    return null;
}

function updatePlayerLikeIcon(isLiked){
    if (!playerLikeIcon) return;
    playerLikeIcon.src = isLiked ? '/assets/heart_filled.svg' : '/assets/heart_outline.svg';
}

if (playerLikeBtn){
    playerLikeBtn.addEventListener('click', async (e)=>{
        e.preventDefault();
        if (!currentSong) return;
        const resp = await toggleFavoriteForSongId(currentSong.id);
        if (resp) {
            const liked = (resp.action === 'added');
            updatePlayerLikeIcon(liked);
        }
    });
}

// Add like buttons to each card and wire them
function attachCardLikeButtons(){
    const cards = document.querySelectorAll('.card');
    cards.forEach((card, index) => {
        // create like btn if not exists
        if (card.querySelector('.card-like')) return;
        const btn = document.createElement('button');
        btn.className = 'card-like like-button';
        btn.title = 'Like';
        const img = document.createElement('img');
        img.className = 'like-icon';
        img.src = '/assets/heart_outline.svg';
        btn.appendChild(img);
        btn.addEventListener('click', async (e)=>{
            e.stopPropagation();
            // Make sure playlist is loaded
            if (!currentPlaylist || currentPlaylist.length === 0) return;
            const song = currentPlaylist[index % currentPlaylist.length];
            if (!song) return;
            const resp = await toggleFavoriteForSongId(song.id);
            if (resp){
                if (resp.action === 'added') img.src = '/assets/heart_filled.svg';
                else img.src = '/assets/heart_outline.svg';
            }
        });
        card.style.position = 'relative';
        btn.style.position = 'absolute';
        btn.style.top = '8px';
        btn.style.right = '8px';
        card.appendChild(btn);
    });
}

// After loading songs, fetch favorites and update icons
async function markFavorites(){
    try{
        const res = await fetch('/favorites');
        const favs = await res.json();
        // favs expected to be array of song ids
        const favSet = new Set(favs.map(x=>Number(x)));
        // update player icon
        if (currentSong) updatePlayerLikeIcon(favSet.has(currentSong.id));
        // update card icons
        const cards = document.querySelectorAll('.card');
        cards.forEach((card, index)=>{
            const btn = card.querySelector('.card-like img.like-icon');
            if (!btn) return;
            const song = currentPlaylist[index % currentPlaylist.length];
            if (!song) return;
            btn.src = favSet.has(song.id) ? '/assets/heart_filled.svg' : '/assets/heart_outline.svg';
        });
    }catch(e){ console.warn('could not fetch favorites', e); }
}

// call attachCardLikeButtons when cards are present
document.addEventListener('DOMContentLoaded', ()=>{
    attachCardLikeButtons();
});

// --- Voice-activated assistant ---
const assistantBtn = document.getElementById('assistantBtn');
const assistantPanel = document.getElementById('assistantPanel');
const assistantMessages = document.getElementById('assistantMessages');
const assistantInput = document.getElementById('assistantInput');
const assistantSend = document.getElementById('assistantSend');
const assistantMic = document.getElementById('assistantMic');
const listeningIndicator = document.getElementById('listeningIndicator');

let recognition = null;
let listening = false;
let assistantOpen = false;

// Simple client-side canned responses for common music intents.
const cannedHandlers = [
    {
        // greeting
        pattern: /^(hi|hello|hey|hey there)\b/i,
        handle: (q) => ({ answer: 'Hi! I can help you play music, find artists, or recommend tracks. Try commands like "play song one" or "recommend songs".' })
    },
    {
        // what's playing
        pattern: /(what('?s| is) playing|current (song|track))/i,
        handle: (q) => {
            if (currentSong) return { answer: `Currently playing: ${currentSong.title} by ${currentSong.artist}.` };
            return { answer: "Nothing's playing right now. Click a card or say 'play' followed by a song." };
        }
    },
    {
        // play song by name: "play <name>"
        pattern: /\bplay\b\s+(.+)/i,
        handle: (q, m) => {
            const name = m[1].toLowerCase().trim();
            // search local playlist
            for (let i = 0; i < currentPlaylist.length; i++){
                const s = currentPlaylist[i];
                if (s.title.toLowerCase().includes(name) || s.artist.toLowerCase().includes(name)){
                    // play it
                    loadSong(i);
                    play();
                    return { answer: `Playing ${s.title} by ${s.artist}.` };
                }
            }
            return { answer: `I couldn't find '${name}' in the local library. Try a different song or ask me to recommend.` };
        }
    },
    {
        // recommend
        pattern: /(recommend|suggest).*(song|track|music)/i,
        handle: (q) => {
            if (!currentPlaylist || currentPlaylist.length === 0) return { answer: 'I have no tracks loaded to recommend.' };
            // pick 3 random
            const picks = [];
            const ids = new Set();
            while (picks.length < 3 && picks.length < currentPlaylist.length){
                const idx = Math.floor(Math.random()*currentPlaylist.length);
                if (!ids.has(idx)){ ids.add(idx); picks.push(currentPlaylist[idx]); }
            }
            const titles = picks.map(p=>`${p.title} by ${p.artist}`).join('; ');
            return { answer: `Here are some suggestions: ${titles}.` };
        }
    }
];

function addMessage(text, who='bot'){
    if (!assistantMessages) return;
    const div = document.createElement('div');
    div.className = `assistant-message ${who}`;
    div.textContent = text;
    assistantMessages.appendChild(div);
    assistantMessages.scrollTop = assistantMessages.scrollHeight;
}

function toggleAssistant(){
    assistantOpen = !assistantOpen;
    if (!assistantPanel) return;
    assistantPanel.classList.toggle('open', assistantOpen);
    assistantPanel.setAttribute('aria-hidden', (!assistantOpen).toString());
}

assistantBtn && assistantBtn.addEventListener('click', (e)=>{ e.preventDefault(); toggleAssistant(); });

assistantSend && assistantSend.addEventListener('click', async ()=>{
    const q = assistantInput.value.trim();
    if (!q) return;
    addMessage(q, 'user');
    assistantInput.value = '';

    // Check canned handlers first
    for (const h of cannedHandlers){
        const m = q.match(h.pattern);
        if (m){
            try{
                const result = h.handle(q, m);
                if (result && result.answer){
                    addMessage(result.answer, 'bot');
                    speakText(result.answer);
                }
            }catch(e){
                addMessage('Error processing request locally', 'bot');
            }
            return;
        }
    }

    addMessage('Thinking...', 'bot');
    try{
        const res = await fetch('/ai_query', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({query:q})});
        const data = await res.json();
        // remove the 'Thinking...' placeholder
        const placeholders = assistantMessages.querySelectorAll('.assistant-message.bot');
        if(placeholders.length) placeholders[placeholders.length-1].remove();
        if (data.answer) {
            addMessage(data.answer, 'bot');
            speakText(data.answer);
        } else if (data.choices && data.choices[0] && data.choices[0].text) {
            addMessage(data.choices[0].text, 'bot');
            speakText(data.choices[0].text);
        } else {
            addMessage(JSON.stringify(data), 'bot');
        }
    }catch(err){
        addMessage('Error contacting assistant', 'bot');
    }
});

function speakText(text){
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
}

// Setup Web Speech API for activation word detection
function setupRecognition(){
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return null;
    const r = new SpeechRecognition();
    r.continuous = true;
    r.interimResults = true;
    r.lang = 'en-US';

    r.onstart = () => { listening = true; if(listeningIndicator) listeningIndicator.style.display='inline'; };
    r.onend = () => { listening = false; if(listeningIndicator) listeningIndicator.style.display='none'; /* restart to keep listening */ try{ r.start(); }catch(e){} };
    r.onerror = (e) => { console.warn('Speech error', e); };

    let lastTranscript = '';
    r.onresult = (ev) => {
        let transcript = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
            transcript += ev.results[i][0].transcript;
        }
        transcript = transcript.trim();
        // detect activation phrase
        const lower = transcript.toLowerCase();
        if (lower.includes('hey nacho') || lower.includes('hey lets nacho') || lower.includes('hay nacho') || lower.includes('hey nacho.com')){
                // remove activation phrase and treat rest as query
                let q = transcript.replace(/hey\s+nacho|hey\s+lets\s+nacho|hay\s+nacho|hey\s+nacho\.com/i, '').trim();
            toggleAssistant();
            if (q) {
                assistantInput.value = q;
                assistantSend && assistantSend.click();
            } else {
                addMessage('Hi! What would you like to know about music?', 'bot');
            }
        }
        lastTranscript = transcript;
    };
    try{ r.start(); }catch(e){}
    return r;
}

assistantMic && assistantMic.addEventListener('click', (e)=>{
    if (!recognition) recognition = setupRecognition();
    if (!recognition) { addMessage('Voice recognition not supported in this browser', 'bot'); return; }
    // toggle listening manually: if active, stop; otherwise start
    if (listening){ try{ recognition.stop(); }catch(e){} }
    else { try{ recognition.start(); }catch(e){} }
});

// start background recognition for activation phrase if available
try{ recognition = setupRecognition(); }catch(e){ console.warn('No speech recognition'); }

// Girl-bot greeting logic: determine greeting based on local hour
function getTimeGreeting(){
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return { title: 'Good morning', subtitle: "Hope you have a great day!" };
    if (h >= 12 && h < 17) return { title: 'Good afternoon', subtitle: "Hope your day's going well." };
    if (h >= 17 && h < 22) return { title: 'Good evening', subtitle: "Relax and enjoy some music." };
    return { title: 'Good night', subtitle: "Sweet dreams — here's some calm music." };
}

const girlBotBtn = document.getElementById('girlBotBtn');
const girlBotPopup = document.getElementById('girlBotPopup');
const girlBotGreeting = document.getElementById('girlBotGreeting');
const girlBotSubtitle = document.getElementById('girlBotSubtitle');

if (girlBotBtn){
    girlBotBtn.addEventListener('click', (e)=>{
        e.preventDefault();
        if (!girlBotPopup) return;
        const open = girlBotPopup.classList.toggle('open');
        girlBotPopup.setAttribute('aria-hidden', (!open).toString());
        const g = getTimeGreeting();
        if (girlBotGreeting) girlBotGreeting.textContent = g.title;
        if (girlBotSubtitle) girlBotSubtitle.textContent = g.subtitle;
        if (open) {
            // speak greeting
            speakText(g.title + '. ' + g.subtitle);
            // Also open the assistant panel and provide a moment analysis (joke + saying)
            if (!assistantOpen) toggleAssistant();
            const analysis = analyzeMoment();
            addMessage(analysis, 'bot');
            speakText(analysis);
        }
    });
    // show a small greeting once on first load (non-intrusive)
    setTimeout(()=>{
        const g = getTimeGreeting();
        // don't auto-speak on load; just briefly show popup and hide
        if (girlBotPopup){
            girlBotGreeting.textContent = g.title;
            girlBotSubtitle.textContent = g.subtitle;
            girlBotPopup.classList.add('open');
            girlBotPopup.setAttribute('aria-hidden', 'false');
            setTimeout(()=>{ girlBotPopup.classList.remove('open'); girlBotPopup.setAttribute('aria-hidden','true'); }, 3500);
        }
    }, 1200);
}

// --- Moment analysis: jokes and sayings based on time and current context ---
const jokes = [
    "Why did the music teacher go to jail? Because she got caught with too many sharps!",
    "Why do pianists need a ladder? To reach the high notes.",
    "I told my headphones a joke — it couldn't keep a straight face, but it did drop the beat!",
    "Why did the music note break up with the clef? It found them too controlling."
];

const sayings = [
    "Music is the shorthand of emotion.",
    "Let the rhythm move you — even a small step counts.",
    "A good song can be a warm sunrise in your pocket.",
    "When in doubt, dance it out for thirty seconds."
];

function analyzeMoment(){
    const timeGreeting = getTimeGreeting();
    // pick a joke appropriate for the hour (rotate by hour)
    const hour = new Date().getHours();
    const joke = jokes[hour % jokes.length];
    // pick a saying randomly
    const saying = sayings[Math.floor(Math.random()*sayings.length)];

    // look at currentSong to tailor message
    let contextNote = '';
    if (currentSong) {
        if ((currentSong.duration || 0) > 240) contextNote = `You're listening to a longer track (${currentSong.title}) — perfect for focus.`;
        else contextNote = `Enjoying ${currentSong.title} by ${currentSong.artist}? Nice choice.`;
    } else {
        contextNote = 'No song playing — would you like a recommendation?';
    }

    return `${timeGreeting.title}! ${timeGreeting.subtitle} ${contextNote} Here's a little joke: ${joke} Also: ${saying}`;
}

function setupEventListeners() {
    
    playerControlIcons[2].addEventListener('click', togglePlayPause);
    
    playerControlIcons[1].addEventListener('click', playPrevious);

    playerControlIcons[3].addEventListener('click', playNext);
    
    playerControlIcons[0].addEventListener('click', toggleShuffle);
    

    playerControlIcons[4].addEventListener('click', toggleRepeat);
    
    progressBar.addEventListener('input', seekAudio);
    // volume controls
    if (volumeSlider) volumeSlider.addEventListener('input', handleVolumeChange);
    if (volumeButton) volumeButton.addEventListener('click', toggleMute);
    
    audio.addEventListener('timeupdate', updateProgress);
    audio.addEventListener('ended', handleSongEnd);
    audio.addEventListener('loadedmetadata', () => {
        totTimeEl.textContent = formatTime(audio.duration);
        progressBar.max = audio.duration;
    });
}

function setupCardClickListeners() {
    const cards = document.querySelectorAll('.card');
    cards.forEach((card, index) => {
        card.addEventListener('click', () => {
            loadSong(index % currentPlaylist.length);
            play();
        });
    });
}

function loadSong(index) {
    if (index < 0 || index >= currentPlaylist.length) return;
    
    currentIndex = index;
    currentSong = currentPlaylist[index];
    
    audio.src = currentSong.audio;
    
    albumDiv.innerHTML = `
        <div style="display: flex; align-items: center; padding: 0 1rem;">
            <img src="${currentSong.cover}" style="width: 56px; height: 56px; border-radius: 4px; margin-right: 1rem;">
            <div>
                <div style="font-size: 0.875rem; font-weight: 500;">${currentSong.title}</div>
                <div style="font-size: 0.75rem; opacity: 0.7;">${currentSong.artist}</div>
            </div>
        </div>
    `;
    
    totTimeEl.textContent = formatTime(currentSong.duration);
    progressBar.max = currentSong.duration;
}

function togglePlayPause() {
    if (isPlaying) {
        pause();
    } else {
        play();
    }
}

function play() {
    audio.play();
    isPlaying = true;
    playBtn.style.opacity = '1';
    // start visualizers (RGB border + dancer)
    setVisualsPlaying(true);
    // swap play/pause icon
    if (playPauseBtn) { try{ playPauseBtn.src = '/assets/pause.svg'; playPauseBtn.classList.add('playing'); }catch(e){} }
}

function pause() {
    audio.pause();
    isPlaying = false;
    playBtn.style.opacity = '0.7';
    // stop visualizers
    setVisualsPlaying(false);
    if (playPauseBtn) { try{ playPauseBtn.src = '/assets/play.svg'; playPauseBtn.classList.remove('playing'); }catch(e){} }
}

function playNext() {
    if (isShuffle) {
        const randomIndex = Math.floor(Math.random() * currentPlaylist.length);
        loadSong(randomIndex);
    } else {
        const nextIndex = (currentIndex + 1) % currentPlaylist.length;
        loadSong(nextIndex);
    }
    if (isPlaying) play();
}

function playPrevious() {
    if (audio.currentTime > 3) {
        audio.currentTime = 0;
    } else {
        const prevIndex = currentIndex - 1 < 0 ? currentPlaylist.length - 1 : currentIndex - 1;
        loadSong(prevIndex);
        if (isPlaying) play();
    }
}

function toggleShuffle() {
    isShuffle = !isShuffle;
    playerControlIcons[0].style.opacity = isShuffle ? '1' : '0.7';
    if (isShuffle) {
        playerControlIcons[0].style.filter = 'brightness(1.5)';
    } else {
        playerControlIcons[0].style.filter = 'brightness(1)';
    }
}

function toggleRepeat() {
    repeatMode = (repeatMode + 1) % 3;
    const icon = playerControlIcons[4];
    
    if (repeatMode === 0) {
        icon.style.opacity = '0.7';
        icon.style.filter = 'brightness(1)';
    } else {
        icon.style.opacity = '1';
        icon.style.filter = 'brightness(1.5)';
    }
}

function handleSongEnd() {
    if (repeatMode === 2) {
        audio.currentTime = 0;
        play();
    } else if (repeatMode === 1 || currentIndex < currentPlaylist.length - 1) {
        playNext();
    } else {
        pause();
    }
}

function seekAudio(e) {
    audio.currentTime = e.target.value;
}

function updateProgress() {
    if (!isNaN(audio.duration)) {
        progressBar.value = audio.currentTime;
        currTimeEl.textContent = formatTime(audio.currentTime);
    }
}

function formatTime(seconds) {
    if (isNaN(seconds)) return '0:00';
    
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// --- Volume handling ---
// Initialize audio volume from localStorage or default
function initVolume() {
    let saved = localStorage.getItem('playerVolume');
    let vol = 0.8; // default 80%
    if (saved !== null) {
        const num = parseFloat(saved);
        if (!isNaN(num) && num >= 0 && num <= 1) vol = num;
    }
    audio.volume = vol;
    if (volumeSlider) volumeSlider.value = Math.round(vol * 100);
    updateVolumeIcon();
}

function handleVolumeChange(e) {
    const val = Number(e.target.value);
    const vol = Math.min(100, Math.max(0, val)) / 100;
    audio.volume = vol;
    if (audio.muted && vol > 0) audio.muted = false;
    localStorage.setItem('playerVolume', String(vol));
    updateVolumeIcon();
}

function toggleMute() {
    audio.muted = !audio.muted;
    if (!audio.muted && audio.volume === 0) {
        audio.volume = 0.8;
        if (volumeSlider) volumeSlider.value = Math.round(audio.volume * 100);
        localStorage.setItem('playerVolume', String(audio.volume));
    }
    updateVolumeIcon();
}

// Visuals: RGB border + dancing cartoon
const rgbBorder = document.getElementById('rgbBorder');
const dancer = document.getElementById('dancer');

function setVisualsPlaying(playing){
    try{
        if (rgbBorder) rgbBorder.classList.toggle('active', !!playing);
        if (dancer) dancer.classList.toggle('dancing', !!playing);
        // adapt animation speed to volume: louder -> faster
        const vol = (audio && !audio.muted) ? (audio.volume || 0.5) : 0.0;
        const base = 6.0; // border animation base duration
        const borderSpeed = Math.max(1.2, base - vol * 4.5); // seconds
        const dancerSpeed = Math.max(0.45, 1.2 - vol * 0.8); // seconds
        if (rgbBorder) {
            const edges = rgbBorder.querySelectorAll('.rgb-edge');
            edges.forEach(e => { e.style.animationDuration = `${borderSpeed}s`; });
        }
        if (dancer){
            // set CSS variable used by animations
            dancer.style.setProperty('--dance-speed', `${dancerSpeed}s`);
            // add slight per-part phase offsets for a more organic motion
            try{
                const parts = dancer.querySelectorAll('.dancer-body > *');
                parts.forEach((p, i) => {
                    const jitter = (Math.random() * 0.12);
                    p.style.animationDelay = `${(i * 0.06 + jitter).toFixed(3)}s`;
                });
            }catch(e){}
        }
    }catch(e){ console.warn('visuals error', e); }
}

// Keep visuals in sync on timeupdate in case volume changes
audio && audio.addEventListener && audio.addEventListener('volumechange', ()=>{
    if (isPlaying) setVisualsPlaying(true);
});

function updateVolumeIcon() {
    if (!volumeButton) return;
    const img = volumeButton.querySelector('img.volume-icon');
    const vol = audio.muted ? 0 : (audio.volume ?? 0);
    if (!img) return;

    if (vol === 0) {
        img.src = '/assets/volume_muted.svg';
        img.alt = 'muted';
    } else if (vol > 0 && vol <= 0.4) {
        img.src = '/assets/volume_low.svg';
        img.alt = 'low volume';
    } else {
        img.src = '/assets/volume_high.svg';
        img.alt = 'high volume';
    }
}

const createPlaylistBtn = document.querySelectorAll('.box button')[0];
if (createPlaylistBtn) {
    createPlaylistBtn.addEventListener('click', () => {
        alert('Create Playlist feature coming soon!');
    });
}

const browsePodcastsBtn = document.querySelectorAll('.box button')[1];
if (browsePodcastsBtn) {
    browsePodcastsBtn.addEventListener('click', () => {
        alert('Browse Podcasts feature coming soon!');
    });
}

const searchOption = document.querySelectorAll('.nav-option')[1];
if (searchOption) {
    searchOption.addEventListener('click', (e) => {
        e.preventDefault();
        alert('Search feature coming soon!');
    });
}

const libraryOption = document.querySelector('.lib-option');
if (libraryOption) {
    libraryOption.addEventListener('click', (e) => {
        e.preventDefault();
        alert('Your Library feature coming soon!');
    });
}

// --- Profile / Mobile verification (demo) ---
const userAvatar = document.getElementById('userAvatar');
const profileModal = document.getElementById('profileModal');
const closeProfileBtn = document.getElementById('closeProfileBtn');
const verifyMobileBtn = document.getElementById('verifyMobileBtn');
const mobileInput = document.getElementById('mobileInput');
const mobileStatus = document.getElementById('mobileStatus');

function openProfileModal() {
    if (!profileModal) return;
    profileModal.setAttribute('aria-hidden', 'false');
    // load existing mobile
    const user = window.CURRENT_USER || null;
    if (user && user.mobile) {
        mobileInput.value = user.mobile;
        mobileStatus.textContent = user.mobile_verified ? 'Mobile verified' : 'Not verified';
    } else {
        // guest fallback
        const gm = localStorage.getItem('guestMobile');
        const gmv = localStorage.getItem('guestMobileVerified') === 'true';
        mobileInput.value = gm || '';
        mobileStatus.textContent = gmv ? 'Mobile verified (guest)' : 'Not verified';
    }
}

function closeProfileModal() {
    if (!profileModal) return;
    profileModal.setAttribute('aria-hidden', 'true');
}

if (userAvatar) {
    userAvatar.addEventListener('click', (e) => {
        e.preventDefault();
        openProfileModal();
    });
}

if (closeProfileBtn) {
    closeProfileBtn.addEventListener('click', (e) => {
        e.preventDefault();
        closeProfileModal();
    });
}

// Click outside to close
if (profileModal) {
    profileModal.addEventListener('click', (e) => {
        if (e.target === profileModal) closeProfileModal();
    });
}

if (verifyMobileBtn) {
    verifyMobileBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        const mobile = (mobileInput && mobileInput.value) ? mobileInput.value.trim() : '';
        if (!mobile) {
            mobileStatus.textContent = 'Please enter a mobile number';
            return;
        }
        const user = window.CURRENT_USER || null;
        if (user && user.username) {
            // send to server to persist (demo verification)
            try {
                const res = await fetch('/verify_mobile', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mobile })
                });
                const data = await res.json();
                if (res.ok) {
                    mobileStatus.textContent = 'Mobile verified';
                    // update local representation
                    window.CURRENT_USER.mobile = mobile;
                    window.CURRENT_USER.mobile_verified = true;
                } else {
                    mobileStatus.textContent = data.error || 'Verification failed';
                }
            } catch (err) {
                mobileStatus.textContent = 'Network error';
            }
        } else {
            // guest fallback: no backend call, persist locally
            localStorage.setItem('guestMobile', mobile);
            localStorage.setItem('guestMobileVerified', 'true');
            mobileStatus.textContent = 'Mobile verified (guest)';
        }
    });
}

// Update assistant title when site branding changes
document.addEventListener('DOMContentLoaded', ()=>{
    const assistantTitle = document.querySelector('#assistantPanel strong');
    if (assistantTitle) assistantTitle.textContent = 'Lets Nacho.com Assistant';
});

// --- Theme toggle (light / dark) ---
const themeToggleBtn = document.getElementById('themeToggleBtn');
const themeIcon = document.getElementById('themeIcon');

function applyTheme(theme){
    if (!theme) theme = 'dark';
    if (theme === 'light'){
        document.body.classList.add('theme-light');
        document.body.classList.remove('theme-dark');
        if (themeIcon) themeIcon.textContent = '☀️';
        if (themeToggleBtn) themeToggleBtn.setAttribute('aria-pressed','true');
    } else {
        document.body.classList.remove('theme-light');
        document.body.classList.add('theme-dark');
        if (themeIcon) themeIcon.textContent = '🌙';
        if (themeToggleBtn) themeToggleBtn.setAttribute('aria-pressed','false');
    }
    try{ localStorage.setItem('siteTheme', theme); }catch(e){}
}

// Initialize theme on load
document.addEventListener('DOMContentLoaded', ()=>{
    try{
        const saved = localStorage.getItem('siteTheme');
        if (saved === 'light' || saved === 'dark') applyTheme(saved);
        else applyTheme('dark');
    }catch(e){ applyTheme('dark'); }
    if (themeToggleBtn){
        themeToggleBtn.addEventListener('click', (e)=>{
            e.preventDefault();
            const isLight = document.body.classList.contains('theme-light');
            applyTheme(isLight ? 'dark' : 'light');
        });
    }
});