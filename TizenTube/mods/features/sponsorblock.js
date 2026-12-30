import sha256 from '../tiny-sha256.js';
import { configRead, configChangeEmitter } from '../config.js';
import { showToast } from '../ui/ytUI.js';
import { t } from 'i18next';
import { fetchSkipSegments, skipTargetFor } from './sponsorblockRequest.js';

// Copied from https://github.com/ajayyy/SponsorBlock/blob/da1a535de784540ee10166a75a3eb8537073838c/src/config.ts#L113-L134
const barTypes = {
  sponsor: {
    color: '#00d400',
    opacity: '0.7',
    name: t('sponsorblock.segments.sponsor') || 'sponsored segment'
  },
  intro: {
    color: '#00ffff',
    opacity: '0.7',
    name: t('sponsorblock.segments.intro') || 'intro'
  },
  outro: {
    color: '#0202ed',
    opacity: '0.7',
    name: t('sponsorblock.segments.outro') || 'outro'
  },
  interaction: {
    color: '#cc00ff',
    opacity: '0.7',
    name: t('sponsorblock.segments.interaction') || 'interaction reminder'
  },
  selfpromo: {
    color: '#ffff00',
    opacity: '0.7',
    name: t('sponsorblock.segments.selfpromo') || 'self-promotion'
  },
  preview: {
    color: '#008fd6',
    opacity: '0.7',
    name: t('sponsorblock.segments.preview') || 'recap or preview'
  },
  filler: {
    color: "#7300FF",
    opacity: "0.9",
    name: t('sponsorblock.segments.filler') || 'tangents'
  },
  music_offtopic: {
    color: '#ff9900',
    opacity: '0.7',
    name: t('sponsorblock.segments.music_offtopic') || 'non-music part'
  },
  poi_highlight: {
    color: '#9b044c',
    opacity: '0.7',
    name: t('sponsorblock.segments.poi_highlight') || 'highlight'
  }
};

const sponsorblockAPI = 'https://sponsor.ajay.app/api';

class SponsorBlockHandler {
  video = null;
  active = true;

  attachVideoTimeout = null;
  overlayBuildTimeout = null;
  nextSkipTimeout = null;
  sliderInterval = null;
  attachAttempts = 0;
  overlayBuildAttempts = 0;
  sliderAttempts = 0;

  observer = null;
  scheduleSkipHandler = null;
  durationChangeHandler = null;
  segments = null;
  skippableCategories = [];
  manualSkippableCategories = [];
  skippedCategories = new Map();
  // Segments already auto-skipped by this handler: key -> segment start.
  // Prevents re-seeking the same range (e.g. after the end-of-video `end - 1`
  // adjustment). Entries are dropped when the playhead moves back before them.
  handledSegments = new Map();

  constructor(videoID, options = {}) {
    this.videoID = videoID;
    this.timeoutMs = options.timeoutMs;
  }

  async init() {
    try {
      const videoHash = sha256(this.videoID).substring(0, 4);
      const categories = [
        'sponsor',
        'intro',
        'outro',
        'interaction',
        'selfpromo',
        'preview',
        'filler',
        'music_offtopic',
        'poi_highlight'
      ];
      // Bounded request; a timeout, HTTP error or malformed body resolves to a
      // failure result instead of throwing, so playback is never held up.
      const outcome = await fetchSkipSegments({
        api: sponsorblockAPI,
        videoID: this.videoID,
        hash: videoHash,
        categories,
        fetchImpl: fetch,
        timeoutMs: this.timeoutMs,
      });
      // Discard late results. Each handler belongs to one video; syncSponsorBlock
      // destroys it (clearing `active`) as soon as the route or setting changes.
      if (!this.active) return;
      if (!outcome.ok) {
        // One line per video; playback is unaffected.
        console.warn('[YTArk SponsorBlock] Segment lookup unavailable; playback continues:', outcome.reason);
        return;
      }
      if (!outcome.segments.length) {
        console.info(this.videoID, 'No SponsorBlock segments found.');
        return;
      }

      this.segments = outcome.segments;
      if (!this.segments.length) return;

      this.manualSkippableCategories = configRead('sponsorBlockManualSkips');
      this.skippableCategories = this.getSkippableCategories();

      this.scheduleSkipHandler = () => {
        this.alignOverlay();
        this.scheduleSkip();
      };
      this.durationChangeHandler = () => this.buildOverlay();

      this.attachVideo();
      this.buildOverlay();
    } catch (error) {
      // SponsorBlock is optional. Network, CORS, JSON, or API failures must not
      // stop ordinary YouTube playback.
      console.warn('[YTArk SponsorBlock] Segment lookup failed; playback continues:', error);
    }
  }

  /**
   * Keep the coloured segments on the progress bar (older player layout only).
   * This runs several times a second during playback and measuring forces a
   * layout, so it is skipped while the bar is not on screen; the bar's own
   * observer aligns the segments again the moment it returns.
   */
  alignOverlay() {
    const overlay = this.segmentsoverlay;
    if (!overlay || !this.overlayShown || overlay.isConnected === false) return;
    if (document.querySelector('div[idomkey="Metadata-Section"]')) return;
    const slider = document.querySelector('div[idomkey="slider"]');
    if (!slider) return;
    const top = `${slider.getBoundingClientRect().top}px`;
    if (top === this.overlayTop) return;
    this.overlayTop = top;
    overlay.style.setProperty('top', top, 'important');
  }

  getSkippableCategories() {
    const skippableCategories = [];
    if (configRead('enableSponsorBlockSponsor')) {
      skippableCategories.push('sponsor');
    }
    if (configRead('enableSponsorBlockIntro')) {
      skippableCategories.push('intro');
    }
    if (configRead('enableSponsorBlockOutro')) {
      skippableCategories.push('outro');
    }
    if (configRead('enableSponsorBlockInteraction')) {
      skippableCategories.push('interaction');
    }
    if (configRead('enableSponsorBlockSelfPromo')) {
      skippableCategories.push('selfpromo');
    }
    if (configRead('enableSponsorBlockPreview')) {
      skippableCategories.push('preview');
    }
    if (configRead('enableSponsorBlockFiller')) {
      skippableCategories.push('filler');
    }
    if (configRead('enableSponsorBlockMusicOfftopic')) {
      skippableCategories.push('music_offtopic');
    }
    return skippableCategories;
  }

  attachVideo() {
    clearTimeout(this.attachVideoTimeout);
    this.attachVideoTimeout = null;

    this.video = document.querySelector('video');
    if (!this.video) {
      if (this.attachAttempts++ < 20 && this.active) {
        this.attachVideoTimeout = setTimeout(() => this.attachVideo(), 250);
      }
      return;
    }
    this.attachAttempts = 0;

    console.info(this.videoID, 'Video found, binding...');

    this.video.addEventListener('play', this.scheduleSkipHandler);
    this.video.addEventListener('pause', this.scheduleSkipHandler);
    this.video.addEventListener('timeupdate', this.scheduleSkipHandler);
    this.video.addEventListener('durationchange', this.durationChangeHandler);
  }

  buildOverlay() {
    clearTimeout(this.overlayBuildTimeout);
    this.overlayBuildTimeout = null;
    if (this.segmentsoverlay) {
      console.info('Overlay already built');
      return;
    }

    if (!this.video || !Number.isFinite(this.video.duration) || this.video.duration <= 0) {
      if (this.overlayBuildAttempts++ < 20 && this.active) {
        this.overlayBuildTimeout = setTimeout(() => this.buildOverlay(), 250);
      }
      return;
    }

    const videoDuration = this.video.duration;
    const slider = document.querySelector('div[idomkey="slider"]');
    if (!slider) {
      if (this.overlayBuildAttempts++ < 20 && this.active) {
        this.overlayBuildTimeout = setTimeout(() => this.buildOverlay(), 250);
      }
      return;
    }
    this.overlayBuildAttempts = 0;

    this.segmentsoverlay = document.createElement('div');
    this.overlayShown = true;
    this.overlayTop = null;

    this.segmentsoverlay.classList.add('ytLrProgressBarSlider', 'ytLrProgressBarSliderRectangularProgressBar');
    this.segmentsoverlay.style.setProperty('z-index', '10', 'important');
    this.segmentsoverlay.style.setProperty('background-color', 'rgba(0, 0, 0, 0)', 'important');
    this.segmentsoverlay.style.setProperty('width', '72rem', 'important');
    this.segmentsoverlay.style.setProperty('left', '4rem', 'important');
    const sliderRect = slider.getBoundingClientRect();
    if (!slider.classList.contains('ytLrProgressBarSlider')) {
      for (let i = 0; i < slider.classList.length; i++) {
        this.segmentsoverlay.classList.add(slider.classList[i]);
      }
      this.segmentsoverlay.style.setProperty('height', `${sliderRect.height}px`, 'important');
      this.segmentsoverlay.style.setProperty('bottom', `${sliderRect.bottom - sliderRect.top}px`, 'important');
    }
    this.segments.forEach((segment) => {
      const [start, end] = segment.segment;
      const barType = barTypes[segment.category] || {
        color: 'blue',
        opacity: 0.7
      };

      const leftPercent = videoDuration ? (100.0 * start) / videoDuration : 0;
      const widthPercent = videoDuration ? (100.0 * (end - start)) / videoDuration : 0;

      const elm = document.createElement('div');
      elm.style.setProperty('background-color', barType.color, 'important');
      elm.style.setProperty('opacity', barType.opacity, 'important');
      elm.style.setProperty('height', '100%', 'important');
      elm.style.setProperty('width', `${segment.category === 'poi_highlight' ? 1 : widthPercent}%`, 'important');
      elm.style.setProperty('left', `${leftPercent}%`, 'important');
      elm.style.setProperty('position', 'absolute', 'important');
      console.info('Generated element', elm, 'from', segment);
      this.segmentsoverlay.appendChild(elm);
    });

    this.observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.removedNodes) {
          for (const node of mutation.removedNodes) {
            if (node === this.segmentsoverlay && this.slider && this.slider.isConnected) {
              this.slider.appendChild(this.segmentsoverlay);
            }
          }
        }
      });
      // Once per batch: a redraw of the bar reports dozens of changes at once.
      const progressBar = document.querySelector('ytlr-progress-bar');
      this.overlayShown = !progressBar || progressBar.getAttribute('hybridnavfocusable') !== 'false';
      this.segmentsoverlay.style.setProperty('display', this.overlayShown ? 'block' : 'none', 'important');
      this.alignOverlay();
    });

    this.sliderAttempts = 0;
    this.sliderInterval = setInterval(() => {
      this.slider = document.querySelector('ytlr-redux-connect-ytlr-progress-bar');
      if (this.slider) {
        clearInterval(this.sliderInterval);
        this.sliderInterval = null;
        this.observer.observe(this.slider, { childList: true, subtree: true });
        this.slider.appendChild(this.segmentsoverlay);
        this.alignOverlay();
      } else if (++this.sliderAttempts >= 20 || !this.active) {
        clearInterval(this.sliderInterval);
        this.sliderInterval = null;
        this.observer.disconnect();
        this.observer = null;
        if (this.segmentsoverlay) this.segmentsoverlay.remove();
        this.segmentsoverlay = null;
      }
    }, 500);
  }

  scheduleSkip() {
    clearTimeout(this.nextSkipTimeout);
    this.nextSkipTimeout = null;

    if (!this.active || !this.video || !Array.isArray(this.segments)) {
      return;
    }

    // No logging from here on: this runs on every timeupdate.
    if (this.video.paused) return;

    const duration = this.video.duration;
    // A user who seeks back before a handled range becomes eligible again.
    for (const [key, start] of this.handledSegments) {
      if (start > this.video.currentTime + 1) this.handledSegments.delete(key);
    }

    // Sometimes timeupdate event (that calls scheduleSkip) gets fired right before
    // already scheduled skip routine below. Let's just look back a little bit
    // and, in worst case, perform a skip at negative interval (immediately)...
    // Only enabled, in-bounds ranges are scheduled. Point highlights and
    // out-of-duration or live ranges never block or drive a seek. Categories
    // with a skip button are left out too: they used to take the turn of an
    // automatic one that starts at the same moment, and that one was missed.
    const manual = this.manualSkippableCategories || [];
    const nextSegments = this.segments.filter(
      (seg) =>
        this.skippableCategories.includes(seg.category) &&
        !manual.includes(seg.category) &&
        skipTargetFor(seg, duration) !== null &&
        !this.handledSegments.has(segmentKey(seg)) &&
        seg.segment[0] > this.video.currentTime - 0.3 &&
        seg.segment[1] > this.video.currentTime - 0.3
    );
    nextSegments.sort((s1, s2) => s1.segment[0] - s2.segment[0]);

    if (!nextSegments.length) return;

    const [segment] = nextSegments;
    const [start, end] = segment.segment;
    this.nextSkipTimeout = setTimeout(() => {
      if (!this.active) return;
      if (this.video.paused) {
        console.info(this.videoID, 'Currently paused, ignoring...');
        return;
      }
      if (!this.skippableCategories.includes(segment.category)) {
        console.info(
          this.videoID,
          'Segment',
          segment.category,
          'is not skippable, ignoring...'
        );
        return;
      }
      const target = skipTargetFor(segment, this.video.duration);
      if (!target) {
        console.info(this.videoID, 'Segment is outside playable media, ignoring...');
        return;
      }

      const skipName = barTypes[segment.category]?.name || segment.category;
      console.info(this.videoID, 'Skipping', segment);
      if (!this.manualSkippableCategories.includes(segment.category)) {
        const wasSkippedBefore = this.skippedCategories.get(segment.UUID)
        if (wasSkippedBefore) {
          wasSkippedBefore.count++;
          wasSkippedBefore.lastSkipped = Date.now();
          this.skippedCategories.set(segment.UUID, wasSkippedBefore);

          if (wasSkippedBefore.lastSkipped - wasSkippedBefore.firstSkipped < 1000) {
            if (!wasSkippedBefore.hasShownToast) {
              if (configRead('enableSponsorBlockToasts')) {
                showToast('SponsorBlock', t('sponsorblock.toasts.notSkipping', { segment: skipName, count: wasSkippedBefore.count }));
              }
              wasSkippedBefore.hasShownToast = true;
              this.skippedCategories.set(segment.UUID, wasSkippedBefore);
            }
            return;
          }
        } else {
          this.skippedCategories.set(segment.UUID, {
            count: 1,
            firstSkipped: Date.now(),
            lastSkipped: Date.now(),
            hasShownToast: false
          });
        }
        if (configRead('enableSponsorBlockToasts')) {
          showToast('SponsorBlock', t('sponsorblock.toasts.skipping', { segment: skipName }));
        }
        this.handledSegments.set(segmentKey(segment), target.start);
        if (this.video.duration - target.end < 1) {
          this.video.currentTime = target.end - 1;
        } else this.video.currentTime = target.end;
        this.scheduleSkip();
      }
    }, (start - this.video.currentTime) * 1000);
  }

  destroy() {
    console.info(this.videoID, 'Destroying');

    this.active = false;

    if (this.nextSkipTimeout) {
      clearTimeout(this.nextSkipTimeout);
      this.nextSkipTimeout = null;
    }

    if (this.attachVideoTimeout) {
      clearTimeout(this.attachVideoTimeout);
      this.attachVideoTimeout = null;
    }
    if (this.overlayBuildTimeout) {
      clearTimeout(this.overlayBuildTimeout);
      this.overlayBuildTimeout = null;
    }

    if (this.sliderInterval) {
      clearInterval(this.sliderInterval);
      this.sliderInterval = null;
    }

    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }

    if (this.segmentsoverlay) {
      this.segmentsoverlay.remove();
      this.segmentsoverlay = null;
    }

    if (this.video) {
      this.video.removeEventListener('play', this.scheduleSkipHandler);
      this.video.removeEventListener('pause', this.scheduleSkipHandler);
      this.video.removeEventListener('timeupdate', this.scheduleSkipHandler);
      this.video.removeEventListener(
        'durationchange',
        this.durationChangeHandler
      );
    }

    this.skippedCategories.clear();
    this.handledSegments.clear();
  }
}

function segmentKey(segment) {
  return `${segment.UUID || ''}|${segment.category}|${segment.segment[0]}|${segment.segment[1]}`;
}

// Route changes and setting changes are independent from YouTube playback. A
// failed SponsorBlock request leaves the stock player untouched.
window.sponsorblock = null;

function currentVideoId() {
  try {
    const route = new URL(location.hash.substring(1), location.href);
    return route.searchParams.get('v') || route.searchParams.get('video_id') || '';
  } catch (_) {
    const match = location.hash.match(/[?&]v=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : '';
  }
}

function syncSponsorBlock() {
  const videoID = currentVideoId();
  const enabled = configRead('enableSponsorBlock');
  if (window.sponsorblock && (!enabled || window.sponsorblock.videoID !== videoID)) {
    try {
      window.sponsorblock.destroy();
    } catch (error) {
      console.warn('[YTArk SponsorBlock] Could not detach old video handler:', error);
    }
    window.sponsorblock = null;
  }

  if (enabled && videoID && (!window.sponsorblock || window.sponsorblock.videoID !== videoID)) {
    const handler = new SponsorBlockHandler(videoID);
    window.sponsorblock = handler;
    handler.init().catch(error => {
      console.warn('[YTArk SponsorBlock] Optional initialization failed:', error);
    });
  }
}

window.addEventListener('hashchange', syncSponsorBlock, false);
configChangeEmitter.addEventListener('configChange', (event) => {
  const key = event.detail && event.detail.key;
  if (key === 'enableSponsorBlock') {
    syncSponsorBlock();
  } else if (key === 'sponsorBlockManualSkips'
      || /^enableSponsorBlock(?:Sponsor|Intro|Outro|Interaction|SelfPromo|Preview|Filler|MusicOfftopic)$/.test(key || '')) {
    if (window.sponsorblock) {
      window.sponsorblock.manualSkippableCategories = configRead('sponsorBlockManualSkips');
      window.sponsorblock.skippableCategories = window.sponsorblock.getSkippableCategories();
    }
  }
});

syncSponsorBlock();

export { SponsorBlockHandler };
