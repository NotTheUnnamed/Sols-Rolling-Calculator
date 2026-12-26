(() => {
    'use strict';
    const backdrop = document.querySelector('.interface-backdrop');
    if (!backdrop) return;
    const video = backdrop.querySelector('video');
    let current = null;
    let requestedAsset = document.body.dataset.auraBackground || '';
    let requestedMusic = document.body.dataset.auraMusic || '';
    let concert = false;
    let request = 0;
    const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.matches('.reduce-motion,.quality-no-ui-animations,.quality-no-roll-sigil-animations');
    function playback() {
        if (concert) {
            // Use the soundtrack embedded in the performance, with just one decoder.
            const animate = !reduceMotion();
            globalThis.AuraAudio?.setMusic(requestedMusic, animate ? video : undefined);
            backdrop.classList.toggle('interface-backdrop--video-active',
                animate && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
            return;
        }
        if (!video?.getAttribute('src')) return;
        if (reduceMotion() || document.hidden) video.pause();
        else video.play().catch(() => {});
    }
    function clearVideo() {
        backdrop.classList.remove('interface-backdrop--video-active');
        if (!video?.hasAttribute('src')) return;
        video.pause();
        video.removeAttribute('src');
        video.load();
    }
    async function show(asset = '', music = '', time = '') {
        requestedAsset = asset;
        requestedMusic = music;
        if (time) BiomeBackground.setTime(time);
        const ticket = ++request;
        const wasConcert = concert;
        concert = Boolean(video && BiomeBackground.isVideo(music));
        if (concert) {
            if (!wasConcert) clearVideo();
            current = null;
            // The shared cover stays visible until a frame is ready or if motion is off.
            const cover = `url("${new URL(asset, document.baseURI).href}")`;
            document.documentElement.style.setProperty('--biome-background', cover);
            backdrop.style.backgroundImage = cover;
            playback();
            return;
        }
        globalThis.AuraAudio?.setMusic(music);
        if (wasConcert) clearVideo();
        const forcedTime = document.body.dataset.auraForcedTime;
        const source = asset.endsWith('/glitchBiomeImage.webm') && reduceMotion()
            ? new URL('../files/images/backgrounds/minimal/glitchBiomeImage.webp', document.baseURI).href
            : await BiomeBackground.resolve(asset, forcedTime ? { night: forcedTime === 'night' } : {});
        if (ticket !== request) return;
        if (source === current) return;
        current = source;
        const animated = BiomeBackground.isVideo(source);
        document.documentElement.style.setProperty('--biome-background', animated ? 'none' : `url("${source}")`);
        clearVideo();
        if (animated && video) {
            backdrop.style.backgroundImage = 'none';
            video.muted = true;
            video.src = source; video.preload = 'auto'; video.load();
        } else if (source) backdrop.style.backgroundImage = `url("${source}")`;
    }
    video?.addEventListener('loadeddata', () => {
        if (!video.hasAttribute('src')) return;
        if (!concert) backdrop.classList.add('interface-backdrop--video-active');
        playback();
    });
    video?.addEventListener('error', () => {
        if (concert) {
            backdrop.classList.remove('interface-backdrop--video-active');
            return;
        }
        if (!BiomeBackground.isVideo(current || '')) return;
        backdrop.classList.remove('interface-backdrop--video-active');
        const fallback = BiomeBackground.defaultAsset();
        document.documentElement.style.setProperty('--biome-background', `url("${fallback}")`);
        backdrop.style.backgroundImage = `url("${fallback}")`;
    });
    window.addEventListener('biome-background-time-change', () => show(requestedAsset, requestedMusic));
    document.addEventListener('visibilitychange', playback);
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
        if (requestedAsset.endsWith('/glitchBiomeImage.webm')) show(requestedAsset, requestedMusic);
        else playback();
    });
    new MutationObserver(playback).observe(document.body, {attributes:true,attributeFilter:['class']});
    globalThis.AuraBackground = Object.freeze({ show });
    show(requestedAsset, requestedMusic);
})();
