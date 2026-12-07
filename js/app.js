document.addEventListener('DOMContentLoaded', () => {
    const celebrationBanner = document.getElementById('celebrationBanner');
    const cakeBody = document.getElementById('cakeBody');
    const confettiContainer = document.getElementById('confettiContainer');

    const candles = [0, 1, 2];
    let litCandles = [true, true, true];
    let audioCtx = null;
    let isPlayingSong = false;
    let songTimeoutIds = [];
    let activeOscillators = [];
    let analyser = null;
    let blowCounter = 0;

    const NOTES = {
        C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23,
        G4: 392.00, A4: 440.00, Bb4: 466.16, C5: 523.25
    };

    const HAPPY_BIRTHDAY_MELODY = [
        ['C4', 0.3], ['C4', 0.3], ['D4', 0.6], ['C4', 0.6], ['F4', 0.6], ['E4', 1.1],
        ['C4', 0.3], ['C4', 0.3], ['D4', 0.6], ['C4', 0.6], ['G4', 0.6], ['F4', 1.1],
        ['C4', 0.3], ['C4', 0.3], ['C5', 0.6], ['A4', 0.6], ['F4', 0.6], ['E4', 0.6], ['D4', 1.0],
        ['Bb4', 0.3], ['Bb4', 0.3], ['A4', 0.6], ['F4', 0.6], ['G4', 0.6], ['F4', 1.3]
    ];

    function ensureAudioContext() {
        if (!audioCtx) {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            audioCtx = new AudioContextClass();
        }
        if (audioCtx.state === 'suspended') {
            return audioCtx.resume();
        }
        return Promise.resolve();
    }

    function playNote(freq, duration, startTime) {
        if (!audioCtx || !isPlayingSong || audioCtx.state !== 'running') return;

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startTime);

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.exponentialRampToValueAtTime(0.18, startTime + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

        osc.connect(gain);
        gain.connect(audioCtx.destination);

        osc.start(startTime);
        osc.stop(startTime + duration);

        activeOscillators.push(osc);
        osc.onended = () => {
            activeOscillators = activeOscillators.filter(o => o !== osc);
        };
    }

    function startBirthdaySong() {
        if (!litCandles.includes(true)) return;
        stopBirthdaySong();
        isPlayingSong = true;

        function scheduleLoop() {
            if (!isPlayingSong || !litCandles.includes(true)) return;
            if (!audioCtx || audioCtx.state !== 'running') return;

            let currentTime = audioCtx.currentTime + 0.08;
            let totalDuration = 0;

            HAPPY_BIRTHDAY_MELODY.forEach(([note, duration]) => {
                playNote(NOTES[note], duration * 0.9, currentTime);
                currentTime += duration;
                totalDuration += duration;
            });

            const loopId = setTimeout(scheduleLoop, (totalDuration + 0.5) * 1000);
            songTimeoutIds.push(loopId);
        }

        scheduleLoop();
    }

    function stopBirthdaySong() {
        isPlayingSong = false;
        songTimeoutIds.forEach(id => clearTimeout(id));
        songTimeoutIds = [];

        activeOscillators.forEach(osc => {
            try {
                osc.stop();
            } catch (e) {}
        });
        activeOscillators = [];
    }

    async function tryStartAudioNow() {
        await ensureAudioContext();
        if (audioCtx && audioCtx.state === 'running' && !isPlayingSong && litCandles.includes(true)) {
            startBirthdaySong();
        }
    }

    async function setupMicrophone() {
        if (analyser || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
        try {
            await ensureAudioContext();
            const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const source = audioCtx.createMediaStreamSource(micStream);
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);

            detectBlow();
        } catch (err) {
            // Si el usuario no concede permiso o no hay micrófono, se puede apagar con clic
        }
    }

    function detectBlow() {
        if (!analyser) return;

        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        function checkAudioLevel() {
            if (!litCandles.includes(true)) return;

            analyser.getByteFrequencyData(dataArray);

            let sum = 0;
            const lowBins = 25;
            for (let i = 0; i < lowBins; i++) {
                sum += dataArray[i];
            }
            const average = sum / lowBins;

            if (average > 95) {
                shakeFlames(true);
                blowCounter++;

                if (blowCounter >= 12) {
                    extinguishNextCandle();
                    blowCounter = 0;
                }
            } else {
                shakeFlames(false);
                blowCounter = Math.max(0, blowCounter - 1);
            }

            requestAnimationFrame(checkAudioLevel);
        }

        checkAudioLevel();
    }

    function shakeFlames(isBlowing) {
        candles.forEach(index => {
            if (litCandles[index]) {
                const flame = document.getElementById(`flame-${index}`);
                if (isBlowing) {
                    flame.classList.add('wind-shake');
                } else {
                    flame.classList.remove('wind-shake');
                }
            }
        });
    }

    function extinguishCandle(index) {
        if (!litCandles[index]) return;

        litCandles[index] = false;
        const flame = document.getElementById(`flame-${index}`);
        const smoke = document.getElementById(`smoke-${index}`);

        flame.classList.remove('wind-shake');
        flame.classList.add('extinguished');

        smoke.classList.remove('rising');
        void smoke.offsetWidth;
        smoke.classList.add('rising');

        checkAllExtinguished();
    }

    function extinguishNextCandle() {
        const activeIndices = litCandles
            .map((isLit, idx) => (isLit ? idx : -1))
            .filter(idx => idx !== -1);

        if (activeIndices.length > 0) {
            const randomIndex = activeIndices[Math.floor(Math.random() * activeIndices.length)];
            extinguishCandle(randomIndex);
        }
    }

    function checkAllExtinguished() {
        if (!litCandles.includes(true)) {
            // Detiene la música de inmediato al apagar la última vela (sin segundos extra)
            stopBirthdaySong();
            celebrationBanner.classList.add('show');
            cakeBody.classList.add('celebrate-bounce');
            launchConfetti();
        }
    }

    function launchConfetti() {
        const colors = ['#ffd15c', '#ecc0c3', '#b3c7c2', '#f26d5b', '#dfa5aa'];
        for (let i = 0; i < 90; i++) {
            const piece = document.createElement('div');
            piece.classList.add('confetti-piece');
            piece.style.left = `${Math.random() * 100}vw`;
            piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
            piece.style.animationDuration = `${2.2 + Math.random() * 2.5}s`;
            piece.style.animationDelay = `${Math.random() * 0.5}s`;
            confettiContainer.appendChild(piece);

            setTimeout(() => piece.remove(), 5000);
        }
    }

    // Intento al abrir la página
    tryStartAudioNow();
    setupMicrophone();

    // Desbloqueo automático si el navegador suspendió el audio hasta la primera interacción
    const onFirstInteraction = async () => {
        await tryStartAudioNow();
        if (!analyser) {
            await setupMicrophone();
        }
        if (audioCtx && audioCtx.state === 'running') {
            window.removeEventListener('pointerdown', onFirstInteraction);
            window.removeEventListener('keydown', onFirstInteraction);
        }
    };

    window.addEventListener('pointerdown', onFirstInteraction, { passive: true });
    window.addEventListener('keydown', onFirstInteraction, { passive: true });

    document.querySelectorAll('.candle-wrapper').forEach(wrapper => {
        wrapper.addEventListener('click', async (event) => {
            event.stopPropagation();
            await tryStartAudioNow();
            const index = parseInt(wrapper.getAttribute('data-candle'), 10);
            extinguishCandle(index);
        });
    });
});