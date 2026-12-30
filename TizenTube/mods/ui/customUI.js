// Custom UI for video player

import { extractAssignedFunctions } from "../utils/assignedFunctions.js";
import { configRead } from "../config.js";
import { ButtonRenderer } from "./ytUI.js";
import { t } from 'i18next';

// Functions whose source was searched already. The player controls can load
// after the first video, and until then this used to turn every function of
// YouTube's app into text again, four times a second, while the video started.
const searchedFunctions = new WeakSet();

function findControlsKey() {
    for (const key of Object.keys(window._yttv)) {
        const value = window._yttv[key];
        if (typeof value !== 'function' || searchedFunctions.has(value)) continue;
        searchedFunctions.add(value);
        if (value.toString().includes('TRANSPORT_CONTROLS_BUTTON_TYPE_FEATURED_ACTION')) return key;
    }
    return null;
}

function applyPatches() {
    if (!window._yttv) return setTimeout(applyPatches, 250);
    if (!document.querySelector('video')) return setTimeout(applyPatches, 250);
    if (!configRead('enablePatchingVideoPlayer')) return;
    const controlsKey = findControlsKey();
    if (controlsKey === null) {
        setTimeout(applyPatches, 250);
        return;
    }

    const origMethod = window._yttv[controlsKey];

    // Parse the constructor once when installing the patch, never when the
    // frontend builds/rebuilds controls while a video is playing.
    const source = origMethod.toString();
    const isClass = /^class\s/.test(source);
    let functions;
    try { functions = extractAssignedFunctions(source); }
    catch (_) { console.warn('[YTArk] Player controls were left unchanged: source analysis unavailable.'); return; }

    // Resolve YouTube's minified method names once. They depend only on the
    // class source, so per-instance lookups only cost time on every rebuild.
    const names = resolveControlMethodNames(functions);
    if (!names.settingActionGroup) {
        console.warn('[YTArk] Player controls were left unchanged: settings button group not found.');
        return;
    }

    function YtlrPlayerActionsContainer() {
        const args = Array.prototype.slice.call(arguments);

        function constructAsNew(ctor, argsList) {
            if (typeof Reflect !== 'undefined' && typeof Reflect.construct === 'function') {
                return Reflect.construct(ctor, argsList, YtlrPlayerActionsContainer);
            }
            return new origMethod(...argsList);
        }

        if (!(this instanceof YtlrPlayerActionsContainer)) {
            if (isClass) return constructAsNew(origMethod, args);
            return origMethod.apply(this, args);
        }

        let inst;
        if (isClass) {
            inst = constructAsNew(origMethod, args);
        } else {
            origMethod.apply(this, args);
            inst = this;
        }


        const pipCommand = {
            "type": "TRANSPORT_CONTROLS_BUTTON_TYPE_PIP",
            "button": {
                "buttonRenderer": ButtonRenderer(
                    false,
                    configRead('enableSwapMPWithPIP') ? t('player.pictureInPicture') : t('player.miniPlayer'),
                    'CLEAR_COOKIES',
                    {
                        customAction: {
                            action: configRead('enableSwapMPWithPIP') ? 'ENTER_PIP' : 'ENTER_MP',
                        }
                    }
                )
            }
        }

        const { settingActionGroup, previousButtonName, nextButtonName, engagementActionButton } = names;
        if (typeof inst[settingActionGroup] !== 'function') return inst;

        const origSettingActionGroup = inst[settingActionGroup];
        if (configRead('enableMPButton')) {
            inst[settingActionGroup] = function () {
                const res = origSettingActionGroup.apply(this, arguments);
                if (!Array.isArray(res)) return res;
                const idx = res.findIndex(item => item.type === 'TRANSPORT_CONTROLS_BUTTON_TYPE_PLAYBACK_SETTINGS');
                res.find(item => item.type === 'TRANSPORT_CONTROLS_BUTTON_TYPE_PIP') || res.splice(idx, 0, pipCommand);
                return res;
            };
        }

        if (engagementActionButton && typeof inst[engagementActionButton] === 'function' && configRead('enableSpeedControlsButton')) {
            const origEngagementActionButton = inst[engagementActionButton];
            // One entry object per controls instance: a fresh object on every
            // render makes the frontend rebuild the button and lose focus.
            const speedEntry = {
                type: 'TRANSPORT_CONTROLS_BUTTON_TYPE_SPEED',
                button: {
                    buttonRenderer: ButtonRenderer(
                        false,
                        t('player.playbackSpeed.button'),
                        'SPEEDOMETER',
                        { customAction: { action: 'TT_SPEED_SETTINGS_SHOW' } }
                    )
                }
            };
            inst[engagementActionButton] = function () {
                const res = origEngagementActionButton.apply(this, arguments);
                if (!Array.isArray(res)) return res;
                res.find(item => item && item.type === 'TRANSPORT_CONTROLS_BUTTON_TYPE_SPEED') || res.push(speedEntry);
                return res;
            }
        }

        if (engagementActionButton && typeof inst[engagementActionButton] === 'function' && !configRead('enableSuperThanksButton')) {
            const origEngagementActionButton = inst[engagementActionButton];
            inst[engagementActionButton] = function () {
                const res = origEngagementActionButton.apply(this, arguments);
                if (!Array.isArray(res)) return res;
                const superThanksFiltered = res.filter(item => item.type !== 'TRANSPORT_CONTROLS_BUTTON_TYPE_SUPER_THANKS');
                const shoppingFiltered = superThanksFiltered.filter(item => item.type !== 'TRANSPORT_CONTROLS_BUTTON_TYPE_SHOPPING');
                return shoppingFiltered;
            }
        }

        if (engagementActionButton && typeof inst[engagementActionButton] === 'function' && !configRead('enableAIAskButton')) {
            const origEngagementActionButton = inst[engagementActionButton];
            inst[engagementActionButton] = function () {
                const res = origEngagementActionButton.apply(this, arguments);
                if (!Array.isArray(res)) return res;
                const superThanksFiltered = res.filter(item => item.type !== 'TRANSPORT_CONTROLS_BUTTON_TYPE_YOUCHAT_BUTTON');
                const shoppingFiltered = superThanksFiltered.filter(item => item.type !== 'TRANSPORT_CONTROLS_BUTTON_TYPE_YOUCHAT_BUTTON');
                return shoppingFiltered;
            }
        }

        if (configRead('enablePreviousNextButtons') && previousButtonName && nextButtonName
            && typeof inst[previousButtonName] === 'function' && typeof inst[nextButtonName] === 'function') {
            const previousButton = ButtonRenderer(false, t('player.previous'), 'SKIP_PREVIOUS',
                { signalAction: { signal: 'PLAYER_PLAY_PREVIOUS' } });
            const nextButton = ButtonRenderer(false, t('player.next'), 'SKIP_NEXT',
                { signalAction: { signal: 'PLAYER_PLAY_NEXT' } });
            inst[previousButtonName] = function () { return previousButton; };
            inst[nextButtonName] = function () { return nextButton; };
        }

        return inst;
    }

    YtlrPlayerActionsContainer.prototype = origMethod.prototype;
    window._yttv[controlsKey] = YtlrPlayerActionsContainer;
}


/**
 * Find the minified method names of YouTube's transport-controls class, using
 * the same first-match heuristics as before. Exported for tests. Previous/Next
 * are dropped when both heuristics resolve to the same method, because
 * replacing one method with two buttons breaks the control row's focus order.
 */
function resolveControlMethodNames(functions) {
    const list = Array.isArray(functions) ? functions : [];
    const rhsOf = func => (func && typeof func.rhs === 'string' ? func.rhs : '');
    const nameOf = func => {
        const name = func && typeof func.left === 'string' ? func.left.split('.')[1] : null;
        return name || null;
    };
    const first = test => nameOf(list.find(func => test(rhsOf(func))));
    const settingActionGroup = first(rhs => rhs.includes('TRANSPORT_CONTROLS_BUTTON_TYPE_PLAYBACK_SETTINGS'));
    let previousButtonName = first(rhs => rhs.includes('skipNextButton') && rhs.includes('skipPreviousButton')
        && rhs.indexOf('skipPreviousButton') > rhs.indexOf('skipNextButton'));
    let nextButtonName = first(rhs => rhs.includes('skipNextButton') && rhs.includes('skipPreviousButton')
        && rhs.indexOf('skipNextButton') > rhs.indexOf('skipPreviousButton'));
    if (previousButtonName && previousButtonName === nextButtonName) {
        previousButtonName = null;
        nextButtonName = null;
    }
    const engagementActionButton = first(rhs => rhs.includes('props.data.engagementActions'));
    return { settingActionGroup, previousButtonName, nextButtonName, engagementActionButton };
}

if (document.readyState === 'complete' || document.readyState === 'interactive') {
    applyPatches();
} else {
    window.addEventListener('DOMContentLoaded', applyPatches);
}