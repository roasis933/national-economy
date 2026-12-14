window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== window.parent ||
        event.data?.type !== 'national-economy-title-pause') return;
    window.titlePaused = Boolean(event.data.paused);
    if (!window.titlePaused) window.dispatchEvent(new Event('title-resume'));
    document.documentElement.classList.toggle('title-paused', window.titlePaused);
});

const stopGesture = event => event.preventDefault();
document.addEventListener('gesturestart', stopGesture, { passive: false });
document.addEventListener('gesturechange', stopGesture, { passive: false });
document.addEventListener('touchmove', event => {
    if (event.touches.length > 1) event.preventDefault();
}, { passive: false });
