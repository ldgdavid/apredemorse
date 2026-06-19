// MorseCode Master - Core Logic

// 1. DICCIONARIO DE CÓDIGO MORSE
const MORSE_DICT = {
    'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..', 'E': '.', 'F': '..-.', 'G': '--.', 'H': '....',
    'I': '..', 'J': '.---', 'K': '-.-', 'L': '.-..', 'M': '--', 'N': '-.', 'O': '---', 'P': '.--.',
    'Q': '--.-', 'R': '.-.', 'S': '...', 'T': '-', 'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-',
    'Y': '-.--', 'Z': '--..',
    '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....',
    '6': '-....', '7': '--...', '8': '---..', '9': '----.', '0': '-----',
    '.': '.-.-.-', ',': '--..--', '?': '..--..', '\'': '.----.', '!': '-.-.--',
    '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...',
    ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', '_': '..--.-',
    '"': '.-..-.', '@': '.--.-.'
};

// Crear diccionario inverso para decodificación
const REVERSE_MORSE_DICT = {};
for (const [key, value] of Object.entries(MORSE_DICT)) {
    REVERSE_MORSE_DICT[value] = key;
}

// 2. CONFIGURACIÓN Y ESTADO GLOBAL
const settings = {
    speed: 15,       // WPM (Words per minute)
    frequency: 650,  // Hz
    volume: 80,      // %
    audioEnabled: true
};

// Variables del Audio Web
let audioCtx = null;
let mainGainNode = null;
let currentOscillators = []; // Lista para detener reproducción en curso
let playTimeoutIds = [];     // Ids de timeouts para visualizaciones de audio

// Inicializar Web Audio API en respuesta a interacción
function initAudio() {
    if (audioCtx) return;
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContextClass();
        mainGainNode = audioCtx.createGain();
        mainGainNode.gain.setValueAtTime(settings.volume / 100, audioCtx.currentTime);
        mainGainNode.connect(audioCtx.destination);
    } catch (e) {
        console.error("Web Audio API no es compatible con este navegador", e);
    }
}

// Asegurar que el AudioContext esté activo (por políticas de autoplay del navegador)
function resumeAudioContext() {
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

// 3. GENERADOR DE BEETS Y REPRODUCTOR MORSE
function stopAudio() {
    // Detener osciladores activos
    currentOscillators.forEach(osc => {
        try { osc.stop(); } catch(e) {}
    });
    currentOscillators = [];
    
    // Limpiar timeouts de animaciones de reproducción
    playTimeoutIds.forEach(id => clearTimeout(id));
    playTimeoutIds = [];
    
    // Quitar animaciones de ondas de sonido en la UI
    document.querySelectorAll('.sound-wave-container').forEach(c => c.classList.remove('playing'));
    document.querySelectorAll('.dict-card').forEach(c => c.classList.remove('playing'));
    
    const playBtn = document.getElementById('playMorseBtn');
    const stopBtn = document.getElementById('stopMorseBtn');
    if (playBtn && stopBtn) {
        playBtn.classList.remove('hidden');
        stopBtn.classList.add('hidden');
    }
}

// Reproducir un pitido en un tiempo y con una duración determinada
function scheduleBeep(startTime, duration, frequency, volume) {
    if (!settings.audioEnabled || !audioCtx) return null;
    
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, startTime);
    
    // Rampas de volumen para evitar chasquidos (clics de audio)
    gainNode.gain.setValueAtTime(0, startTime);
    gainNode.gain.linearRampToValueAtTime(volume, startTime + 0.005);
    gainNode.gain.setValueAtTime(volume, startTime + duration - 0.005);
    gainNode.gain.linearRampToValueAtTime(0, startTime + duration);
    
    osc.connect(gainNode);
    gainNode.connect(mainGainNode);
    
    osc.start(startTime);
    osc.stop(startTime + duration);
    
    currentOscillators.push(osc);
    return osc;
}

// Reproducir una secuencia de código Morse
function playMorseString(morseStr, onStart = null, onEnd = null) {
    stopAudio();
    resumeAudioContext();
    
    if (!audioCtx) return;
    
    const wpm = parseInt(settings.speed);
    const dotTime = 1.2 / wpm; // duración de un punto en segundos
    const freq = parseInt(settings.frequency);
    const vol = settings.audioEnabled ? (parseInt(settings.volume) / 100) : 0;
    
    let time = audioCtx.currentTime + 0.05; // pequeño retardo inicial
    
    if (onStart) onStart();
    
    // Recorrer caracteres del morse
    for (let i = 0; i < morseStr.length; i++) {
        const char = morseStr[i];
        
        if (char === '.') {
            scheduleBeep(time, dotTime, freq, vol);
            time += dotTime; // duración de emisión
            time += dotTime; // espacio entre elementos de la misma letra
        } else if (char === '-') {
            scheduleBeep(time, dotTime * 3, freq, vol);
            time += dotTime * 3; // duración de emisión
            time += dotTime; // espacio entre elementos de la misma letra
        } else if (char === ' ') {
            // Un espacio en código morse indica cambio de letra.
            // La separación estándar es 3 unidades. Como ya añadimos 1 unidad al final del punto/raya, añadimos 2 más.
            time += dotTime * 2;
        } else if (char === '/' || char === '   ') {
            // Cambio de palabra.
            // Separación estándar es 7 unidades. Como ya añadimos 1, añadimos 6 unidades más.
            time += dotTime * 6;
        }
    }
    
    // Programar la finalización del sonido
    const totalDurationMs = (time - audioCtx.currentTime) * 1000;
    const endTimeout = setTimeout(() => {
        if (onEnd) onEnd();
        stopAudio();
    }, totalDurationMs);
    
    playTimeoutIds.push(endTimeout);
}

// Sonido rápido de retroalimentación en la academia (Acierto / Error)
function playFeedbackSound(isCorrect) {
    resumeAudioContext();
    if (!audioCtx || !settings.audioEnabled) return;
    
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode);
    gainNode.connect(mainGainNode);
    
    if (isCorrect) {
        // Tono ascendente feliz
        osc.frequency.setValueAtTime(523.25, now); // C5
        osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
        gainNode.gain.setValueAtTime(0, now);
        gainNode.gain.linearRampToValueAtTime(0.3, now + 0.01);
        gainNode.gain.setValueAtTime(0.3, now + 0.16);
        gainNode.gain.linearRampToValueAtTime(0, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
    } else {
        // Tono bajo triste (zumbador)
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, now);
        gainNode.gain.setValueAtTime(0, now);
        gainNode.gain.linearRampToValueAtTime(0.4, now + 0.01);
        gainNode.gain.setValueAtTime(0.4, now + 0.25);
        gainNode.gain.linearRampToValueAtTime(0, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
    }
}

// 4. TRADUCCIÓN: TEXTO <=> MORSE
function translateTextToMorse(text) {
    return text
        .toUpperCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // quitar acentos
        .split('')
        .map(char => {
            if (char === ' ') return '/'; // separador de palabras
            return MORSE_DICT[char] || '';
        })
        .filter(morse => morse !== '')
        .join(' ');
}

function translateMorseToText(morse) {
    return morse
        .trim()
        .split(/\s{3,}|\//) // dividir por 3 o más espacios o diagonal
        .map(word => {
            return word
                .split(' ')
                .map(char => REVERSE_MORSE_DICT[char] || '?')
                .join('');
        })
        .join(' ');
}

// ==========================================================================
// SECCIÓN A: GUÍA INTERACTIVA (DICCIONARIO)
// ==========================================================================
function renderDictionary(filter = 'all') {
    const grid = document.getElementById('dictionaryGrid');
    grid.innerHTML = '';
    
    for (const [char, morse] of Object.entries(MORSE_DICT)) {
        if (char === ' ') continue;
        
        // Aplicar filtros
        const isLetter = /^[A-ZÑ]$/.test(char);
        const isNumber = /^[0-9]$/.test(char);
        
        if (filter === 'letters' && !isLetter) continue;
        if (filter === 'numbers' && !isNumber) continue;
        if (filter === 'punctuation' && (isLetter || isNumber)) continue;
        
        const card = document.createElement('div');
        card.className = 'dict-card';
        card.dataset.char = char;
        card.dataset.morse = morse;
        
        card.innerHTML = `
            <div class="dict-char">${char}</div>
            <div class="dict-morse">${morse}</div>
            <div class="play-hint">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <polygon points="5 3 19 12 5 21 5 3"/>
                </svg>
            </div>
        `;
        
        card.addEventListener('click', () => {
            resumeAudioContext();
            card.classList.add('playing');
            playMorseString(morse, null, () => {
                card.classList.remove('playing');
            });
        });
        
        grid.appendChild(card);
    }
}

// Configurar los filtros de la guía
document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        renderDictionary(e.target.dataset.filter);
    });
});

// ==========================================================================
// SECCIÓN B: TRADUCTOR
// ==========================================================================
const textInput = document.getElementById('textInput');
const morseInput = document.getElementById('morseInput');

// Traducir texto normal a morse cuando el usuario escribe
textInput.addEventListener('input', () => {
    const val = textInput.value;
    morseInput.value = translateTextToMorse(val);
});

// Traducir morse a texto normal cuando el usuario escribe
morseInput.addEventListener('input', () => {
    // Permitir solo caracteres válidos: puntos, rayas, espacios, diagonales
    let val = morseInput.value.replace(/[^.\-\s\/]/g, '');
    morseInput.value = val;
    textInput.value = translateMorseToText(val);
});

// Botones de acciones en el traductor
document.getElementById('clearTextBtn').addEventListener('click', () => {
    textInput.value = '';
    morseInput.value = '';
    stopAudio();
});

document.getElementById('clearMorseBtn').addEventListener('click', () => {
    textInput.value = '';
    morseInput.value = '';
    stopAudio();
});

document.getElementById('copyTextBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(textInput.value);
    showTempBtnGlow(document.getElementById('copyTextBtn'));
});

document.getElementById('copyMorseBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(morseInput.value);
    showTempBtnGlow(document.getElementById('copyMorseBtn'));
});

// Botón de reproducción del traductor
const playMorseBtn = document.getElementById('playMorseBtn');
const stopMorseBtn = document.getElementById('stopMorseBtn');

playMorseBtn.addEventListener('click', () => {
    const code = morseInput.value;
    if (!code) return;
    
    playMorseBtn.classList.add('hidden');
    stopMorseBtn.classList.remove('hidden');
    
    playMorseString(code, null, () => {
        playMorseBtn.classList.remove('hidden');
        stopMorseBtn.classList.add('hidden');
    });
});

stopMorseBtn.addEventListener('click', stopAudio);

function showTempBtnGlow(btn) {
    btn.style.color = 'var(--color-cyan)';
    setTimeout(() => {
        btn.style.color = '';
    }, 1000);
}

// ==========================================================================
// SECCIÓN C: ACADEMIA (APRENDIZAJE Y RETOS)
// ==========================================================================

// Configuración de niveles de la academia
const ACADEMY_LEVELS = [
    { name: "Nivel 1: Letras Básicas", chars: ['E', 'T', 'I', 'M'], words: [] },
    { name: "Nivel 2: Letras Frecuentes", chars: ['A', 'N', 'S', 'O'], words: [] },
    { name: "Nivel 3: Consonantes Cortas", chars: ['D', 'R', 'U', 'K'], words: [] },
    { name: "Nivel 4: Letras Medianas", chars: ['G', 'W', 'H', 'B'], words: [] },
    { name: "Nivel 5: Letras Complejas", chars: ['C', 'L', 'F', 'P'], words: [] },
    { name: "Nivel 6: Letras Raras", chars: ['J', 'Q', 'V', 'X', 'Y', 'Z'], words: [] },
    { name: "Nivel 7: Todo el Alfabeto", chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), words: [] },
    { name: "Nivel 8: Números", chars: '0123456789'.split(''), words: [] },
    { name: "Nivel 9: Palabras Cortas", chars: [], words: ['SOS', 'HOLA', 'SOL', 'MAR', 'LUZ', 'MESA', 'ROSA', 'GATO', 'MORSE', 'TELE'] },
    { name: "Nivel 10: Palabras Avanzadas", chars: [], words: ['TELEGRAFO', 'ACADEMIA', 'APRENDER', 'TRANSMISION', 'RADIO', 'ESPACIO', 'CODIGO', 'SATELITE', 'NUEVO'] }
];

let gameState = {
    active: false,
    levelIndex: 0,
    mode: 'listen', // 'listen' (escucha) o 'read' (escritura)
    currentQuestionIndex: 0,
    questionsCount: 10,
    points: 0,
    streak: 0,
    correctCount: 0,
    questionsList: [],
    currentQuestion: null,
    answered: false
};

const startPracticeBtn = document.getElementById('startPracticeBtn');
const exitPracticeBtn = document.getElementById('exitPracticeBtn');
const submitAnswerBtn = document.getElementById('submitAnswerBtn');
const nextChallengeBtn = document.getElementById('nextChallengeBtn');
const textAnswerInput = document.getElementById('textAnswerInput');
const morseInputPreview = document.getElementById('morseInputPreview');
const feedbackMessage = document.getElementById('feedbackMessage');

// Iniciar entrenamiento
startPracticeBtn.addEventListener('click', () => {
    resumeAudioContext();
    const lvlIdx = parseInt(document.getElementById('levelSelect').value);
    const mode = document.querySelector('input[name="practiceMode"]:checked').value;
    
    initGame(lvlIdx, mode);
});

// Cambiar estilo de la tarjeta de selección del modo al hacer clic
document.querySelectorAll('.radio-card').forEach(card => {
    card.addEventListener('click', () => {
        document.querySelectorAll('.radio-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
    });
});

function initGame(levelIndex, mode) {
    gameState.active = true;
    gameState.levelIndex = levelIndex;
    gameState.mode = mode;
    gameState.currentQuestionIndex = 0;
    gameState.points = 0;
    gameState.streak = 0;
    gameState.correctCount = 0;
    gameState.questionsList = generateQuestions(levelIndex, gameState.questionsCount);
    
    document.getElementById('academySetup').classList.add('hidden');
    document.getElementById('academyResults').classList.add('hidden');
    document.getElementById('academyGame').classList.remove('hidden');
    
    document.getElementById('gameLevelName').innerText = ACADEMY_LEVELS[levelIndex].name;
    updateGameStats();
    
    loadQuestion();
}

function generateQuestions(levelIndex, count) {
    const lvl = ACADEMY_LEVELS[levelIndex];
    const list = [];
    const pool = lvl.chars.length > 0 ? lvl.chars : lvl.words;
    
    for (let i = 0; i < count; i++) {
        // Seleccionar aleatorio del pool de letras/palabras
        const text = pool[Math.floor(Math.random() * pool.length)];
        const morse = translateTextToMorse(text);
        list.push({ text, morse });
    }
    return list;
}

function updateGameStats() {
    document.getElementById('gamePoints').innerText = gameState.points;
    document.getElementById('gameStreak').innerText = `🔥 ${gameState.streak}`;
    
    const progressPercent = (gameState.currentQuestionIndex / gameState.questionsCount) * 100;
    document.getElementById('gameProgressBar').style.width = `${progressPercent}%`;
}

function loadQuestion() {
    stopAudio();
    gameState.answered = false;
    gameState.currentQuestion = gameState.questionsList[gameState.currentQuestionIndex];
    
    // Limpiar campos y feedback
    textAnswerInput.value = '';
    morseInputPreview.innerText = '';
    feedbackMessage.innerText = '';
    feedbackMessage.className = 'feedback-msg';
    
    submitAnswerBtn.classList.remove('hidden');
    nextChallengeBtn.classList.add('hidden');
    
    // Configurar interfaz según modo
    if (gameState.mode === 'listen') {
        document.getElementById('challengeListenArea').classList.remove('hidden');
        document.getElementById('challengeReadArea').classList.add('hidden');
        
        document.getElementById('textAnswerContainer').classList.remove('hidden');
        document.getElementById('morseAnswerContainer').classList.add('hidden');
        
        textAnswerInput.focus();
        
        // Reproducir sonido automáticamente con retardo pequeño
        setTimeout(playChallengeSound, 500);
    } else {
        document.getElementById('challengeListenArea').classList.add('hidden');
        document.getElementById('challengeReadArea').classList.remove('hidden');
        
        document.getElementById('challengeWord').innerText = gameState.currentQuestion.text;
        
        document.getElementById('textAnswerContainer').classList.add('hidden');
        document.getElementById('morseAnswerContainer').classList.remove('hidden');
    }
}

function playChallengeSound() {
    const wave = document.querySelector('.sound-wave-container');
    playMorseString(gameState.currentQuestion.morse, 
        () => wave.classList.add('playing'), 
        () => wave.classList.remove('playing')
    );
}

document.getElementById('replayChallengeBtn').addEventListener('click', playChallengeSound);

// Keypad Morse virtual
document.querySelectorAll('.btn-morse-key[data-type]').forEach(btn => {
    btn.addEventListener('click', () => {
        if (gameState.answered) return;
        resumeAudioContext();
        
        const symbol = btn.dataset.type;
        morseInputPreview.innerText += symbol;
        
        // Pitido rápido cuando se presiona el botón virtual
        if (settings.audioEnabled && audioCtx) {
            const freq = parseInt(settings.frequency);
            const wpm = parseInt(settings.speed);
            const dotTime = 1.2 / wpm;
            const vol = parseInt(settings.volume) / 100;
            const duration = symbol === '.' ? dotTime : dotTime * 3;
            if (symbol !== ' ') {
                scheduleBeep(audioCtx.currentTime, duration, freq, vol);
            }
        }
    });
});

document.getElementById('btnMorseBackspace').addEventListener('click', () => {
    if (gameState.answered) return;
    let current = morseInputPreview.innerText;
    if (current.length > 0) {
        morseInputPreview.innerText = current.slice(0, -1);
    }
});

// Soporte de teclado físico en el modo Escritura
window.addEventListener('keydown', (e) => {
    if (!gameState.active || gameState.answered) return;
    
    // Solo cuando el campo de texto Morse está activo
    if (gameState.mode === 'read') {
        if (e.key === '.') {
            document.getElementById('btnMorseDot').click();
            e.preventDefault();
        } else if (e.key === '-' || e.key === '_') {
            document.getElementById('btnMorseDash').click();
            e.preventDefault();
        } else if (e.key === ' ') {
            document.getElementById('btnMorseSpace').click();
            e.preventDefault();
        } else if (e.key === 'Backspace') {
            document.getElementById('btnMorseBackspace').click();
            e.preventDefault();
        } else if (e.key === 'Enter') {
            submitAnswerBtn.click();
            e.preventDefault();
        }
    } else {
        // En modo escucha, enviar con Enter
        if (e.key === 'Enter') {
            submitAnswerBtn.click();
        }
    }
});

// Validar la respuesta dada
submitAnswerBtn.addEventListener('click', () => {
    if (gameState.answered) return;
    
    let userAnswer = '';
    let correctAnswer = '';
    
    if (gameState.mode === 'listen') {
        userAnswer = textAnswerInput.value.trim().toUpperCase();
        correctAnswer = gameState.currentQuestion.text.toUpperCase();
    } else {
        // Quitar diagonales y espacios múltiples extras para validar morse con más holgura
        userAnswer = morseInputPreview.innerText.trim().replace(/\s+/g, ' ');
        correctAnswer = gameState.currentQuestion.morse.trim();
    }
    
    gameState.answered = true;
    submitAnswerBtn.classList.add('hidden');
    nextChallengeBtn.classList.remove('hidden');
    
    if (userAnswer === correctAnswer) {
        // Respuesta Correcta
        gameState.correctCount++;
        gameState.streak++;
        const addedPoints = 10 + Math.min(gameState.streak, 5) * 2; // Puntos dinámicos por racha
        gameState.points += addedPoints;
        
        feedbackMessage.innerText = `¡Correcto! +${addedPoints} pts`;
        feedbackMessage.className = 'feedback-msg correct';
        playFeedbackSound(true);
    } else {
        // Respuesta Incorrecta
        gameState.streak = 0;
        
        let correctDisplay = gameState.mode === 'listen' ? correctAnswer : correctAnswer;
        feedbackMessage.innerText = `Incorrecto. La respuesta era: "${correctDisplay}"`;
        feedbackMessage.className = 'feedback-msg wrong';
        playFeedbackSound(false);
    }
    
    updateGameStats();
});

// Siguiente pregunta
nextChallengeBtn.addEventListener('click', () => {
    gameState.currentQuestionIndex++;
    if (gameState.currentQuestionIndex < gameState.questionsCount) {
        loadQuestion();
    } else {
        showLevelResults();
    }
});

// Mostrar los resultados al terminar el nivel
function showLevelResults() {
    stopAudio();
    gameState.active = false;
    document.getElementById('academyGame').classList.add('hidden');
    document.getElementById('academyResults').classList.remove('hidden');
    
    const accuracy = Math.round((gameState.correctCount / gameState.questionsCount) * 100);
    document.getElementById('resultsAccuracy').innerText = `${accuracy}%`;
    document.getElementById('resultsPoints').innerText = `+${gameState.points}`;
    
    if (accuracy >= 90) {
        document.getElementById('resultsSummary').innerText = "🏆 ¡Excelente trabajo! Eres un experto telegrafista.";
    } else if (accuracy >= 60) {
        document.getElementById('resultsSummary').innerText = "👍 ¡Buen intento! Con un poco más de práctica dominarás este nivel.";
    } else {
        document.getElementById('resultsSummary').innerText = "😅 ¡Sigue practicando! La constancia hace al maestro.";
    }
    
    // Habilitar botón de siguiente nivel si aprobó con más del 60%
    const nextLvlBtn = document.getElementById('resultsNextLevelBtn');
    if (accuracy >= 60 && gameState.levelIndex < ACADEMY_LEVELS.length - 1) {
        nextLvlBtn.classList.remove('hidden');
    } else {
        nextLvlBtn.classList.add('hidden');
    }
}

// Botones de acción en resultados
document.getElementById('resultsRetryBtn').addEventListener('click', () => {
    initGame(gameState.levelIndex, gameState.mode);
});

document.getElementById('resultsNextLevelBtn').addEventListener('click', () => {
    initGame(gameState.levelIndex + 1, gameState.mode);
});

document.getElementById('resultsSetupBtn').addEventListener('click', () => {
    document.getElementById('academyResults').classList.add('hidden');
    document.getElementById('academySetup').classList.remove('hidden');
});

exitPracticeBtn.addEventListener('click', () => {
    stopAudio();
    gameState.active = false;
    document.getElementById('academyGame').classList.add('hidden');
    document.getElementById('academySetup').classList.remove('hidden');
});


// ==========================================================================
// SECCIÓN D: MANIPULADOR DE TELÉGRAFO (TELETIPO SANDBOX)
// ==========================================================================
const telegraphKey = document.getElementById('telegraphKey');
const telegraphStatus = document.getElementById('telegraphStatus');
const telegraphMorseStream = document.getElementById('telegraphMorseStream');
const telegraphTextStream = document.getElementById('telegraphTextStream');

let keyPressStartTime = 0;
let keyIsPressed = false;
let telegraphOscillator = null;
let telegraphGainNode = null;
let silenceStartTime = Date.now();
let telegraphTimerId = null;

let currentLetterMorse = ''; // Búfer de la letra que se está tecleando (ej. ".-")

function startTelegraphTone() {
    resumeAudioContext();
    if (!audioCtx) return;
    
    // Detener tono anterior si existe
    stopTelegraphTone();
    
    telegraphOscillator = audioCtx.createOscillator();
    telegraphGainNode = audioCtx.createGain();
    
    telegraphOscillator.type = 'sine';
    telegraphOscillator.frequency.setValueAtTime(settings.frequency, audioCtx.currentTime);
    
    // Suavizado inicial
    telegraphGainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    telegraphGainNode.gain.linearRampToValueAtTime(settings.volume / 100, audioCtx.currentTime + 0.005);
    
    telegraphOscillator.connect(telegraphGainNode);
    telegraphGainNode.connect(mainGainNode);
    
    telegraphOscillator.start();
    
    telegraphStatus.innerText = "TRASMITIENDO";
    telegraphStatus.classList.add('transmitting');
}

function stopTelegraphTone() {
    if (telegraphOscillator) {
        const stopTime = audioCtx.currentTime;
        try {
            telegraphGainNode.gain.setValueAtTime(telegraphGainNode.gain.value, stopTime);
            telegraphGainNode.gain.linearRampToValueAtTime(0, stopTime + 0.005);
            
            // Detener el oscilador después de la rampa de apagado
            const osc = telegraphOscillator;
            setTimeout(() => {
                try { osc.stop(); } catch(e) {}
            }, 10);
        } catch (e) {}
        
        telegraphOscillator = null;
        telegraphGainNode = null;
    }
    
    telegraphStatus.innerText = "ESPERANDO SEÑAL";
    telegraphStatus.classList.remove('transmitting');
}

// Evento de presionar tecla de telégrafo (Ratón/Touch)
function handleTelegraphPress(e) {
    if (e) e.preventDefault();
    if (keyIsPressed) return;
    
    keyIsPressed = true;
    telegraphKey.classList.add('pressed');
    keyPressStartTime = Date.now();
    
    // Detener temporizador de silencio ya que el usuario está tecleando
    if (telegraphTimerId) {
        clearInterval(telegraphTimerId);
        telegraphTimerId = null;
    }
    
    startTelegraphTone();
}

// Evento de liberar tecla de telégrafo
function handleTelegraphRelease(e) {
    if (e) e.preventDefault();
    if (!keyIsPressed) return;
    
    keyIsPressed = false;
    telegraphKey.classList.remove('pressed');
    stopTelegraphTone();
    
    const duration = Date.now() - keyPressStartTime;
    silenceStartTime = Date.now();
    
    // Umbral de velocidad adaptativo según WPM de configuración
    const wpm = parseInt(settings.speed);
    const dotDurationThreshold = (1.2 / wpm) * 1000; // Ej: a 15WPM es ~80ms.
    
    // El punto/raya se decide por duración de la pulsación
    // Si la pulsación es muy corta (p. ej. menos de 1.8 veces el punto) es un punto, si no, raya
    const symbol = duration < (dotDurationThreshold * 1.8) ? '.' : '-';
    
    currentLetterMorse += symbol;
    telegraphMorseStream.innerText += symbol;
    
    // Iniciar temporizador de silencio para detectar espacios
    startSilenceTimer();
}

// Temporizador para detectar pausas e introducir espacios/decodificar
function startSilenceTimer() {
    if (telegraphTimerId) clearInterval(telegraphTimerId);
    
    const wpm = parseInt(settings.speed);
    const dotDuration = (1.2 / wpm) * 1000;
    
    const charSpaceThreshold = dotDuration * 2.5; // Espacio entre letras
    const wordSpaceThreshold = dotDuration * 5.5; // Espacio entre palabras
    
    let charSpaceAdded = false;
    let wordSpaceAdded = false;
    
    telegraphTimerId = setInterval(() => {
        const silenceTime = Date.now() - silenceStartTime;
        
        if (silenceTime >= charSpaceThreshold && !charSpaceAdded && currentLetterMorse.length > 0) {
            // Se detectó pausa suficiente para completar una letra
            const letter = REVERSE_MORSE_DICT[currentLetterMorse] || '?';
            
            telegraphTextStream.innerText += letter;
            
            // Añadir un espacio visual en el flujo Morse para separar caracteres
            telegraphMorseStream.innerText += ' ';
            
            currentLetterMorse = ''; // limpiar búfer de letra
            charSpaceAdded = true;
        }
        
        if (silenceTime >= wordSpaceThreshold && !wordSpaceAdded) {
            // Se detectó pausa suficiente para completar una palabra
            if (telegraphTextStream.innerText.length > 0 && !telegraphTextStream.innerText.endsWith(' ')) {
                telegraphTextStream.innerText += ' ';
                telegraphMorseStream.innerText += '/ ';
            }
            wordSpaceAdded = true;
            
            // Detener el temporizador una vez detectado el espacio de palabra para ahorrar CPU
            clearInterval(telegraphTimerId);
            telegraphTimerId = null;
        }
    }, 50);
}

// Asignar listeners del telégrafo
telegraphKey.addEventListener('mousedown', handleTelegraphPress);
telegraphKey.addEventListener('mouseup', handleTelegraphRelease);
telegraphKey.addEventListener('mouseleave', handleTelegraphRelease);

telegraphKey.addEventListener('touchstart', handleTelegraphPress, { passive: false });
telegraphKey.addEventListener('touchend', handleTelegraphRelease, { passive: false });
telegraphKey.addEventListener('touchcancel', handleTelegraphRelease, { passive: false });

// Tecla física (Barra espaciadora) para telégrafo
window.addEventListener('keydown', (e) => {
    // Solo si la pestaña activa es la del telégrafo y no se está digitando en un input
    const activeTab = document.querySelector('.tab-link.active').dataset.tab;
    if (activeTab === 'telegraph' && e.key === ' ' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
        handleTelegraphPress();
        e.preventDefault(); // Evitar scroll de página al presionar espacio
    }
});

window.addEventListener('keyup', (e) => {
    const activeTab = document.querySelector('.tab-link.active').dataset.tab;
    if (activeTab === 'telegraph' && e.key === ' ') {
        handleTelegraphRelease();
        e.preventDefault();
    }
});

// Limpiar simulador de telégrafo
document.getElementById('clearTelegraphBtn').addEventListener('click', () => {
    stopTelegraphTone();
    if (telegraphTimerId) {
        clearInterval(telegraphTimerId);
        telegraphTimerId = null;
    }
    currentLetterMorse = '';
    telegraphMorseStream.innerText = '';
    telegraphTextStream.innerText = '';
});


// ==========================================================================
// SECCIÓN E: DIÁLOGOS, AJUSTES Y PESTAÑAS GENERALES
// ==========================================================================

// Manejo de Configuración
const settingsModal = document.getElementById('settingsModal');
const openSettingsBtn = document.getElementById('openSettingsBtn');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
const audioToggle = document.getElementById('audioToggle');
const volumeIcon = document.getElementById('volumeIcon');

const speedRange = document.getElementById('speedRange');
const speedVal = document.getElementById('speedVal');
const freqRange = document.getElementById('freqRange');
const freqVal = document.getElementById('freqVal');
const volumeRange = document.getElementById('volumeRange');
const volumeVal = document.getElementById('volumeVal');

// Sincronizar UI de rangos
speedRange.addEventListener('input', () => speedVal.innerText = speedRange.value);
freqRange.addEventListener('input', () => freqVal.innerText = freqRange.value);
volumeRange.addEventListener('input', () => volumeVal.innerText = volumeRange.value);

openSettingsBtn.addEventListener('click', () => {
    // Cargar valores actuales en controles
    speedRange.value = settings.speed;
    speedVal.innerText = settings.speed;
    freqRange.value = settings.frequency;
    freqVal.innerText = settings.frequency;
    volumeRange.value = settings.volume;
    volumeVal.innerText = settings.volume;
    
    settingsModal.classList.add('active');
});

function closeModal() {
    settingsModal.classList.remove('active');
}

closeSettingsBtn.addEventListener('click', closeModal);
settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeModal();
});

saveSettingsBtn.addEventListener('click', () => {
    settings.speed = parseInt(speedRange.value);
    settings.frequency = parseInt(freqRange.value);
    settings.volume = parseInt(volumeRange.value);
    
    // Actualizar gainNode principal si existe
    if (mainGainNode && audioCtx) {
        mainGainNode.gain.setValueAtTime(settings.volume / 100, audioCtx.currentTime);
    }
    
    closeModal();
});

// Activar/Desactivar Audio Global
audioToggle.addEventListener('click', () => {
    settings.audioEnabled = !settings.audioEnabled;
    if (settings.audioEnabled) {
        audioToggle.classList.remove('muted');
        audioToggle.querySelector('span').innerText = 'Audio Activo';
        volumeIcon.innerHTML = `
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>
        `;
    } else {
        stopAudio();
        audioToggle.classList.add('muted');
        audioToggle.querySelector('span').innerText = 'Audio Silenciado';
        volumeIcon.innerHTML = `
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
            <line x1="23" y1="9" x2="17" y2="15"/>
            <line x1="17" y1="9" x2="23" y2="15"/>
        `;
    }
});

// Control de navegación de pestañas
document.querySelectorAll('.tab-link').forEach(link => {
    link.addEventListener('click', () => {
        stopAudio();
        
        // Quitar estado activo de todos los enlaces y paneles
        document.querySelectorAll('.tab-link').forEach(l => l.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        
        // Añadir activo al enlace seleccionado
        link.classList.add('active');
        
        // Mostrar panel correspondiente
        const targetTab = link.dataset.tab;
        document.getElementById(targetTab).classList.add('active');
        
        // Foco automático e inicializaciones específicas de la pestaña
        if (targetTab === 'guide') {
            renderDictionary(document.querySelector('.filter-btn.active').dataset.filter);
        } else if (targetTab === 'translator') {
            textInput.focus();
        } else if (targetTab === 'academy') {
            if (gameState.active && !gameState.answered) {
                if (gameState.mode === 'listen') textInput.focus();
            }
        }
    });
});

// Inicialización de la aplicación al cargar
window.addEventListener('DOMContentLoaded', () => {
    renderDictionary('all');
});
