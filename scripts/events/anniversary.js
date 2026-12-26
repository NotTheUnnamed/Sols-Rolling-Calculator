(() => {
    'use strict';
    const launcher = document.getElementById('anniversary-launcher');
    const dialog = document.getElementById('anniversary');
    const stage = dialog.querySelector('.anniversary-stage');
    const roster = dialog.querySelector('.anniversary-roster');
    const audio = dialog.querySelector('audio');
    const credits = document.getElementById('anniversary-credits');
    const canvas = dialog.querySelector('canvas');
    const context = canvas.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const { team, artists } = AnniversaryCredits;
    const duration = 23.92;
    const closingSeconds = 7;
    const rollEnd = () => (Number.isFinite(audio.duration) ? audio.duration : duration) - closingSeconds;
    const syncMusic = () => {
        synchronizeBackgroundRouting(document.getElementById('ambientMusic'));
        syncAdoConcertMusic();
    };
    for (const event of ['playing', 'pause', 'ended']) audio.addEventListener(event, syncMusic);
    function section([heading, names]) {
        const group = document.createElement('section');
        const title = document.createElement('h3');
        title.textContent = heading;
        const list = document.createElement('ul');
        for (const name of names) {
            const item = document.createElement('li');
            item.textContent = name;
            list.append(item);
        }
        group.append(title, list);
        return group;
    }

    roster.append(...team.map(section), section(['Aura & concept artists', artists]));
    const roll = roster.cloneNode(true);
    roll.className = 'anniversary-roll';
    roll.removeAttribute('tabindex');
    roll.removeAttribute('aria-label');
    const thanks = document.createElement('div');
    thanks.className = 'anniversary-thanks';
    thanks.append(section(['Thank you!', ['To the Sol’s RNG developers and everyone who helped bring these three years to life.']]));
    stage.append(roll, thanks);
    const still = () => reduced.matches || document.body.matches('.reduce-motion, .quality-no-ui-animations');
    let travel = 0;
    function measureRoll() {
        travel = stage.clientHeight + roll.offsetHeight;
    }
    const observer = new ResizeObserver(measureRoll);
    observer.observe(stage);
    observer.observe(roll);

    // Each burst expands from a single point, then gravity pulls the sparks down.
    const colors = ['#ffd46e', '#f8fbff', '#9adfff', '#f2a0d4', '#d5baff'];
    const bursts = [];
    let nextBurst = 0;
    function fireworks(time) {
        if (!context || reduced.matches || document.body.matches('.reduce-motion, .quality-no-particles, .quality-no-ui-animations')) return;
        const { width, height } = canvas;
        context.clearRect(0, 0, width, height);
        if (time >= nextBurst) {
            const side = Math.random() < .5 ? .15 : .85;
            const radius = Math.min(width, height) * (.14 + Math.random() * .13);
            const sparks = Array.from({ length: 76 }, (_, i) => {
                const direction = i * Math.PI / 38;
                const distance = radius * (.4 + .6 * Math.random());
                return { x: Math.cos(direction) * distance, y: Math.sin(direction) * distance };
            });
            bursts.push({
                x: width * (side + Math.random() * .16 - .08),
                y: height * (.12 + Math.random() * .66),
                color: colors[Math.floor(Math.random() * colors.length)],
                start: time, sparks
            });
            nextBurst = time + (time >= rollEnd() ? .22 : .56);
        }
        while (bursts.length && time - bursts[0].start > 1.7) bursts.shift();
        for (const burst of bursts) {
            const age = time - burst.start;
            const spread = 1 - Math.exp(-2.4 * age);
            context.globalAlpha = Math.max(0, 1 - age / 1.7);
            context.strokeStyle = burst.color;
            context.lineWidth = 2;
            context.lineCap = 'round';
            context.shadowColor = burst.color;
            context.shadowBlur = 5;
            context.beginPath();
            for (const spark of burst.sparks) {
                const x = burst.x + spark.x * spread;
                const y = burst.y + spark.y * spread + 48 * age * age;
                context.moveTo(x, y);
                context.lineTo(x - spark.x * .1, y - spark.y * .1 - 5);
            }
            context.stroke();
        }
    }

    let frame;
    let started;
    let silent;
    function showCredits(time) {
        const end = rollEnd();
        const closing = time >= end;
        thanks.hidden = !closing;
        roll.hidden = closing;
        if (closing) return;
        const reducedMotion = still();
        stage.classList.toggle('anniversary-still', reducedMotion);
        // Use the soundtrack clock so buffering or seeking keeps the credits in sync.
        const offset = stage.clientHeight - travel * Math.min(1, time / end);
        roll.style.transform = reducedMotion ? '' : `translate3d(0, ${offset}px, 0)`;
    }
    function stop() {
        cancelAnimationFrame(frame);
        audio.pause();
        bursts.length = 0;
        nextBurst = 0;
        context?.clearRect(0, 0, canvas.width, canvas.height);
    }
    function draw(now) {
        const elapsed = silent ? Math.max(0, (now - started) / 1000) : audio.currentTime;
        const time = audio.ended ? duration : elapsed;
        showCredits(time);
        if (audio.ended || (silent && time >= duration)) {
            stop();
            return;
        }
        if (time < nextBurst - 1) {
            bursts.length = 0;
            nextBurst = time;
        }
        fireworks(time);
        frame = requestAnimationFrame(draw);
    }
    function play() {
        stop();
        roster.hidden = true;
        stage.hidden = false;
        credits.textContent = 'Full credits';
        roll.hidden = false;
        stage.scrollTop = 0;
        measureRoll();
        showCredits(0);
        canvas.width = dialog.clientWidth;
        canvas.height = dialog.clientHeight;
        audio.currentTime = 0;
        applyMediaGain(audio);
        started = performance.now();
        silent = false;
        audio.play().catch(error => {
            if (error.name !== 'AbortError') silent = true;
        });
        frame = requestAnimationFrame(draw);
    }
    launcher.addEventListener('click', () => {
        dialog.showModal();
        play();
    });
    dialog.querySelector('.anniversary-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', stop);
    window.addEventListener('pagehide', () => {
        if (dialog.open) dialog.close();
    });
    dialog.addEventListener('keydown', event => event.stopPropagation());
    document.getElementById('anniversary-replay').addEventListener('click', play);
    credits.addEventListener('click', () => {
        if (!roster.hidden) return play();
        stop();
        stage.hidden = true;
        roster.hidden = false;
        roster.scrollTop = 0;
        roster.focus();
        credits.textContent = 'Play tribute';
    });
})();
