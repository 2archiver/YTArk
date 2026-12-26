# YTArk launcher artwork

`branding/ytark-launcher-source.png` is the exact image supplied for 4.2.
SHA-256: `de815a58125d65b5e0dd8faab7e80cbeaa9d9a06025575b72968dd0884db4e28`.
It is a red play mark with its ring on a white rounded tile, and it is never
edited. Since 5.1 the icons use the mark without that tile: launchers draw their
own tile, and the supplied one showed as a second outline inside it. The script
lifts the mark off by colour, so its shape and reds are those of the source.

Install `python3 -m pip install -r tools/requirements-branding.txt` and run
`python3 tools/render_launcher_art.py --write`. CI uses `--check` to verify
source integrity and every generated resource.

The original source must match its checksum. Generated PNGs must match dimensions, color mode and decoded pixels;
lossless PNG compression may differ between Windows and Linux Pillow wheels.

- Legacy icons: the mark on a white background that fills the icon, Lanczos downsampling to Android's 48–192 px mipmap sizes.
- Adaptive icon (Google TV long-press/app info): the mark centered in a
  65dp foreground on the 108dp layer with a white background. Its ring stays
  inside the central safe circle, preventing mask clipping.
- TV banner: 640x360 raster for the 320x180dp launcher slot, with the
  mark straight on the banner background and YTArk lettering. No external font dependency.
- The separate `ytark_launcher_monochrome.xml` remains a simplified themed
  icon for Android 13+; full-color surfaces always use the supplied mark.

`tools/repack_apk.py` installs all referenced assets and sets application,
activity, banner and round-icon references. Google TV may cache launcher
artwork; visual behavior on a physical TV remains unverified.

YTArk is an independent, unofficial project. The artwork must not imply
Google or YouTube endorsement; keep the product label `YTArk`.
