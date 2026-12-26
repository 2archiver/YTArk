import { configRead } from "../config.js";
import { watchMediaTree } from "../utils/mediaWatch.js";

let stopWaiting = null;

// Attaches once. Until a player exists, YTArk's shared page watcher says when to look.
function attachToVideoPlayer() {
    const player = document.querySelector('.html5-video-player');
    if (!player) {
        if (!stopWaiting) stopWaiting = watchMediaTree(document, attachToVideoPlayer);
        return;
    }
    if (stopWaiting) stopWaiting();
    stopWaiting = null;

    player.addEventListener('onPlaybackStartExternal', () => {
        try {
            if (window.location.href.indexOf('watch') === -1) return;
            const statsForNerds = player.getStatsForNerds();

            const resolutionMatch = statsForNerds.resolution.match(/(\d+)x(\d+)@([\d.]+)/);
            const pauseFor = configRead('autoFrameRatePauseVideoFor');
            const video = document.querySelector('video');

            if (resolutionMatch) {
                const fps = resolutionMatch[3];
                if (configRead('autoFrameRate') && window.h5vcc && window.h5vcc.tizentube && window.h5vcc.tizentube.SetFrameRate) {
                    if (video && pauseFor > 0) {
                        video.pause();
                        setTimeout(() => {
                            video.play();
                        }, pauseFor);
                    }
                    window.h5vcc.tizentube.SetFrameRate(parseFloat(fps));
                }
            }
        } catch (e) {
            console.error('Error in auto frame rate handling:', e);
        }
    });

    window.addEventListener('hashchange', () => {
        if (window.location.href.indexOf('watch') > 0) {
            if (configRead('autoFrameRate') && window.h5vcc && window.h5vcc.tizentube && window.h5vcc.tizentube.SetFrameRate) {
                window.h5vcc.tizentube.SetFrameRate(0);
            }
        }
    });
}

attachToVideoPlayer();