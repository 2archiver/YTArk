# Changelog

All notable changes to YTArk are recorded here, newest first.

This file is the single source for the in-app **Changelog / What's new** reader
(its short "In the app" lists are generated into
`TizenTube/mods/assets/changelog.generated.js` and the native
`ReleaseHighlights.generated.kt` by `python3 tools/build_changelog.py --write`;
checked in CI with `--check`) and for
the "What changed in this release" section of each GitHub release
(`tools/render_release_notes.sh`).

Conventions:

- Each published version links its GitHub release. Dates and times are the
  GitHub publication time in UTC, taken from the release records.
- Each version opens with one short, user-facing summary line; the in-app
  reader shows it as `<version> — <summary>` (for example
  "2.6 — Added Full Auto Updating").
- "In the app" lists what the app shows for that version: one to five changes,
  each one plain line of at most 46 characters (36 for the summary). Nothing else in this file is
  shown in the app, so the other sections can be as technical as needed.
- The newest version is headed "Latest" until its publication time is recorded
  here with the next version. The text is written before the release, so it
  never says whether the version is out: the app would keep saying it.
- Nothing is described as tested on a physical TV unless a device run is
  recorded (see `docs/RUNTIME-CHECKLIST.md`).
- Capabilities inherited from TizenTube and TizenTubeCobalt are listed under
  "Upstream base and inherited capabilities", not as YTArk additions.

## [5.3.0] — Latest

> Release tag `v5.3.0` · versionCode 5030000 · userscript `s57` · TizenTubeCobalt v2.0.3.

Optional dislike count.

### In the app
- See dislike counts again, if you turn it on
- The switch is under Privacy in YTArk Settings

### Added
- **Dislike count**, a switch in YTArk Settings that is off by default. It puts the number back on YouTube's dislike button and in the video's description. The number is an estimate from [Return YouTube Dislike](https://returnyoutubedislike.com). While the switch is on, that service receives the ID of each video that is opened, without cookies or account data; while it is off, nothing is sent. The page is never held up for the number. Which fields show it comes from VacuumTube.

### Changed
- **The app may reach one more site.** YouTube's page only lets a script contact sites it lists. The base app has a list of its own for SponsorBlock, DeArrow, GitHub, jsDelivr and TizenTube's site. YTArk never uses the last one, and that entry now names the dislike service. The build changes one address in the engine for it, and refuses if the code around it is not the one it was written for.

### Validation
- Unit tests: off by default and silent while off, one request per video, late, missing and wrong answers, unknown page shapes. The site list was read back from the real engine file after the change.

### Known limitations
- Physical-TV checks of 5.3.0 are NOT RUN: that the app starts, that the service is reached, and where YouTube shows the number.

## [5.2.0] — 2026-12-30

> Published 2026-12-30 22:16 UTC as [YTArk 5.2](https://github.com/2archiver/YTArk/releases/tag/v5.2.0) · tag `v5.2.0` · versionCode 5020000 · userscript `s56` · TizenTubeCobalt v2.0.3.

Lighter, with fixes.

### In the app
- App script is a quarter smaller
- Retries when started without internet
- Grids hide Shorts and watched videos
- SponsorBlock misses fewer sponsors
- Caption look kept, shorter changelogs

### Added
- **YTArk tries again when it could not load.** The script is fetched when the app opens. On a TV whose Wi-Fi was not up yet, that one try failed and the whole session ran without ad blocking or YTArk Settings. The app now asks again after 2, 5, 10, 20 and 40 seconds, and says so once if nothing helped.
- **The caption look is remembered.** Size, colour, font and background of captions chosen in the player come back after a restart. Whether captions are on stays with YouTube. The idea comes from TizenTube issue 608; the code is YTArk's own.
- **The red key opens YTArk Settings**, as the green key does. It used to open an empty box left over from an old settings screen.

### Changed
- **The script is about a quarter smaller.** It was translated for a browser from 2015, with replacements for functions the app's own engine has had for years. It is now built for that engine, libraries it no longer needs are gone, and only the TV's language (and English) is read at start instead of all of them.
- **The app's launch check is YTArk's.** The base app asked for TizenTube's file at every launch and, without an answer, showed a message about TizenTube. That request is gone.
- **Lists wait less for DeArrow.** A list is held for at most 1.5 seconds for community titles instead of 2.5, with more of them asked for at a time. Later answers are still kept for the next time a video shows up, and long lists are looked up whole.
- **The app shows short notes only.** It used to carry this whole file. It now carries one summary and up to five one-line changes per version (the "In the app" lists in this file), for every version back to the first. The version list shows the date and marks the installed version once, and both update screens and the release pages show the same short lines.

### Fixed
- **One odd item no longer switches off everything else.** Ad blocking, Shorts, watched videos, high quality thumbnails and the other list changes ran as one block, so a single tile of an unknown shape stopped the ones after it for that list. Each now runs by itself.
- **Hide watched videos and Shorts off cover grids**, the newer kind of tile, and the parts of a list that load while scrolling. A row with nothing left in it is removed.
- **SponsorBlock skips a sponsor that overlaps an intro, outro or filler** marked for skipping by hand. The hand-skipped one used to take its place.
- **A guide entry of an unknown shape** no longer stops the YTArk entry and the sidebar options.
- **A released version no longer calls itself unpublished** in the app. The build now refuses in-app text that says so.

### Removed
- The two development notes at the end of the in-app version list. They stay at the end of this file.

### Validation
- Unit tests cover each change above. The new menu code reader was compared with the library it replaces on every script file of the build's own dependencies.
- The built script runs in desktop Chrome on the stand-in TV page, next to the previous one: Home without the banner, both themes under strict page rules, the changelog, both keys, Who's watching, and a launch whose network arrives late.

### Known limitations
- Physical-TV checks of 5.2.0 are NOT RUN: starting without internet, the caption look after a restart, the red key, grids with Shorts or watched videos hidden, and the start time.
- A TV that cannot reach jsDelivr at all still opens plain YouTube. The script is not inside the APK.

## [5.1.0] — 2026-12-27

> Published 2026-12-27 00:38 UTC as [YTArk 5.1](https://github.com/2archiver/YTArk/releases/tag/v5.1.0) · tag `v5.1.0` · versionCode 5010000 · userscript `s55` · TizenTubeCobalt v2.0.3.

Themes work again, faster start.

### In the app
- Liquid Glass and OLED Black work again
- Who's watching asks after a minute away
- Who's watching also asks after a force stop
- Faster startup, now on by default
- Bigger app icon and TV banner, no more clock

### Added
- **Who's watching asks again after a minute away.** Leaving with the Home button does not close the app, and YouTube TV only asks who is watching while it starts, so coming back hours later still opened on the last person's Home. With Who's watching on, coming back after a minute or more now starts YTArk on Who's watching, as a fresh launch does.
  - A video you left open stays open, however long you were away. So do Shorts and the mini player.
  - A cast, a link or a recommendation from the Google TV home screen opens what it should, without the question.
  - Time in YTArk's own Updates screen does not count as being away.
  - With Who's watching off, nothing changes.

### Fixed
- **Both themes show again.** On a real TV neither switch in 5.0 changed anything. YTArk's stylesheet was in the page, but the page ignored it. Up to 4.7 YTArk also painted each surface itself, which hid the problem; 5.0 stopped doing that.
  - YTArk now checks that the page really uses its styles, and if not, attaches them in a way that does not depend on the page accepting a new style element. If that is refused too, it paints the main surfaces directly, as 4.7 did.
  - "Remove player dimming" and "Hide channel watermark" use the same stylesheet, so they benefit as well.
  - OLED Black also covers browse pages YouTube labels differently from Home, as 4.7 did.
  - The Appearance status page now says whether the styles are applied, and how.
- **Who's watching shows after a force stop.** YTArk marked the question as due when you left the app. The system saves an app's data just before that moment, so stopping YTArk soon after could lose the mark, and the next launch opened straight on Home. The mark is now set while YTArk is in use. If a launch still skips the question, YTArk starts the page once more and asks.
  - "Launch to" no longer opens over Who's watching. The page you chose waits until a profile is picked, and picking one no longer cancels it.
  - The update notice waits for a profile too, instead of appearing on top of the question.

### Changed
- **The TV now keeps YTArk's script.** The app asked for the script under a new address every time, so each launch downloaded and compiled all of it again before YTArk could do anything. It now keeps its copy until an update brings a new one.
- **Faster startup is the normal start.** It is switched on once with this update, also if it was off, and you can still switch it off. It skips a fixed quarter-second wait and leaves optional sidebar work until after the start. A launch that goes slowly still falls back to the careful way.
- **A startup summary you can read at a glance.** Three short lines: how long YTArk took to start, whether Faster startup was on and what it saves, and how long YouTube's own page loaded before that. The time is the one 5.0 called "valid startup duration", so the two can be compared.
- **A larger app icon and TV banner.** The logo sat on a small white tile of its own, which showed as an outline inside the real icon. The same logo now stands on a background that fills the whole icon, about 20 to 25 percent larger.
- **Less work when the first video starts.** While waiting for YouTube's player buttons to load, YTArk searched the source of YouTube's whole app four times a second. Each part is now searched once, and not at all with Patch Video Player UI off.
- **Less work while a video plays.** With SponsorBlock segments, YTArk measured the progress bar and wrote to the system log several times a second. The bar is now measured only while it is on screen, and the repeated log lines are gone.
- **Text no longer covers the buttons in Clear diagnostic data.** A row in these panels has a fixed height, and the long text above the buttons ran over them. The same was true for resetting a settings section and for restoring the YouTube Settings layout, and the text over the release page's QR code was too long as well. Buttons now come first, and every text row is one line.
- **Small savings elsewhere.** The mini player button shares the page watcher other features already use, and auto frame rate no longer polls for the player twice a second.

### Removed
- **The on-screen clock** and its four settings under Appearance. If it was on, it is gone after the update; nothing else in your settings changes.

### Validation
- Unit tests cover a force stop with no warning, the minute, repeated short trips, videos, Shorts, the mini player, casts and links, the Updates screen, a clock that jumps back, and the setting being off.
- The built script runs in desktop Chrome against the stand-in TV page. New: a page that ignores added styles, as the TV did. Both themes show there, also with every kind of stylesheet refused; the same check on the 5.0 script shows neither.
- On the same page, five launches fetched the script five times with the old address and once with the new one. From the third launch the script was ready in about 50 instead of 240 ms on that machine, with no network in between.
- A launch that found the question already asked, as after a force stop, opened Home with the 5.0 script and asks with this one.
- On the same page, 61 seconds away from Home brings Who's watching back, and 45 seconds away, an hour away from an open video, and the setting being off leave the page untouched.
- When the page is told that it was left and reopened was read from the source of the TizenTubeCobalt v2.0.3 base.

### Known limitations
- Physical-TV checks of 5.1 are NOT RUN: the two themes, launch time, a launch after a force stop, the rearranged confirmation screens, coming back from the Home button and from standby, and a cast to an app in the background.
- If Android closes YTArk while you are away, a video you left cannot be kept. YTArk then starts fresh, on Who's watching.
- Google does not document after how long its own app asks again. One minute is YTArk's choice.

## [5.0.0] — 2026-12-22

> Published 2026-12-22 20:35 UTC as [YTArk 5.0](https://github.com/2archiver/YTArk/releases/tag/v5.0.0) · tag `v5.0.0` · versionCode 5000000 · userscript `s54` · TizenTubeCobalt v2.0.3.

No banner ad on Home, lighter glass.

### In the app
- The sponsored banner on Home is gone
- More kinds of ads are blocked everywhere
- Liquid Glass is one switch and does less work
- Hide Shorts also covers the new Home layout
- Hide watched videos really turns off now

### Fixed
- **The sponsored Home banner is removed.** YouTube TV asks for Home and draws it before YTArk's script has loaded, so that first page never passed through the ad blocker. YTArk used to load Home once more on startup for this reason, and 4.1 stopped doing that when the app was already on Home. From then on the banner came back with every launch, and the wider filters in 4.7 never got to see it. YTArk now notices that Home was drawn without it and loads Home again, once.
  - It waits while Who's watching, a YTArk panel or another page is open, and while you are pressing keys. A Home that already passed through YTArk is not loaded twice.
  - Hidden Shorts, HQ thumbnails, long press, previews and hidden watched videos now apply to that first Home too, for the same reason.
- **Ads are found anywhere on a page.** 4.7 looked for ad slots directly inside a few known lists. The whole response is now searched, including item sections and the page header, and more kinds of ad are recognised: the full-width banner card, ads dressed as normal video tiles, YouTube's own Premium offer rows, Shorts ads with the newer marker, and anything carrying YouTube's ad badge or "Sponsored" label. Banners without an ad label, sign-in rows and "Continue as guest" stay.
- **The glass player bar is fully joined.** The grey pills inside the bar were meant to turn clear in 4.6.1, but the rule never applied while the bar had focus, which is whenever you see it.
- **"Hide watched videos" off means off.** Pages chosen earlier kept hiding watched videos after the feature was switched off.
- **Hiding Shorts covers the new grid layout** of the Shorts shelf on Home.
- **One missing piece no longer stops the rest.** A video without an open command, a tab without content or a player service that is not ready yet could interrupt YTArk while it was preparing a page or starting up.

### Changed
- **Liquid Glass is one setting: on or off.** Glass clarity, Glass focus lens, Glass player bar and Blur behind glass are gone. If Liquid Glass was on it stays on, whatever the other four were set to.
- **Liquid Glass covers more and looks the same everywhere.** The open sidebar is a glass pane, the closed one a soft fade over the page instead of a hard box, and the microphone, "More" and other round buttons match the search box. Notices, dialogs, tabs and search have proper rounded corners and one shared rim. The selected tab and every focused button keep YouTube's own colours, so their text stays readable. The YTArk Settings pop-up keeps its look.
- **Liquid Glass does far less work.** Up to 4.7 every row you scrolled made YTArk search the page and repaint every glass surface. The surfaces are now labelled once and painted by the stylesheet. Only pop-ups and the open sidebar blur; the closed sidebar, search and tabs, which sit over moving rows, no longer do, and nothing over video does.
  - Measured twice in desktop Chrome slowed down four times, on the stand-in page: moving through a menu took YTArk 13 to 15 ms of script instead of 37 to 45, and 55 to 62 ms of style work instead of 123 to 137. Total work while scrolling a row fell by 10% in one run and 44% in the other. These are desktop figures, not from a TV, and they leave out the graphics work that the removed blur saves.
- **The gliding focus lens is gone.** It followed the focus a moment later, which looked like lag however fast it ran. The focused button in glass menus and the player bar now settles into place itself.
- **Less work while scrolling, with or without glass.** The speed, queue and quality features share one page watcher instead of each checking every tile that appears, and preparing a tile no longer runs the whole response filter again.

### Validation
- The built script runs in desktop Chrome against a stand-in for the TV page (`tools/check_tv_page.mjs`, now part of CI): the page draws a banner before the script, and the check fails if the banner is still there after launch, if a glass surface is missing its pane, or if anything over video blurs.
- Unit tests cover the banner from the 4.7 screenshot in nine different wrappings, the page header, mixed shelves, what must stay, when Home is and is not loaded again, and the settings upgrade.
- The ad markers and the approach of searching the whole response follow [VacuumTube](https://github.com/shy1132/VacuumTube)'s ad blocker (MIT); the banner card name comes from [youtube-webos](https://github.com/webosbrew/youtube-webos).

### Known limitations
- Physical-TV checks of 5.0 are NOT RUN: that the banner is gone on a real account, how smooth the glass is, and how it looks on YouTube's own page.
- The banner can be visible for a moment at launch, until Home has loaded again.
- The "Sponsored" label is only recognised in English. The other ad markers do not depend on the language.
- Glass is still not Apple's Liquid Glass: it does not bend what is behind it.

## [4.7.0] — 2026-12-18

> Published 2026-12-18 22:35 UTC as [YTArk 4.7](https://github.com/2archiver/YTArk/releases/tag/v4.7.0) · tag `v4.7.0` · versionCode 4070000 · userscript `s53` · TizenTubeCobalt v2.0.3.

Home ads stay blocked, plus fixes.

### In the app
- Home ads stay blocked as you scroll
- No more empty rows where ads used to be
- The Speed row opens YTArk's speed menu again
- Hiding Shorts no longer skips the next row

### Fixed
- **Home screen ads are blocked consistently.** YouTube TV sends the Home banner and sponsored tiles as ad slots. Up to 4.6.1 YTArk removed them only from the first page of Home, so ads still came through in rows that load as you scroll, in shelves that load more tiles, and on tabbed and grid pages. Ad slots are now removed from every list a browse, scroll, search or up-next response carries.
- **No empty rows where ads were.** A shelf that held nothing but ads is now removed instead of left as a blank row the D-pad could land on.
- **Every shelf is set up when Shorts are hidden.** With Shorts hidden, the shelf right after a removed Shorts shelf was skipped: it missed HQ thumbnails, long press, previews and watched-video hiding, and a second Shorts shelf straight after the first stayed visible. Every shelf is now processed.
- **Speed in the playback settings menu.** YouTube TV now shows the Speed row with a speedometer icon instead of the slow-motion icon, so YTArk stopped recognising it and its own speed menu did not open from there. Both icons are now matched, ported from TizenTube's fix for the same change (reisxd/TizenTube #697).

### Changed
- **Speed button icon.** The player's extra Speed button now uses the speedometer icon, matching YouTube TV's own Speed row, as in the same TizenTube fix.
- **One ad filter for every list.** Home ad removal now lives in one place (`features/adRendererPolicy.js`) and runs once per response, before shelves are processed, instead of a separate pass for the first page only.

### Validation
- Host tests cover ad slots on the first page, scroll continuations, shelf and grid continuations, tabs, search and up-next, guest and sign-in rows being kept, ad-only shelves being dropped, and the Speed row under both icons.
- The TizenTubeCobalt base stays at v2.0.3, the newest upstream release; TizenTube's latest userscript changes up to 2026-10-17 were checked and its speed-menu fix is the one ported.

### Known limitations
- Physical-TV checks of Home ad blocking, the Speed row and the Shorts shelf fix are NOT RUN.
- Only ads YouTube sends as ad slots are removed. If YouTube sends a sponsored tile under another renderer, it is not caught.

## [4.6.1] — 2026-12-12

> Published 2026-12-12 13:53 UTC as [YTArk 4.6.1](https://github.com/2archiver/YTArk/releases/tag/v4.6.1) · tag `v4.6.1` · versionCode 4060100 · userscript `s52` · TizenTubeCobalt v2.0.3.

Clearer glass, joined player bar.

### In the app
- The quality notice is see-through again
- Less lag with Liquid Glass on
- The player buttons sit on one glass bar

### Fixed
- **Quality notice is see-through again.** On the watch and Shorts pages glass is now a light tint with no backdrop blur, the recipe 4.4.3 used when the quality pop-up read as see-through. 4.5.x and 4.6.0 blurred there, and on a Google TV the pop-up showed as a solid box.
- **Less lag.** Blur is now light (6, 8 or 12px by clarity) on the guide, search box, tabs and notices, and never over video. The focus lens no longer blurs its backdrop or animates its size: size changes play as a scale of the old box, so a move only animates transform. The live painter no longer repaints every glass surface each time the player controls appear.

### Changed
- **Joined glass player bar.** The paused player's buttons, from the channel icon to Settings, now sit on one glass bar with no gaps: the row (`ytlr-player-actions-container`) gets the glass, and the separate grey pills inside it become transparent. The focused button keeps YouTube's own white highlight. It is static CSS padded with a same-tint spread shadow, so no node is added and the native layout is unchanged. It replaces 4.6.0's pause dock, and the "Glass pause dock" switch is now "Glass player bar".
- **Clear tint without blur.** Without blur, 4.6.0 raised the tint to 74–90%; the tint now stays clear (26%, 38% or 54% on browse pages, a little lower over video). This covers the guide, search box, tabs and notices.
- **YTArk Settings pop-up unchanged.** At the owner's request, side-panel pop-ups off the player, such as YTArk Settings, keep the 4.6.0 glass (18–30px blur, 26–58% tint and the deeper rim). Over video they use the clear, unblurred glass.

### Validation
- 4.6.0 was tested on a Google TV by the project owner on 2026-12-12 (a self-report, not a recorded checklist run): glass felt laggy, was not see-through, the quality notice was not see-through, and the player buttons were separate pills. 4.6.1 addresses those reports.
- Host tests cover the watch-page tint with no blur, clarity ordering with no blur, the Settings pop-up keeping its 4.6.0 values, the transform-only lens move, the player bar rule (focused button and seek bar excluded) and the media guard.

### Known limitations
- Physical-TV checks of the glass, the quality notice, the player bar and focus smoothness are NOT RUN.
- The player bar assumes the button row is `ytlr-player-actions-container`, as other YouTube TV mods use. If YouTube draws the row differently on this TV, the bar may cover a different area or not show.
- Glass is still not a 1:1 copy of Apple's Liquid Glass: there is no real refraction.

## [4.6.0] — 2026-12-12

> Published 2026-12-12 12:35 UTC as [YTArk 4.6](https://github.com/2archiver/YTArk/releases/tag/v4.6.0) · tag `v4.6.0` · versionCode 4060000 · userscript `s51` · TizenTubeCobalt v2.0.3.

See-through Liquid Glass.

### In the app
- Player menus are see-through again
- A glass highlight glides to what you select
- A glass panel sits behind the paused player
- New setting for how clear the glass is

### Fixed
- **Quality notice and player menus are see-through again.** 4.5.1 painted every glass surface on the watch page at 92% opacity with blur switched off, so the quality pop-up and player menus looked like solid dark boxes. On the watch page they now use a light tint (about 34–60% depending on clarity), blur where the TV supports it, and a soft text shadow so white text stays readable over bright video.

### Added
- **Glass focus lens.** In glass menus, the guide, tabs and the paused player, a clear glass lens glides to the focused item with a spring, stretches along the direction you move (up, down, left or right), settles with a small wobble and sweeps a light sheen across. It is one YTArk-owned element that ignores the remote and the pointer; the native focus highlight underneath is unchanged. It hides when the menu closes or the player controls fade out.
- **Glass pause dock.** While the player controls show (paused or seeking), a rounded glass panel sits behind the title, progress bar and buttons. It is drawn as a pseudo-element of the player's own control shadow, so no node is added to the player, and its top edge follows the live progress bar.
- **Glass clarity setting** (Clear / Balanced / Frosted, default Balanced), plus switches for the focus lens, the pause dock and blur behind glass. All four only apply while Liquid Glass is on.

### Changed
- **New glass recipe.** Glass surfaces are now a light tint over a blurred, more saturated backdrop (`blur` + `saturate`), with a bright top rim, softer side and bottom rims, an inner glow and a diagonal specular sheen. Rims remain inset shadows, so native sizes and layout are unchanged.
- **Blur wherever the TV supports it.** This includes the guide and the watch page. Turning off "Blur behind glass", or a TV without backdrop blur, switches to a stronger tint (74–90%) so sharp text underneath cannot read as a double image.
- **Reduced transparency is respected.** With the system's reduced-transparency preference, glass becomes a solid surface and the lens is hidden; reduced motion keeps the lens but drops the stretch and sheen animations.

### Validation
- Host tests cover the see-through watch-page surfaces, clarity ordering, the no-blur fallback, reduced transparency, pause-dock placement and cleanup, lens placement, direction tracking, animation restart, scope (glass only; player only on the watch page) and hiding.
- Release candidate CI must pass the changelog, bundle, userscript, Android updater, ARMv7 package and signing checks before publication.
- The 4.5.1 Who's watching and paused-player button fixes were reported working on a Google TV by the project owner on 2026-12-12 (a self-report, not a recorded checklist run).

### Known limitations
- Nothing in 4.6.0 has been run on a physical Google TV yet. Look, smoothness and playback cost are UNVERIFIED.
- This is not a 1:1 copy of Apple's Liquid Glass. Real refraction (the backdrop bending like a lens at the edges) needs an SVG displacement filter on the backdrop, which is too costly for ARMv7 TV GPUs, so the lens effect is imitated with rim light, inner glow and sheen.
- Android Cobalt usually draws video on its own surface underneath the page. Over video, glass may only tint the picture rather than blur it; the tint levels are chosen to stay readable either way.
- Panel detection still relies on YouTube TV's semantic element names; a player pop-up built from an unknown component may not get glass. The pause dock depends on the player's control-shadow element, and the lens on YouTube TV's focus marker.

## [4.5.1] — 2026-12-11

> Published 2026-12-11 09:30 UTC as [YTArk 4.5.1](https://github.com/2archiver/YTArk/releases/tag/v4.5.1) · tag `v4.5.1` · versionCode 4050100 · userscript `s50` · TizenTubeCobalt v2.0.3.

Who's watching on every launch.

### In the app
- Who's watching shows on every launch
- Player buttons keep focus while paused
- Text in Liquid Glass panels is easier to read
- Tabs and more menus get Liquid Glass

### Fixed
- **Who's watching shows on every launch when On.** Since 3.9.0 the On setting only stopped suppressing YouTube's profile picker, so YouTube's own timer decided when it appeared. On now marks the automatic profile prompts as due at startup and again when the app is hidden. Off still suppresses them, and manual account switching is unchanged.
- **Player buttons keep remote focus while paused.** YTArk's Previous/Next and Speed buttons were rebuilt as new objects on every redraw of the player controls. They are now built once per controls instance, YouTube's internal method names are found once at startup, and an unexpected frontend shape leaves the native controls untouched.
- **Settings panels reduce text bleed-through.** Bounded panels use a more opaque glass surface and supported backdrop blur, making the underlying page less likely to appear as duplicate text. Fullscreen overlay hosts are never painted.
- **Glass decoration preserves native dimensions.** Edge highlights use inset shadows rather than borders; the implementation does not add padding, margins, width, height or box-sizing overrides.
- **OLED Black and Glass compose cleanly.** Combined mode keeps bounded panels near true black, while disabling either option restores the original inline styles.

### Changed
- **Connected tab styling.** Semantic tab lists receive one shared glass surface and selected tabs receive a restrained highlight. The treatment changes paint only, not focus or layout geometry.
- **Glass reaches bounded overlay menus.** Dialogs, side panels, search surfaces, notifications and bounded player popup menus share the same treatment. Video, artwork, captions, fullscreen stages and player focus controls remain untouched.
- **Lower-cost playback behaviour.** Large watch-page surfaces use a static tint; blur is limited to supported non-playback panels and small browsing surfaces.

### Validation
- Host regression coverage checks media exclusion, reversible styles, no borders or box-sizing overrides, stable managed-node counts and the connected-tab paint treatment.
- Release candidate CI must pass the changelog, bundle, userscript, Android updater, ARMv7 package and signing checks before publication.

### Known limitations
- Who's watching and player-button focus fixes are not yet confirmed on a physical Google TV.
- The Settings double-text report and final tab/player appearance still require physical Google TV confirmation. Physical Google TV appearance and performance remain UNVERIFIED pending device testing; no device-level fix or performance gain is claimed.
- Player transport buttons are deliberately not repainted: their native focus and readability states remain intact. Glass is applied to bounded player popup/side panels only.

## [4.4.3] — 2026-11-03

> Published 2026-11-03 12:49 UTC as [YTArk 4.4.3](https://github.com/2archiver/YTArk/releases/tag/v4.4.3) · tag `v4.4.3` · versionCode 4040300 · userscript `s48` · TizenTubeCobalt v2.0.3.

Clearer glass, lighter playback.

### In the app
- Clearer Liquid Glass that stays in its menu
- OLED Black clears leftover sidebar shading
- No live blur while a video plays

### Fixed
- **Glass stays inside the menu.** Theme the bounded side panel rather than its fullscreen renderer. Headers blend into their panel instead of displaying a separate black rectangle.
- **OLED clears native gradients.** The inline fallback now clears background images as well as setting black, addressing leftover sidebar shading. Native focus highlights stay unchanged.
- **Playback avoids live blur.** Full-height panels and the sidebar use a static clear tint. Small browsing surfaces may use a four-pixel blur; playback disables it everywhere.

### Changed
- Glass uses a clearer tint and subtle edge highlight. This is an Apple-inspired approximation, not Apple's proprietary rendering.
- Focus class changes no longer trigger theme work; route checks repaint only when entering or leaving playback mode. Stream selection, quality notifications, codecs and buffering remain unchanged.

### Known limitations
- Browser regression checks cover the reported layout and repaint triggers. Physical Google TV responsiveness, the remaining left-edge shading and final glass appearance remain UNVERIFIED until device confirmation; no measured device speedup is claimed.

## [4.4.2] — 2026-11-03

> Published 2026-11-03 11:47 UTC as [YTArk 4.4.2](https://github.com/2archiver/YTArk/releases/tag/v4.4.2) · tag `v4.4.2` · versionCode 4040200 · userscript `s47` · TizenTubeCobalt v2.0.3.

Themes cover more of the screen.

### In the app
- Themes follow YouTube's current TV layout
- Liquid Glass on the sidebar and search bar
- Playback menus do less repeated work
- New Appearance status page to check the themes

### Fixed
- **Themes follow current TV components.** OLED Black and Liquid Glass use semantic component tags and a reversible inline fallback instead of depending on old CSS class names. Ancestor focus containers are never given a white button fill.
- **Glass reaches the sidebar and search bar.** Menus and native toasts share the treatment; video, artwork, captions and fullscreen stages remain excluded. Theme state survives component replacement and cloned navigation surfaces, then restores on opt-out.
- **Playback menus avoid repeated work.** Constructor analysis runs once, cached playback popups cannot accumulate duplicate YTArk actions, and menu DOM changes no longer trigger quality-handler reconciliation.
### Added
- Appearance status reports the observed main background, matching TV surfaces and blur/fallback support.
### Changed
- Native setting writes normalize known values so string booleans cannot silently leave enabled options inactive.
- The existing stream selection, codecs, buffering and working quality notification behaviour are retained.
### Known limitations
- Public guest TV frontend and real-browser checks pass; exact physical Google TV coverage, blur performance and menu timing remain UNVERIFIED until a device run. No measured TV speedup is claimed.

## [4.4.1] — 2026-11-03

> Published 2026-11-03 10:57 UTC as [YTArk 4.4.1](https://github.com/2archiver/YTArk/releases/tag/v4.4.1) · tag `v4.4.1` · versionCode 4040100 · userscript `s46` · TizenTubeCobalt v2.0.3.

A fix for automatic captions.

### In the app
- Automatic captions work when they load late

### Fixed
- **Caption fallback handles delayed tracks.** Caption fallback retries now call Window timers through wrappers; delayed audio/caption data no longer fails with an illegal invocation in a browser.
### Changed
- **Browser tests exercise native timers.** Real-browser regression checks cover delayed track availability with native timers, in addition to the default/OLED/glass/combined appearance matrix.
- **All 4.4 features remain included.** Includes all 4.4 features: caption fallback, quality notifications, new OLED Black and Liquid Glass settings, Faster startup and improved local diagnostics.
### Known limitations
- Physical Google TV caption API compatibility, theme coverage, blur performance and startup speed remain UNVERIFIED.

## [4.4.0] — 2026-11-03

> Published 2026-11-03 10:48 UTC as [YTArk 4.4](https://github.com/2archiver/YTArk/releases/tag/v4.4.0) · tag `v4.4.0` · versionCode 4040000 · userscript `s45` · TizenTubeCobalt v2.0.3.

OLED Black and Liquid Glass.

### In the app
- New OLED Black theme
- New Liquid Glass look for menus and notices
- Captions if your audio language is missing
- A notice shows when the video quality changes
- Faster startup is no longer experimental

### Added
- **Caption fallback** optionally enables available captions when the preferred audio language is absent. Choose audio and caption languages in Playback → Subtitles; explicit caption/audio commands take priority for the current video.
- **Quality notifications** use YouTube TV's own toast renderer and decoded video dimensions. Changes are coalesced with an eight-second notification cooldown; requests for a higher quality are never announced as successful playback.
- **OLED Black** is a new, default-off implementation for solid browsing, guide and menu surfaces; the retired theme setting is not reused.
- **Liquid Glass** adds optional glass-inspired menus and notifications, with a tinted fallback and reduced-transparency support. It combines with OLED Black without filtering video or artwork.
### Changed
- **Faster startup** loses the Experimental label. Its first readiness pass now excludes optional guide work and defers that work by 150 ms, allowing the control hand-off to run first.
- **Startup recorder** separates control mounting from interactive readiness, records readiness wake-ups and resolver probes, and shows normal/Faster median and p95 after at least three matched launches per mode on the same build and startup destination.
### Fixed
- Quality preferences attach after a late document body and clean up notification/caption timers when the player is replaced.
- Native toast thumbnails now initialize their image object correctly.
- The 4.3 publication record and stale OLED documentation are corrected.
### Defaults and migration
- Keep saved preferences and the existing package/signing identity. New OLED Black, Liquid Glass and caption fallback options default off; quality notifications default on and can be disabled in Playback.
- Diagnostics remain opt-in and local; older samples stay readable and cannot be mixed across builds for comparisons.
### Known limitations
- Caption/audio track access depends on the active YouTube TV frontend; unknown track data never triggers fallback. Missing captions are not generated or translated.
- Physical Google TV playback, caption commands, theme coverage, blur performance and startup speed remain UNVERIFIED. Host tests do not establish a device speedup.
- Liquid Glass is a TV adaptation, not Apple's native UI framework. Unsupported blur uses a tinted surface.

## [4.3.0] — 2026-10-22

> Published 2026-10-22 09:44 UTC as [YTArk 4.3](https://github.com/2archiver/YTArk/releases/tag/v4.3.0) · tag `v4.3.0` · versionCode 4030000 · userscript `s44` · TizenTubeCobalt v2.0.3.

Hide Search and Shorts separately.

### In the app
- Search and Shorts can be hidden one by one
- Sidebar items come back without duplicates
- DeArrow thumbnails keep their normal shape
- Cleaner lettering on the TV banner

### Fixed
- **Search and Shorts hide independently.** Shared endpoint identities keep unknown entries visible and preserve navigation commands.
- **Repeated guide loads restore hidden entries without duplicates.** Channel shortcuts and YTArk Settings remain reachable.
- DeArrow thumbnail substitution retains existing card geometry instead of fabricating 2:1 dimensions; poster and Shorts artwork stays unchanged.
### Changed
- **The TV banner gains clean typeset lettering.** Bundled, licensed Barlow Condensed Bold preserves the original logo.
- Migration clears only the ambiguous legacy hidden Search choice once; reselect Search or Shorts in Navigation settings.
### Known limitations
- Physical TV guide endpoints, focus, Search keyboard/results, long-press artwork and in-place installation remain UNVERIFIED.
- Search card styling is unchanged. The DeArrow metadata fix and the reported appearance still need physical TV verification. Official YouTube APK integration is not demonstrated; Cobalt v2.0.3 remains the base.

## [4.2.0] — 2026-10-21

> Published 2026-10-21 22:35 UTC as [YTArk 4.2](https://github.com/2archiver/YTArk/releases/tag/v4.2.0) · tag `v4.2.0` · versionCode 4020000 · userscript `s43` · TizenTubeCobalt v2.0.3.

Original artwork, better icons.

### In the app
- The app icon uses the original artwork
- Icons fit better in Google TV menus
- Updated to TizenTubeCobalt 2.0.3

### Changed
- **Original image replaces the launcher approximation.** The supplied image keeps its shading, orbit and transparency.
- **Google TV menu icons gain safe padding.** The TV banner pairs the image with readable YTArk lettering.
- **Published 4.1 history is corrected.** Both in-app readers share the corrected record.
### Fixed
- Adapt the native updater hand-off to Cobalt 27's shared bridge class, with an exact audited-method check that rejects unexpected upstream bytecode changes.
- Explicitly assign the round icon even when the upstream manifest omits it, keeping launcher and app-info branding consistent.
- Upstream APK verification rejects a requested tag that differs from the configured engine version, in addition to checking the pinned size, SHA-256 and ABI.
### Notes
- Upstream base and inherited capabilities: updated to [TizenTubeCobalt v2.0.3](https://github.com/reisxd/TizenTubeCobalt/releases/tag/v2.0.3): Cobalt 27 LTS Stable, a JSDelivr connection-error message and connection-menu translations.
### Known limitations
- Physical Google TV long-press presentation, playback and in-place installation remain UNVERIFIED; launcher caching and masks vary by firmware.

## [4.1.0] — 2026-10-21

> Published 2026-10-21 08:45 UTC as [YTArk 4.1](https://github.com/2archiver/YTArk/releases/tag/v4.1.0) · tag `v4.1.0` · versionCode 4010000 · userscript `s42` · TizenTubeCobalt v2.0.2.

Reliable updates, lighter start.

### In the app
- No more false storage errors when updating
- No extra reload when YTArk opens on Home
- Faster startup leaves extra work for later
- Removed the setting to hide sidebar channels

### Fixed
- **Healthy updater storage remains usable.** Preparation uses a plain create/write/close probe without fsync; failed probe cleanup no longer reports healthy storage as unavailable.
  - Storage errors identify the failing operation, unknown capacity does not block a healthy download, and cancellation preserves a validated resumable partial.
- Startup timings survive longer sessions.
- Release publishing now targets 4.1.
  - Publication rejects a reused version when packaged source or build inputs changed since the recorded release commit; an unchanged-source recovery remains available.
### Changed
- Startup controls, command resolution and navigation initialize once in dependency order, with bounded shared discovery and slower polling on a slow launch.
- A cold start already on Home skips the redundant Home reload; an explicit destination still wins.
- Faster startup (Experimental) defers optional guide work until controls are ready. No physical-TV speedup is claimed without measurements.
### Removed
- Navigation → "Disable channels on sidebar" and its guide filter; migration drops the stored value and restores the normal guide.
### Known limitations
- Physical-TV startup duration, updater installation, permissions and playback remain UNVERIFIED. Existing updater diagnostics remain available.

## [4.0.0] — 2026-10-20

> Published 2026-10-20 17:51 UTC as [YTArk 4.0](https://github.com/2archiver/YTArk/releases/tag/v4.0.0) · tag `v4.0.0` · versionCode 4000000 · userscript `s41` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

Browsing won't change your video.

### In the app
- Scrolling over a video no longer starts it
- DeArrow titles stay on the right video
- New setting for smaller video thumbnails
- Who's watching is one simple switch
- Removed the two custom colour settings

### Fixed
- Browsing no longer auto-starts a focused card.
  - Scrolling, focusing, hovering or dwelling on a card under the playing video never navigates into it or replaces the playing video; only a deliberate OK, click or Play opens it.
  - Playback-end autoplay and queueing, and genuine previews on browse pages, are unchanged.
  - Long-press was not involved: it only ever opened a card's menu, and a long focus is not a long press.
- DeArrow replacement is validated for reliable application.
  - A late or slow result can no longer rename a card the frontend has recycled to show another video.
  - Lookups stay prefix-only and private; no full-video-id fallback is added; the thumbnail replacement remains a separate opt-in.
### Added
- A positive shrunken-thumbnail layout control.
  - "Enable shrunken thumbnails" keeps video thumbnails smaller and consistently sized on home, search, recommendations and the under-player rail, and restores standard YouTube sizing when off.
### Changed
- "Who's watching" is now one clear checkbox row.
  - Checked = on; the preference key and its stored true/false are unchanged, and the automatic prompt still waits for the stored choice to load.
- Startup initialization is guarded against a re-evaluated script.
  - A retry cannot double-install remote listeners, managed CSS or the readiness loop.
### Removed
- The two custom colour settings and their dead implementation.
  - Appearance → "Navigation colours" and "Content colours" are gone; the standard YouTube/YTArk chrome styling returns, and stale stored colour values are safely ignored and dropped at migration.
- The confusing negative enlarged-thumbnail toggle.
  - Its effective visual choice is migrated once into the positive shrunken-thumbnail control.
### Known limitations
- TV playback, focus-dwell preview adoption, DeArrow display and the shrunken-thumbnail layout on a physical TV remain UNVERIFIED until their recorded device checks run; this candidate is validated by host tests, the built bundle and source inspection only.
### Validation
- Regression coverage is added for the focus-preview guard, the retired colour settings, the shrunken-thumbnail layout effect and its one-time migration, the Who's-watching checkbox row, and DeArrow late-result and recycled-tile safety.
- Executed host-test results and unavailable device checks are recorded in `docs/YTARK-4.0.0-EVIDENCE.md`.

## [3.9.0] — 2026-10-19

> Published 2026-10-19 15:05 UTC as [YTArk 3.9](https://github.com/2archiver/YTArk/releases/tag/v3.9.0) · tag `v3.9.0` · versionCode 3090000 · userscript `s40` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

Reliable updates, simpler profiles.

### In the app
- Update checks work despite storage problems
- One on/off setting for the profile question
- A shorter Diagnostics page
- Removed the guest sign-in reminder setting

### Added
- Android updater storage recovery is serialized and retryable; a failed optional cleanup no longer blocks release metadata checks.
- The official single-APK ARMv7 release digest is validated directly; a checksum sidecar is optional when GitHub publishes the digest.
### Changed
- One Off/On setting preserves manual account flows.
  - Off suppresses only automatic profile prompts; manual account and sign-in flows remain available.
- Four Diagnostics rows show recording, real startup mode, and result.
  - The startup summary also reports a bounded valid duration; native details scroll and restore Back/focus.
### Fixed
- Checks survive storage outages; transfers and installs require usable storage.
  - Failures are explicit and retryable; no secondary uninitialized-controller error is thrown.
- Native diagnostics I/O moved off the UI thread.
### Removed
- Removed the guest sign-in reminder preference/runtime behavior and the retired diagnostic labels, session browser, advanced reports, and commands.
### Known limitations
- Android updater compilation, signed-candidate inspection, TV permission-return, in-place upgrade, playback, and Google TV behavior remain UNVERIFIED until their recorded checks run.
- If the 3.8 updater cannot recover, install the signed 3.9 APK manually over the existing app once; do not uninstall or clear app data.
### Validation
- Regression coverage is added for storage recovery/wiring, release digest fallback, account-setting migration, reversible automatic-prompt suppression, and the four-row diagnostics UI.
- Executed host-test results and unavailable Android/device checks are recorded in `docs/YTARK-3.9.0-EVIDENCE.md`.

## [3.8.0] — 2026-10-19

> Published 2026-10-19 02:38 UTC as [YTArk 3.8](https://github.com/2archiver/YTArk/releases/tag/v3.8.0) · tag `v3.8.0` · versionCode 3080000 · userscript `s39` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

Clearer update errors, one app file.

### In the app
- Update errors say what went wrong
- Each release has one app file to install
- 3.7 or older needs one manual install

### Added
- Updater errors now carry specific categories, messages and reference codes instead of one generic failure.
  - TLS/SSL failures, timeouts, rate limits, metadata problems and incompatible APKs are classified distinctly.
  - The unexpected-error fallback reports the stable reference code `[EUNEXPECTED]` so users can report it.
### Changed
- Releases attach one ARMv7 APK with the full ABI.
  - The legacy `armv7` suffix stays accepted for historical releases during the transition.
  - GitHub-generated source archives are never update candidates.
### Fixed
- Update checks report specific TLS, timeout and rate-limit errors.
  - Wrapped causes, stages and sanitized technical details stay available in the Updates panel.
- Missing checksums produce clear metadata errors, not generic failures.
  - The release response is retried instead of pretending the check succeeded.
### Known limitations
- Upgrading from 3.7 or earlier needs a manual APK install; the installed updater selects only `armv7` filenames.
- Physical-TV update-check, download, permission-return, playback and Shorts/settings checks are NOT RUN.
### Validation
- Kotlin and Node regression tests cover version comparison, error classification, asset selection with mixed historical names and metadata parsing.
- Release/Android checks and physical-device evidence are recorded separately; mocks and static checks are not TV verification.

## [3.7.0] — 2026-10-17

> Published 2026-10-17 02:59 UTC as [YTArk 3.7](https://github.com/2archiver/YTArk/releases/tag/v3.7.0) · tag `v3.7.0` · versionCode 3070000 · userscript `s38` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

Settings only open when you ask.

### In the app
- Scrolling past Settings no longer opens it
- The remote stays in the open settings panel
- Update checks show your and the latest version
- The startup summary compares your own launches

### Added
- Startup summary reports the narrow userscript-module-to-controls interval and compares only complete, matched local samples.
- Browser diagnostics retain at most 20 bounded local sessions; advanced event details remain separate from the concise summary.
### Changed
- About removes the inline What's New wall while retaining the full Changelog, Technical details, Credits & licenses, and Project link.
- Faster startup remains opt-in; reports show the actual readiness mode and make no speedup promise.
### Fixed
- Guide-row Settings opens only on explicit OK/click; scrolling past the row no longer opens the panel.
- Open Settings modals keep D-pad, OK, Back, and color shortcuts within the active panel.
- Already-current update checks show installed/latest versions, clear prior errors, and remain retryable.
- Startup routes are fixed and allowlisted, and delayed navigation cancels when the user starts navigating.
### Known limitations
- The browser interval is a UI-bootstrap proxy, not Android app start, full YouTube readiness, playback-ready, or first frame; no Faster startup benefit is claimed.
- Physical-TV Settings access, guide activation, remote focus, normal playback, deliberate Shorts access, permission return, clean install, and in-place upgrade checks are NOT RUN.
- Startup comparisons need at least three complete matched launches in each actual mode; five alternating pairs are recommended, without promising a benefit.
### Validation
- Node regression tests cover modal ownership, targeted guide activation, startup cancellation/readiness, diagnostics bounds/comparisons, About, and CSS scope.
- Release/Android checks and physical-device evidence are recorded separately; mocks and static checks are not TV verification.

## [3.6.0] — 2026-10-16

> Published 2026-10-16 14:57 UTC as [YTArk 3.6](https://github.com/2archiver/YTArk/releases/tag/v3.6.0) · tag `v3.6.0` · versionCode 3060000 · userscript `s37` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

Optional diagnostics, safer start.

### In the app
- New diagnostics, off unless you turn them on
- Reports can be read with the remote
- Updates carry on after you allow installs

### Added
- Browser diagnostics are off by default; allowlisted startup, input, playback and buffering proxies stay in bounded local storage.
- Native diagnostics have separate opt-in, report and clear controls in Updates; startup marks leave always-on logcat.
- Reports are readable with the D-pad, OK and Back and explain sample scope, clock quality and unavailable measurements.
### Changed
- Disable stops collection immediately; Clear removes only that recorder's data and leaves settings, accounts, cookies, caches and installer APKs untouched.
- Browser and Android reports remain separate, use app-private/local storage, and are never uploaded automatically.
- Timing reports label media, frame callbacks and render opportunities as proxies, not input-to-photon or display latency.
### Fixed
- Guide refresh waits for both the executor and command constructor before dispatching once.
- Permission detours have explicit entry/install ownership and require a genuine return before continuation.
- Permission continuation is accepted against the same validated candidate even while serialized updater work is busy.
### Known limitations
- A complete browser launch capture begins on the next launch; enabling diagnostics now starts a labeled partial sample. Native startup milestones are not reconstructed; enable before the next launch to capture them.
- Browser storage is capped at 10 sessions, 200 events per session, 256 KiB combined and five minutes per sample; native storage is separately bounded.
- Device permission-return, D-pad and playback checks remain unverified; no speed, rendered-frame or cross-clock comparison is claimed.
### Validation
- Host tests cover default-off behavior, privacy allowlists, bounded storage, clock rollback, guide readiness and permission ownership/continuation.
- Android SDK compilation, signed candidate APK evidence and device checks are reported separately; host tests are not device validation.

## [3.5.2] — 2026-10-16

> Published 2026-10-16 09:07 UTC as [YTArk 3.5.2](https://github.com/2archiver/YTArk/releases/tag/v3.5.2) · tag `v3.5.2` · versionCode 3050200 · userscript `s36` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

Install permission and start fixes.

### In the app
- Your chosen startup page is no longer lost
- Only one Android settings screen at a time
- Install permission works on Android 7
- YTArk can measure how long it takes to start

### Fixed
- Startup navigation is no longer silently lost when the TV command resolver is not ready yet. It waits, then runs once.
- Updates never stacks two Android settings screens. The entry and install routes take turns; neither double-launches Settings.
- A pending install waits for a genuine return from the system screen. A visible repaint or state update is not a return.
- Android's install-authorization screens are launched and caught: an intent-visibility precheck no longer blocks a route that actually opens.
- Android 7 (API 24–25) reports the legacy global unknown-sources setting; the Android 8+ per-app packaging prerequisites no longer classify or disable the legacy flow.
- Remote focus moves to an enabled, visible action when the Allow installs button disappears after a grant.
- Download progress no longer repeats an accessibility announcement on every tick.
- The guide refresh runs when the command resolver exists instead of being silently lost at DOM-ready.
### Added
- Lightweight monotonic startup marks (script start, DOM, controls, resolver, navigation, first remote key, first playback) so startup can be measured, not guessed.
- One-shot native launch marks in logcat (tag `YTArkStartup`) on Android's monotonic clock; native and script timelines are read side by side, never subtracted without calibration.
### Changed
- Faster startup (Experimental) stays opt-in with the same polling cadence; when its bounded window expires without readiness, that is now reported instead of ending silently.
### Known limitations
- TV permission persistence, in-place upgrades and startup timing still need device testing; 3.5.1 has no TV test result either. See the dated 3.5.2 evidence report.
- The startup marks enable a measured comparison; no startup speed improvement is claimed for 3.5.2 itself.
- Userscript `s36` is the published immutable script tag.
### Validation
- JavaScript: `node --test` over the TizenTube mods suite, including the startup-navigation, startup-timing and readiness give-up tests.
- Java and Kotlin updater policy suite: API-aware capability classification, launch-outcome classification and departure-aware pending-install transitions.
- ARMv7 APK build, signature, alignment and manifest checks ran in the candidate workflow; they are not device tests.

## [3.5.1] — 2026-10-16

> Published 2026-10-16 05:38 UTC as [YTArk 3.5.1](https://github.com/2archiver/YTArk/releases/tag/v3.5.1) · tag `v3.5.1` · versionCode 3050100 · userscript `s35` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

Clearer install permission messages.

### In the app
- Updates says why Android won't allow installs
- Experimental faster startup waits less

### Fixed
- Updates explains why Android cannot keep the install authorization.
- Updates stops offering TV Settings when the installed build or the TV profile cannot hold the authorization.
### Changed
- Experimental faster startup shortens the optional readiness polling delay, with one timer and one fallback.
- Updates keeps authorization, download and installation apart; an installer opening is never reported as an installed update.
### Added
- The release build refuses a candidate Android could never authorize.
- Updates reports what Android answers for this build: the declared install permission, the target SDK, the system install app-op the TV Settings switch writes, and any profile restriction.
### Known limitations
- Permission screens, faster startup, session-preserving upgrades and the ARMv7 runtime still need device testing; see the 3.5.1 evidence report.
- A first in-place upgrade from a build Android will not authorize needs an already permitted installer; the updater cannot bootstrap its own authorization.
- Userscript `s35` is the candidate script tag and becomes live only through the release publication workflow.
### Validation
- Java and Kotlin updater policy suite for the permission, download and install transitions.
- Compiled-manifest tests over real aapt-produced manifests plus the aapt cross-check in the release pipeline.
- ARMv7 APK build, signature, alignment and manifest checks: see the candidate evidence; they are not device tests.

## [3.5.0] — 2026-10-15

> Published 2026-10-15 15:04 UTC as [YTArk 3.5](https://github.com/2archiver/YTArk/releases/tag/v3.5.0) · tag `v3.5.0` · versionCode 3050000 · userscript `s34` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

More private DeArrow titles.

### In the app
- DeArrow titles without sending the video ID
- DeArrow titles are there when the page opens
- Turning DeArrow off stops new lookups

### Changed
- DeArrow title lookups use the hash-prefix endpoint; the full video ID is no longer sent.
- DeArrow uses the first trusted, non-original title and thumbnail, never a runner-up.
- DeArrow applies before browse, search and next results render; lookups are cached.
- High-quality thumbnails keep a DeArrow thumbnail chosen for the same tile.
- Thumbnail replacement sends the video ID to dearrow-thumb.ajay.app (see PRIVACY.md).
### Fixed
- Turning DeArrow off stops new lookups and discards results still in flight.
### Known limitations
- DeArrow changes have unit coverage only; the visible replacement on a TV is not yet device-verified.
- Thumbnail replacement sends the video ID to `dearrow-thumb.ajay.app`; title lookups do not.
- The in-app updater's install path and the ARMv7 runtime still need device testing; see the 3.5 evidence report.
- Userscript `s34` becomes live only through the existing release publication workflow.
### Validation
- JavaScript: `node --test` over the TizenTube mods suite, including the DeArrow boundary tests.
- Java and Kotlin updater policy suite with the sandbox JDK substitute (CI uses JDK 17).
- ARMv7 APK build, signature, alignment and manifest checks: NOT RUN in this environment.

## [3.4.0] — 2026-10-15

> Published 2026-10-15 08:34 UTC as [YTArk 3.4](https://github.com/2archiver/YTArk/releases/tag/v3.4.0) · tag `v3.4.0` · versionCode 3040000 · userscript `s33` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

Cleaner settings, clearer updates.

### In the app
- A cleaner About page and settings
- Updates asks for install permission up front
- Failed update checks say what went wrong

### Added
- Updates asks for install authorization on entry; denial leaves a manual action and never blocks checks.
### Changed
- About and settings are cleaner; the row reads “YouTube Premium” and faster startup stays opt-in.
### Fixed
- Release checks distinguish offline, timeout, HTTP, metadata and runtime failures with sanitized diagnostics.
### Validation
- Conditional responses, malformed metadata, empty-cache first runs and incompatible assets have explicit fixture coverage.
- API 24–25, denied-return, fresh-entry, duplicate-prompt and permission-revocation decisions have policy coverage.
### Known limitations
- TV permission screens, startup speed, session-preserving upgrades and ARMv7 runtime still need device testing.
- A download does not continue across process death; a partial resumes only when its stored ETag still matches.
- Userscript `s33` is the published script tag.

## [3.3.0] — 2026-10-15

> Published 2026-10-15 07:03 UTC as [YTArk 3.3](https://github.com/2archiver/YTArk/releases/tag/v3.3.0) · tag `v3.3.0` · versionCode 3030000 · userscript `s32` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

Updates recover from more errors.

### In the app
- GitHub rate limits show when to try again
- Broken-off downloads are checked first
- Install errors say what went wrong

### Changed
- Updates keeps the dark page and adds on-demand technical details.
### Fixed
- GitHub rate limits show a retry time and the saved release age.
- Incomplete downloads stay partial, then verify before install.
- Installer cancel, block, storage and signature errors stay distinct.
- Error details are scrubbed of URLs and credentials; timeouts and offline failures now give distinct guidance.
- A rate limit is detected from real evidence only, and a server retry deadline is never shortened.
### Known limitations
- Physical TV install, permission screens and upgrades still need device verification.
- A download does not continue across process death. A leftover partial can resume only when the stored ETag still matches.

## [3.2.0] — 2026-10-14

> Published 2026-10-14 17:34 UTC as [YTArk 3.2](https://github.com/2archiver/YTArk/releases/tag/v3.2.0) · tag `v3.2.0` · versionCode 3020000 · userscript `s31` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

Updates looks more like YouTube.

### In the app
- The Updates screen matches YouTube's look
- The changelog is back in About YTArk
- Shorter highlights for the installed version

### Changed
- Matched Updates to the YouTube dark theme with compact controls and clear remote focus.
### Fixed
- Restored Changelog / Version history in About YTArk.
- Kept current-version highlights short, with release details behind an explicit action.
### Known limitations
- Physical TV focus, Android installation and session-preserving upgrades still need device verification.
- The s31 userscript endpoint becomes live only through the existing release publication workflow.

## [3.1.0] — 2026-10-14

> Published 2026-10-14 11:46 UTC as [YTArk 3.1](https://github.com/2archiver/YTArk/releases/tag/v3.1.0) · tag `v3.1.0` · versionCode 3010000 · userscript `s30` · ARMv7 on the unchanged TizenTubeCobalt v2.0.2 engine.

New updater, faster start option.

### In the app
- Updates opens straight from Settings
- Automatic checks, hourly or every 3 hours
- New Faster startup option, off by default
- Removed the separate updater icon

### Added
- Kotlin updater with one persisted state, hourly or three-hourly automatic check/download, and Never.
- Faster startup (Experimental) reduces optional mod-readiness polling delay, with a bounded normal fallback; Off by default.
### Fixed
- Settings opens the private Updates activity through a constrained host bridge instead of unsupported external navigation.
- Verified download retention, install-permission continuation and installed-version reconciliation.
### Removed
- The updater-specific launcher icon and intermediate Updates menu. Other settings, Google sessions and playback are not reset.
### Known limitations
- Real Android permission/installer UI, in-place upgrade and ARMv7 TV runtime checks remain unverified. Startup speed benefit is unverified; no percentage gain is claimed.
- The candidate userscript revision is published only with an authorized release; the unchanged Cobalt engine still loads its userscript from the release CDN.

## [3.0.0] — 2026-10-14

> Published 2026-10-14 10:17 UTC as [YTArk 3.0](https://github.com/2archiver/YTArk/releases/tag/v3.0.0) · tag `v3.0.0` · versionCode 3000000 · userscript `s29`

Fewer extra settings.

### In the app
- Removed settings search
- Removed Cache & Storage
- Removed the first OLED Black theme

## [2.9.0] — 2026-10-14

> Published 2026-10-14 06:35 UTC as [YTArk 2.9](https://github.com/2archiver/YTArk/releases/tag/v2.9.0) · tag `v2.9.0` · versionCode 2090000 · userscript `s28` · one ARMv7 APK (armeabi-v7a) on TizenTubeCobalt v2.0.2. A direct, signed in-place update to published 2.8.0; package ID, signing identity and app data directory stay unchanged.

Safer updates, settings fixes.

### In the app
- YTArk checks that an update was installed
- Failed updates say which step went wrong
- Fixes for settings and OLED Black

## [2.8.0] — 2026-10-13

> Published 2026-10-13 11:13 UTC as [YTArk 2.8](https://github.com/2archiver/YTArk/releases/tag/v2.8.0) · tag `v2.8.0` · versionCode 2080000 · userscript `s27` · one ARMv7 APK

Hourly updates, playback recovery.

### In the app
- YTArk checks for updates every hour
- New option to restart a stuck video
- New page to clear old cached files

## [2.7.0] — 2026-10-13

> Published 2026-10-13 08:10 UTC as [YTArk 2.7](https://github.com/2archiver/YTArk/releases/tag/v2.7.0) · tag `v2.7.0` · versionCode 2070000 · userscript `s26` · one ARMv7 APK

TV keyboard search, simpler About.

### In the app
- Search YTArk Settings with the TV keyboard
- A simpler About page
- A simpler changelog

## [2.6.0] — 2026-10-13

> Published 2026-10-13 05:33 UTC as [YTArk 2.6](https://github.com/2archiver/YTArk/releases/tag/v2.6.0) · tag `v2.6.0` · versionCode 2060000 · userscript `s25` · one ARMv7 APK

Added Full Auto Updating.

### In the app
- Added Full Auto Updating
- YTArk Updates has its own app icon
- Updates check for free space first

## [2.5.0] — 2026-10-11

> Published 2026-10-11 23:41 UTC as [YTArk 2.5](https://github.com/2archiver/YTArk/releases/tag/v2.5.0) · tag `v2.5.0` · versionCode 2050000 · userscript `s24` · ARMv7 APK

Settings cleanup and fixes.

### In the app
- Scrolling no longer opens YTArk Settings
- OLED Black shows on more of the screen
- About shows the installed version
- Removed presets, Quick Quality and Fix UI

## [2.4.0] — 2026-10-11

> Published 2026-10-11 20:38 UTC as [YTArk 2.4](https://github.com/2archiver/YTArk/releases/tag/v2.4.0) · tag `v2.4.0` · versionCode 2040000 · userscript `s23` · one ARMv7 APK

Safer updater, tidier settings.

### In the app
- Settings are grouped by topic
- YTArk Settings has its own sidebar entry
- TVs are no longer wrongly called unsupported

## [2.3.0] — 2026-10-11

> Published 2026-10-11 13:46 UTC as [YTArk 2.3](https://github.com/2archiver/YTArk/releases/tag/v2.3.0) · tag `v2.3.0` · versionCode 2030000 · userscript `s22` · one ARMv7 APK

OLED Black and settings search.

### In the app
- New OLED Black theme
- Hide the channel watermark and player dimming
- Search inside YTArk Settings
- Reorder or hide YouTube's own settings
- The changelog is now in the app

## [2.2.0] — 2026-10-11

> Published 2026-10-11 11:01 UTC as [YTArk 2.2](https://github.com/2archiver/YTArk/releases/tag/v2.2.0) · tag `v2.2.0` · versionCode 2020000 · userscript `s21` · one ARMv7 APK

Small fixes and an Updates card.

### In the app
- YTArk Updates shows the latest version
- Late SponsorBlock data can't affect your video

## [2.1.2] — 2026-10-11

> Published 2026-10-11 05:34 UTC as [YTArk 2.1.2](https://github.com/2archiver/YTArk/releases/tag/v2.1.2) · tag `v2.1.2` · versionCode 2010200 · userscript `s20` · one ARMv7 APK

The real YouTube Premium logo.

### In the app
- The Premium logo uses the real artwork
- One app file, for ARMv7 TVs

## [2.1.1] — 2026-10-11

> Published 2026-10-11 04:22 UTC as [YTArk 2.1.1](https://github.com/2archiver/YTArk/releases/tag/v2.1.1) · tag `v2.1.1` · versionCode 2010100 · userscript `s19` · ARMv7 and ARM64 APKs

Premium logo and updater fixes.

### In the app
- The Premium logo shows after a fresh start
- YTArk Updates checks for new versions
- Failed update checks are reported clearly

## [2.1.0] — 2026-10-10

> Published 2026-10-10 06:03 UTC as [YTArk 2.1](https://github.com/2archiver/YTArk/releases/tag/v2.1.0) · tag `v2.1.0` · versionCode 2010000 · userscript `s18` · ARMv7 and ARM64 APKs

YTArk name, artwork and updater.

### In the app
- YTArk name and app artwork
- Simpler version numbers
- An updater you can use with the remote

## [2.0.4-ytark.17] — 2026-10-09

> Published 2026-10-09 19:40 UTC as [YTArk](https://github.com/2archiver/YTArk/releases/tag/v2.0.4-ytark.17) · tag `v2.0.4-ytark.17` · versionCode 20017 · userscript `s17` · ARMv7 and ARM64 APKs

Artwork and better privacy.

### In the app
- YTArk artwork on the TV home screen
- Privacy improvements

## [2.0.4-ytark.16] — 2026-10-09

> Published 2026-10-09 17:57 UTC as [YTArk](https://github.com/2archiver/YTArk/releases/tag/v2.0.4-ytark.16) · tag `v2.0.4-ytark.16` · versionCode 20016 · userscript `s16` · ARMv7 and ARM64 APKs

More controls, two versions.

### In the app
- App files for both ARMv7 and ARM64 TVs
- More YTArk controls

## [2.0.3-ytark.15] — 2026-10-09

> Published 2026-10-09 11:19 UTC as [YTArk](https://github.com/2archiver/YTArk/releases/tag/v2.0.3-ytark.15) · tag `v2.0.3-ytark.15` · versionCode 20015 · userscript `s15` · one ARM64 APK

The first YTArk.

### In the app
- The app is now called YTArk

## [2.0.2-personal.14] — 2026-10-09

> Published 2026-10-09 08:41 UTC as the [pre-YTArk build](https://github.com/2archiver/YTArk/releases/tag/v2.0.2-personal.14) (package `io.github.personal.tubetv`, assets named personal-tubetv) · tag `v2.0.2-personal.14` · versionCode 20014 · userscript `s14` · ARMv7 and ARM64 APKs

The very first build.

### In the app
- The first build, before the YTArk name

## Unpublished drafts and other tags

- `4.5.0` / `v4.5.0` / versionCode `4050000` / userscript `s49` was built and published by the pipeline on 2026-11-04 and is no longer on the releases page or tag list. Its Liquid Glass changes ship in 4.5.1, which uses new identifiers (`v4.5.1`, `4050100`, `s50`) so no earlier tag or asset is reused.
- `2.9.0` / `v2.9.0` / versionCode `2090000` / userscript `s28` was an unpublished draft in the source tree, never a published Android release. Its two publication attempts (the 2.9 settings work and the separate 2.9.1 updater work, whose draft metadata used versionCode `2090100` and userscript `s29`) both failed in the userscript build step before repacking, so neither produced an APK, an Actions artefact, a tag or a release. Both lines were folded back into the single `2.9` release recorded above, which reuses the still-unused `2090000` code and the still-unused `s28` revision; no published tag, asset or APK was moved, relabeled or overwritten.
- `v2.2.0-probeJ` and `v2.2.0-probeK` are draft releases without assets, created on 2026-10-11 while diagnosing the 2.2 publication pipeline. They were never published and are not versions.
- `s5` to `s13` are userscript tags pushed on 2026-10-09 while the first build pipeline was set up; no published APK used them. Each later `sNN` tag belongs to the release that lists it above.
- The 2.0.3-ytark.15 release notes described automatic update prompts; later releases narrowed that claim until the native updater's device path is verified.

## Upstream base and inherited capabilities

- Android and Cobalt base: TizenTubeCobalt v2.0.2 (synced with Cobalt 27 LTS), changed by YTArk only through repackaging, branding, the userscript address and the native updater.
- Inherited from the TizenTube userscript (GPL-3.0-only): client-side ad blocking, SponsorBlock with segment markers, DeArrow, video queueing, preferred quality, speed and codec, sidebar ordering, startup destination, the clock, inactivity screen dimming, watched-video filtering and player button controls. YTArk maintains and extends them but did not create them.
- The YouTube TV frontend, sign-in, playback and account features come from YouTube's own service.
