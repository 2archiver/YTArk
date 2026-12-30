from __future__ import annotations

import hashlib
import io
import shutil
import tempfile
import json
import os
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import apk_manifest
import build_changelog
import fetch_base_apks
import prepare_update_smoke
import repack_apk
import validate_release


class Armv7OnlyReleaseContractTests(unittest.TestCase):
    def test_unknown_sources_permission_requires_a_compatible_target_sdk(self):
        self.assertEqual(
            validate_release.validate_install_unknown_sources_target_sdk("targetSdkVersion:'26'"),
            26,
        )
        self.assertEqual(
            validate_release.validate_install_unknown_sources_target_sdk("targetSdkVersion:'35'"),
            35,
        )
        with self.assertRaisesRegex(ValueError, "targetSdkVersion >= 26"):
            validate_release.validate_install_unknown_sources_target_sdk("targetSdkVersion:'25'")
        with self.assertRaisesRegex(ValueError, "could not read"):
            validate_release.validate_install_unknown_sources_target_sdk("package: name='example'")

    def test_expected_clean_semver_version_and_asset_names(self):
        config = validate_release.load_config()
        # The 5.3.0 identity is the next numeric release after the
        # published 4.0.0 (4000000). Keep these literals so the test checks the
        # release contract itself rather than echoing the configured values.
        self.assertEqual(config["VERSION_NAME"], "5.3.0")
        self.assertEqual(config["DISPLAY_VERSION"], "5.3")
        self.assertEqual(config["VERSION_CODE"], "5030000")
        self.assertEqual(config["VERSION_TAG"], "v5.3.0")
        self.assertEqual(config["RELEASE_NAME"], "YTArk 5.3")
        # The public filename carries the full ABI suffix; the internal
        # architecture key stays in build tooling and CLI flags.
        self.assertEqual(config["APK_ARMV7"], "YTArk-v5.3.0-armeabi-v7a.apk")
        self.assertEqual(validate_release.apk_filename(config["VERSION_NAME"], "armv7"), config["APK_ARMV7"])
        self.assertTrue(config["APK_ARMV7"].endswith("-armeabi-v7a.apk"))
        # Only one architecture is published from 2.1.2 onwards.
        self.assertNotIn("APK_ARM64", config)
        self.assertEqual(list(validate_release.ARCHITECTURES), ["armv7"])
        self.assertEqual(validate_release.REQUIRED_BASE_APKS, ("cobalt-arm.apk",))
        with self.assertRaises(ValueError):
            validate_release.apk_filename(config["VERSION_NAME"], "arm64")
        self.assertEqual(validate_release.version_code_for_release("2.0.4"), 2000400)
        self.assertEqual(validate_release.version_code_for_release("2.0.4-ytark.17"), 20017)
        self.assertEqual(validate_release.version_code_for_release("2.0.2-personal.14"), 20014)
        self.assertLess(
            validate_release._numeric_version_key("2.0.4-ytark.17"),
            validate_release._numeric_version_key("2.1.0"),
        )
        self.assertLess(
            validate_release._numeric_version_key("2.0.4-ytark.17"),
            validate_release._numeric_version_key("2.0.4"),
        )
        with self.assertRaises(ValueError):
            validate_release.apk_filename(config["VERSION_NAME"], "4k")
        with self.assertRaises(ValueError):
            validate_release.version_code_for_release("2.1.0-rc.1")

    def test_release_version_code_exceeds_historical_published_serial(self):
        config = validate_release.load_config()
        latest = {
            "tag_name": "v2.0.4-ytark.17",
            "draft": False,
            "prerelease": False,
            "body": "Version 2.0.4-ytark.17 (versionCode 20017)",
        }
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "latest.json"
            path.write_text(json.dumps(latest), encoding="utf-8")
            validate_release.check_version(str(path))
        self.assertGreater(int(config["VERSION_CODE"]), 20017)

    def test_release_version_code_exceeds_every_published_stable_release(self):
        latest = {
            "tag_name": "v3.3.0", "draft": False, "prerelease": False,
            "body": "YTArk 3.3.0 (versionCode 3030000)",
        }
        releases = [
            latest,
            {
                "tag_name": "v3.2.0", "draft": False, "prerelease": False,
                "body": "YTArk 3.2.0 (versionCode 3020000)",
            },
            {
                "tag_name": "v3.1.0", "draft": False, "prerelease": False,
                "body": "YTArk 3.1.0 (versionCode 3010000)",
            },
            {
                "tag_name": "v2.9.0", "draft": False, "prerelease": False,
                "body": "YTArk 2.9.0 (versionCode 2090000)",
            },
            {
                "tag_name": "v2.0.4-ytark.16", "draft": False, "prerelease": False,
                "body": "Version 2.0.4-ytark.16 (versionCode 20016)",
            },
            {
                "tag_name": "v2.0.3-ytark.15", "draft": False, "prerelease": False,
                "body": "Version 2.0.3-ytark.15 (versionCode 20015)",
            },
            {
                "tag_name": "v2.1.2", "draft": False, "prerelease": False,
                "body": "YTArk 2.1.2\n\nAndroid versionCode: 2010200\n",
            },
            {"tag_name": "v99.0.0", "draft": True, "prerelease": False, "body": ""},
            {"tag_name": "v99.0.0-rc.1", "draft": False, "prerelease": True, "body": ""},
        ]
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            latest_path = root / "latest.json"
            releases_path = root / "releases.json"
            latest_path.write_text(json.dumps(latest), encoding="utf-8")
            self.assertGreater(int(validate_release.load_config()["VERSION_CODE"]), 3040000)
            releases_path.write_text(json.dumps([releases[:5], releases[5:]]), encoding="utf-8")
            validate_release.check_version(str(latest_path), str(releases_path))

            # A published release above the candidate (5.3.1 = 5030100) must block it.
            too_high = dict(releases[1])
            too_high["tag_name"] = "v5.3.1"
            too_high["body"] = "Version 5.3.1 (versionCode 5030100)"
            releases_path.write_text(json.dumps(releases + [too_high]), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "must exceed every published release|must be newer"):
                validate_release.check_version(str(latest_path), str(releases_path))

            inconsistent = dict(releases[4])
            inconsistent["body"] = "Version 2.0.4-ytark.16 (versionCode 20017)"
            releases_path.write_text(json.dumps(releases[:1] + [inconsistent]), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "versionCode 20017, expected 20016"):
                validate_release.check_version(str(latest_path), str(releases_path))

    def test_pinned_upstream_asset_names_urls_and_digests(self):
        release = {
            "tag_name": "v2.0.3",
            "draft": False,
            "prerelease": False,
            "assets": [
                {
                    "name": "cobalt-arm.apk",
                    "size": 80_570_825,
                    "digest": "sha256:72a3527f520db3a1b414916ad96481244e451c41e272ae33344ae5e79abb37dd",
                    "browser_download_url": "https://github.com/reisxd/TizenTubeCobalt/releases/download/v2.0.3/cobalt-arm.apk",
                },
                {
                    "name": "cobalt-arm64.apk",
                    "size": 153_048_724,
                    "digest": "sha256:4e3df211abb243cb06b06ba3676fe62c3d5b59baa47c1a0050cb180b3493e539",
                    "browser_download_url": "https://github.com/reisxd/TizenTubeCobalt/releases/download/v2.0.3/cobalt-arm64.apk",
                },
            ],
        }
        armv7 = fetch_base_apks.validate_release_asset(release, "v2.0.3", "armv7")
        self.assertEqual(armv7["abi"], "armeabi-v7a")
        self.assertEqual(armv7["library"], "lib/armeabi-v7a/libchrobalt.so")
        self.assertEqual(list(fetch_base_apks.BASE_ASSETS), ["armv7"])
        # The upstream ARM64 asset still exists, but it is not packageable.
        with self.assertRaises(ValueError):
            fetch_base_apks.validate_release_asset(release, "v2.0.3", "arm64")

        bad = json.loads(json.dumps(release))
        bad["assets"][0]["browser_download_url"] = "https://example.invalid/cobalt-arm.apk"
        with self.assertRaises(ValueError):
            fetch_base_apks.validate_release_asset(bad, "v2.0.3", "armv7")
        with self.assertRaises(ValueError):
            fetch_base_apks.validate_release_asset(release, "v2.0.2", "armv7")
        changed_digest = json.loads(json.dumps(release))
        changed_digest["assets"][0]["digest"] = "sha256:" + "a" * 64
        with self.assertRaises(ValueError):
            fetch_base_apks.validate_release_asset(changed_digest, "v2.0.3", "armv7")
        missing_digest = json.loads(json.dumps(release))
        missing_digest["assets"][0].pop("digest")
        with self.assertRaises(ValueError):
            fetch_base_apks.validate_release_asset(missing_digest, "v2.0.3", "armv7")
        changed_size = json.loads(json.dumps(release))
        changed_size["assets"][0]["size"] += 1
        with self.assertRaises(ValueError):
            fetch_base_apks.validate_release_asset(changed_size, "v2.0.3", "armv7")
        duplicate = json.loads(json.dumps(release))
        duplicate["assets"].append(dict(duplicate["assets"][0]))
        with self.assertRaises(ValueError):
            fetch_base_apks.validate_release_asset(duplicate, "v2.0.3", "armv7")
        with self.assertRaises(ValueError):
            fetch_base_apks.validate_release_asset(release, "v2.0.3", "x86")

    def test_base_native_abi_and_dex_checks_reject_mismatched_architecture(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            good = root / "armv7.apk"
            with zipfile.ZipFile(good, "w") as apk:
                apk.writestr("lib/armeabi-v7a/libchrobalt.so", b"native-armv7")
                apk.writestr("classes.dex", b"dex")
            fetch_base_apks.verify_base_native_abi(good, "armv7")
            repack_apk.validate_base_architecture(str(good), "armv7")
            with self.assertRaises(ValueError):
                fetch_base_apks.verify_base_native_abi(good, "arm64")
            with self.assertRaises(SystemExit):
                repack_apk.validate_base_architecture(str(good), "arm64")

            mixed = root / "mixed.apk"
            with zipfile.ZipFile(mixed, "w") as apk:
                apk.writestr("lib/armeabi-v7a/libchrobalt.so", b"native-armv7")
                apk.writestr("lib/arm64-v8a/libchrobalt.so", b"native-arm64")
                apk.writestr("classes.dex", b"dex")
            with self.assertRaises(ValueError):
                fetch_base_apks.verify_base_native_abi(mixed, "armv7")

            no_dex = root / "no-dex.apk"
            with zipfile.ZipFile(no_dex, "w") as apk:
                apk.writestr("lib/armeabi-v7a/libchrobalt.so", b"native-armv7")
            with self.assertRaises(ValueError):
                fetch_base_apks.verify_base_native_abi(no_dex, "armv7")

    def site_list_library(self, text):
        """`text`, the unused site and a word that points at it, as in the Cobalt library."""
        site = len(text)
        library = text + repack_apk.UNUSED_SITE + b"\0"
        code = len(library)
        library += b"code" + ((site - code) & 0xFFFFFFFF).to_bytes(4, "little") + b"more"
        for name, value in {"SITE_LIST_CODE": (code, code + 8), "SITE_WORD": code + 4, "SITE_WORD_BASE": code,
                            "SITE_LIST_CODE_SHA256": hashlib.sha256(library[code:code + 8]).hexdigest()}.items():
            patcher = patch.object(repack_apk, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        return library

    def test_the_unused_site_gives_way_to_the_dislike_count_service(self):
        launch_check = (ROOT / "tools/tests/data/upstream-launch-check.txt").read_bytes()
        library = repack_apk.replace_launch_check(self.site_list_library(b"a\0" + launch_check + b"\0"))
        patched = repack_apk.allow_site(library)
        at = repack_apk.SITE_WORD
        self.assertEqual((patched[:at], patched[at + 4:], len(patched)), (library[:at], library[at + 4:], len(library)))
        target = (repack_apk.SITE_WORD_BASE + int.from_bytes(patched[at:at + 4], "little")) & 0xFFFFFFFF
        self.assertEqual(patched[target:].split(b"\0")[0], b"returnyoutubedislikeapi.com")
        # The name is a comment to the page, at the very end of the launch check.
        self.assertTrue(repack_apk.launch_check().endswith(b"\n//returnyoutubedislikeapi.com"))
        self.assertEqual(len(repack_apk.launch_check()), repack_apk.OLD_LAUNCH_CHECK_LENGTH)
        for changed in (patched, library[:at] + b"\1" + library[at + 1:],
                        library.replace(repack_apk.UNUSED_SITE, b"tizentube.xyz"),
                        library.replace(b"//returnyoutubedislikeapi.com", b"//returnyoutubedislikeapi.net"),
                        library + b"//returnyoutubedislikeapi.com\0"):
            with self.assertRaises(SystemExit):
                repack_apk.allow_site(changed)

    def test_repacker_allows_only_exact_userscript_literal_replacement(self):
        config = validate_release.load_config()
        script_url = f"https://cdn.jsdelivr.net/gh/2archiver/YTArk@{config['SCRIPT_TAG']}/userScript.js#v="
        replacement = repack_apk.make_replacement_url(script_url)
        launch_check = (ROOT / "tools/tests/data/upstream-launch-check.txt").read_bytes()
        original_library = self.site_list_library(b"ELF-prefix\0" + repack_apk.OLD_SCRIPT_URL + b"\0" + launch_check + b"\0suffix\0")
        only_url = original_library.replace(repack_apk.OLD_SCRIPT_URL, replacement)
        patched_library = repack_apk.allow_site(only_url.replace(launch_check, repack_apk.launch_check()))
        self.assertEqual(len(patched_library), len(original_library))
        self.assertNotIn(b"TizenTube userscript", patched_library)
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            base = root / "base.apk"
            rebuilt = root / "rebuilt.apk"
            with zipfile.ZipFile(base, "w") as apk:
                apk.writestr("lib/armeabi-v7a/libchrobalt.so", original_library)
                apk.writestr("lib/armeabi-v7a/libother.so", b"unchanged-native")
                apk.writestr("classes.dex", b"original dex")
            with zipfile.ZipFile(rebuilt, "w") as apk:
                apk.writestr("lib/armeabi-v7a/libchrobalt.so", patched_library)
                apk.writestr("lib/armeabi-v7a/libother.so", b"unchanged-native")
                apk.writestr("classes.dex", b"original dex")
                apk.writestr("classes2.dex", b"updater dex")
            repack_apk.verify_preserved_native_and_dex(str(base), str(rebuilt), "armv7", script_url)

            corrupted = root / "corrupted.apk"
            with zipfile.ZipFile(corrupted, "w") as apk:
                apk.writestr("lib/armeabi-v7a/libchrobalt.so", patched_library + b"tampered")
                apk.writestr("lib/armeabi-v7a/libother.so", b"changed-native")
                apk.writestr("classes.dex", b"original dex")
            with self.assertRaises(SystemExit):
                repack_apk.verify_preserved_native_and_dex(str(base), str(corrupted), "armv7", script_url)

    def test_launch_check_is_replaced_only_when_it_is_the_pinned_one(self):
        launch_check = (ROOT / "tools/tests/data/upstream-launch-check.txt").read_bytes()
        self.assertEqual(len(launch_check), repack_apk.OLD_LAUNCH_CHECK_LENGTH)
        library = b"a\0" + launch_check + b"\0b"
        patched = repack_apk.replace_launch_check(library)
        self.assertEqual((patched[:2], patched[-2:], len(patched)), (b"a\0", b"\0b", len(library)))
        self.assertIn(b"document.currentScript", patched)
        for changed in (b"a\0b", library + launch_check, library.replace(b"'HEAD'", b"'POST'"),
                        library.replace(b"      \0b", b"      ;b")):
            with self.assertRaises(SystemExit):
                repack_apk.replace_launch_check(changed)

    def test_release_checksums_are_exact_and_cover_only_published_files(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            armv7 = root / "candidate-armv7.apk"
            script = root / "userScript.js"
            armv7.write_bytes(b"armv7 apk")
            script.write_bytes(b"exact script bytes")
            checksum_file = root / "SHA256SUMS.txt"
            entries = []
            for path in (armv7, script):
                entries.append(f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}")
            checksum_file.write_text("\n".join(entries) + "\n", encoding="utf-8")
            validate_release.check_checksums(str(checksum_file), str(armv7), str(script))
            armv7.write_bytes(b"changed")
            with self.assertRaises(ValueError):
                validate_release.check_checksums(str(checksum_file), str(armv7), str(script))

            armv7.write_bytes(b"armv7 apk")
            extra = root / "YTArk-v2.1.2-arm64.apk"
            extra.write_bytes(b"legacy arm64 apk")
            with_legacy = root / "SHA256SUMS-with-legacy.txt"
            with_legacy.write_text(
                "\n".join(entries + [
                    f"{hashlib.sha256(extra.read_bytes()).hexdigest()}  {extra.name}",
                ]) + "\n",
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "not part of this release"):
                validate_release.check_checksums(str(with_legacy), str(armv7), str(script))

            duplicate = root / "duplicate.txt"
            duplicate.write_text(entries[0] + "\n" + entries[0] + "\n", encoding="utf-8")
            with self.assertRaises(ValueError):
                validate_release.parse_checksum_file(str(duplicate))

    def test_repacker_keeps_a_real_leanback_launcher_and_optional_touchscreen(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            manifest = root / "AndroidManifest.xml"
            manifest.write_text("""<?xml version="1.0"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="io.gh.reisxd.tizentube.cobalt">
    <uses-feature android:name="android.hardware.touchscreen" android:required="true" />
    <uses-feature android:name="android.hardware.camera" android:required="true" />
    <application android:label="TizenTube">
        <activity android:name="dev.cobalt.app.MainActivity" android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
            </intent-filter>
        </activity>
    </application>
</manifest>
""", encoding="utf-8")
            repack_apk.patch_tv_manifest_compatibility(str(root))
            repack_apk.patch_launcher_icon(str(root))
            first = manifest.read_text(encoding="utf-8")
            self.assertIn('android:name="dev.cobalt.app.MainActivity"', first)
            self.assertIn('android:exported="true"', first)
            self.assertIn('android.intent.action.MAIN', first)
            self.assertIn('android.intent.category.LEANBACK_LAUNCHER', first)
            self.assertIn('android:name="android.hardware.touchscreen" android:required="false"', first)
            self.assertIn('android:name="android.hardware.camera" android:required="false"', first)
            self.assertIn('android:icon="@mipmap/ytark_launcher"', first)
            self.assertIn('android:banner="@drawable/ytark_banner"', first)
            repack_apk.patch_tv_manifest_compatibility(str(root))
            second = manifest.read_text(encoding="utf-8")
            self.assertEqual(second.count('android.intent.category.LEANBACK_LAUNCHER'), 1)
            self.assertEqual(second.count('android.hardware.touchscreen'), 1)

    def test_base_checksum_manifest_requires_the_armv7_upstream_apk(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            base_dir = root / "base"
            base_dir.mkdir()
            checksums = []
            for name, payload in (("cobalt-arm.apk", b"v7"),):
                path = base_dir / name
                path.write_bytes(payload)
                checksums.append(f"{hashlib.sha256(payload).hexdigest()}  {name}")
            checksum_file = root / "base-apk-sha256.txt"
            checksum_file.write_text("\n".join(checksums) + "\n", encoding="utf-8")
            validate_release.check_base_checksums(str(checksum_file), str(base_dir))
            (base_dir / "cobalt-arm.apk").write_bytes(b"tampered")
            with self.assertRaises(ValueError):
                validate_release.check_base_checksums(str(checksum_file), str(base_dir))

    def test_compiled_manifest_must_keep_tv_launcher_icon_and_optional_touchscreen(self):
        tree = """E: manifest
  E: uses-feature (line=1)
    A: android:name(0x01010003)="android.hardware.touchscreen"
    A: android:required(0x0101028e)=(type 0x12)0x0
  E: application (line=4)
    A: android:icon(0x01010002)=@0x7f080001
    A: android:banner(0x0101020c)=@0x7f080002
    E: activity (line=7)
      A: android:name(0x01010003)="dev.cobalt.app.MainActivity"
      A: android:exported(0x01010010)=(type 0x12)0xffffffff
      A: android:icon(0x01010002)=@0x7f080001
      E: intent-filter (line=11)
        E: action (line=12)
          A: android:name(0x01010003)="android.intent.action.MAIN"
        E: category (line=14)
          A: android:name(0x01010003)="android.intent.category.LEANBACK_LAUNCHER"
"""
        resources = """resource 0x7f080001 io.github.twoarchiver.ytark:mipmap/ytark_launcher
resource 0x7f080002 io.github.twoarchiver.ytark:drawable/ytark_banner
resource 0x7f080003 io.github.twoarchiver.ytark:drawable/ytark_launcher_monochrome
"""
        with patch.object(validate_release, "run", side_effect=[tree, resources]):
            validate_release.validate_compiled_manifest(Path("candidate.apk"), "aapt")

        required_touchscreen = tree.replace("(type 0x12)0x0", "(type 0x12)0xffffffff")
        with patch.object(validate_release, "run", side_effect=[required_touchscreen, resources]):
            with self.assertRaises(ValueError):
                validate_release.validate_compiled_manifest(Path("candidate.apk"), "aapt")

        missing_leanback = tree.replace("android.intent.category.LEANBACK_LAUNCHER", "android.intent.category.LAUNCHER")
        with patch.object(validate_release, "run", side_effect=[missing_leanback, resources]):
            with self.assertRaises(ValueError):
                validate_release.validate_compiled_manifest(Path("candidate.apk"), "aapt")

    def test_release_contract_requires_the_armv7_asset_and_truthful_guidance(self):
        config = validate_release.load_config()
        body = f"""# YTArk {config['DISPLAY_VERSION']}
Android package `{validate_release.APP_ID}`
Version {config['DISPLAY_VERSION']} ({config['VERSION_NAME']}; versionCode {config['VERSION_CODE']})
TizenTubeCobalt {config['BASE_TAG']}
{config['APK_ARMV7']} armeabi-v7a
Only ARMv7 is published; an Android userspace whose abilist contains only
arm64-v8a (a 64-bit-only system) cannot install this release.
4K does not select an APK architecture.
"""
        # The public release contract attaches exactly one asset:
        # the validated signed ARMv7 APK. Checksums, the userscript
        # bundle and notices stay private build evidence or are
        # delivered by their immutable git tag.
        assets = [{
            "name": config["APK_ARMV7"],
            "size": 10,
            "digest": "sha256:" + "a" * 64,
            "browser_download_url": f"https://github.com/2archiver/YTArk/releases/download/{config['VERSION_TAG']}/{config['APK_ARMV7']}",
        }]
        release = {
            "name": config["RELEASE_NAME"],
            "tag_name": config["VERSION_TAG"],
            "draft": True,
            "prerelease": False,
            "body": body,
            "assets": assets,
        }
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "release.json"
            path.write_text(json.dumps(release), encoding="utf-8")
            validate_release.verify_release(str(path), "draft", None)
            published = dict(release, draft=False)
            path.write_text(json.dumps(published), encoding="utf-8")
            validate_release.verify_release(str(path), "published", None)
            prerelease = dict(published, prerelease=True)
            path.write_text(json.dumps(prerelease), encoding="utf-8")
            with self.assertRaises(ValueError):
                validate_release.verify_release(str(path), "published", None)
            broken = dict(release)
            broken["assets"] = [asset for asset in assets if asset["name"] != config["APK_ARMV7"]]
            path.write_text(json.dumps(broken), encoding="utf-8")
            with self.assertRaises(ValueError):
                validate_release.verify_release(str(path), "draft", None)
            # A second attached asset violates the one-APK contract,
            # even when it is not another APK.
            extra = dict(release)
            extra["assets"] = assets + [{
                "name": "SHA256SUMS.txt", "size": 10, "digest": "",
                "browser_download_url": f"https://github.com/2archiver/YTArk/releases/download/{config['VERSION_TAG']}/SHA256SUMS.txt",
            }]
            path.write_text(json.dumps(extra), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "exactly one asset"):
                validate_release.verify_release(str(path), "draft", None)
            # The legacy internal-key filename is history, not a
            # publishable name for a new release.
            legacy = dict(release)
            legacy["assets"] = [{
                "name": config["APK_ARMV7"].replace("-armeabi-v7a.apk", "-armv7.apk"),
                "size": 10, "digest": "sha256:" + "a" * 64,
                "browser_download_url": f"https://github.com/2archiver/YTArk/releases/download/{config['VERSION_TAG']}/{config['APK_ARMV7']}",
            }]
            path.write_text(json.dumps(legacy), encoding="utf-8")
            with self.assertRaises(ValueError):
                validate_release.verify_release(str(path), "draft", None)

    def test_rendered_release_notes_satisfy_the_verify_release_contract(self):
        """Render the notes exactly as the publish job does and check every gate."""
        template = (ROOT / "tools" / "render_release_notes.sh").read_text(encoding="utf-8")
        for forbidden in ("APK_ARM64", "cobalt-arm64.apk", "ytark-dual-abi"):
            self.assertNotIn(forbidden, template,
                             "the release script still advertises a second architecture")
        body = template.split("cat > release-notes.md <<EOF", 1)[1].split("\nEOF\n", 1)[0]
        config = validate_release.load_config()
        environment = dict(os.environ, **{
            "GH_TOKEN": "test-token",
            "GITHUB_REPOSITORY": "2archiver/YTArk",
            "GITHUB_SHA": "0" * 40,
            "APP_ID": validate_release.APP_ID,
            "APP_NAME": validate_release.APP_NAME,
            **{key: config[key] for key in (
                "VERSION_NAME", "DISPLAY_VERSION", "VERSION_CODE", "VERSION_TAG",
                "SCRIPT_TAG", "BASE_TAG", "APK_ARMV7")},
            "SIGNING_CERT_SHA256": "b9cb7e4b4d5179870e672e850f5d3661f02c248f943dbaf10cd78cd0c047eaae",
        })
        # The What changed section is generated from CHANGELOG.md exactly as
        # render_release_notes.sh does it.
        what_changed = build_changelog.release_notes_section(build_changelog.load()[0], config["VERSION_NAME"])
        environment["WHAT_CHANGED"] = what_changed.rstrip("\n")
        self.assertIn("WHAT_CHANGED", template)
        script = "cat <<YTARK_NOTES_EOF\n" + body + "\nYTARK_NOTES_EOF\n"
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "render-notes.sh"
            path.write_text(script, encoding="utf-8")
            rendered = subprocess.run(
                ["bash", str(path)], check=True, capture_output=True,
                text=True, env=environment).stdout
        for required in (
            validate_release.APP_ID, config["DISPLAY_VERSION"], config["VERSION_NAME"],
            config["VERSION_CODE"], "TizenTubeCobalt", config["APK_ARMV7"],
            "4K does not select an APK architecture", "arm64-v8a", "armeabi-v7a",
            "ARMv7", "64-bit", config["VERSION_TAG"],
        ):
            self.assertIn(required, rendered,
                          f"the rendered release notes lost required guidance: {required}")
        self.assertEqual(validate_release.parse_release_version_code(rendered),
                         int(config["VERSION_CODE"]))
        self.assertEqual(prepare_update_smoke.release_app_id(rendered),
                         validate_release.APP_ID,
                         "today's notes must be readable by the next release's prior-APK gate")
        self.assertNotRegex(rendered, r"personal\s+tube\s+tv")
        # Technical history is not dumped into the user-facing release page.
        self.assertNotIn("### Defaults and migration", rendered)
        self.assertNotIn("settings schema 4", rendered)
        self.assertIn("Known limitations:", rendered)
        self.assertLessEqual(len(rendered.split()), 110)
        self.assertNotIn("${WHAT_CHANGED}", rendered)

    def test_prior_package_metadata_from_published_29_notes(self):
        # Exact metadata line from v2.9.0 (run 38522902531). The old table-only
        # reader stopped run 38547734939 before downloading the prior APK.
        body = "<!-- Package io.github.twoarchiver.ytark; 2.9.0; versionCode 2090000; base TizenTubeCobalt v2.0.2. -->"
        self.assertEqual(prepare_update_smoke.release_app_id(body), validate_release.APP_ID)
        self.assertEqual(validate_release.parse_release_version_code(body), 2090000)

    def test_prior_package_metadata_keeps_legacy_formats(self):
        for label in ("App ID", "Android package"):
            for separator in ("|", ":"):
                with self.subTest(label=label, separator=separator):
                    self.assertEqual(prepare_update_smoke.release_app_id(
                        f"{label} {separator} `{validate_release.APP_ID}`"),
                        validate_release.APP_ID)

    def test_prior_package_metadata_is_required_and_unambiguous(self):
        for body in ("", "YTArk release", "Package io.github.twoarchiver.ytark",
                     "<!-- Package io.github.twoarchiver.ytark; unclosed"):
            with self.subTest(body=body), self.assertRaisesRegex(ValueError, "missing its app ID"):
                prepare_update_smoke.release_app_id(body)
        comment = f"<!-- Package {validate_release.APP_ID}; 2.9.0; versionCode 2090000; base TizenTubeCobalt v2.0.2. -->"
        same = f"App ID: `{validate_release.APP_ID}`"
        self.assertEqual(prepare_update_smoke.release_app_id(comment + same), validate_release.APP_ID)
        for body in (comment + "App ID: `other.package`",
                     comment + "<!-- Package other.package; 2.9.0; -->"):
            with self.subTest(body=body), self.assertRaisesRegex(ValueError, "conflicting app ID"):
                prepare_update_smoke.release_app_id(body)

    def test_prior_package_metadata_does_not_assume_the_production_app_id(self):
        self.assertEqual(prepare_update_smoke.release_app_id(
            "<!-- Package other.package; 2.9.0; versionCode 2090000; base TizenTubeCobalt v2.0.2. -->"),
            "other.package")

    def test_previous_update_smoke_rejects_nonofficial_urls(self):
        name = "YTArk-v2.0.3-ytark.15-armv7.apk"
        official = prepare_update_smoke.RELEASE_PREFIX + "v2.0.3-ytark.15/" + name
        self.assertEqual(
            prepare_update_smoke.official_asset_url("v2.0.3-ytark.15", name, official), official
        )
        with self.assertRaises(ValueError):
            prepare_update_smoke.official_asset_url(
                "v2.0.3-ytark.15", name, "https://github.com.evil.example/" + name
            )




def _packaged_apk(node: apk_manifest.NodeSpec, directory: str) -> str:
    """Write a real APK-like zip whose manifest is the encoded node tree."""
    payload = io.BytesIO()
    with zipfile.ZipFile(payload, "w") as archive:
        archive.writestr("AndroidManifest.xml", apk_manifest.encode_axml(node))
        archive.writestr("classes.dex", b"dex\n035\x00")
    path = os.path.join(directory, "candidate.apk")
    with open(path, "wb") as handle:
        handle.write(payload.getvalue())
    return path


def _release_manifest(directory: str, *, target_sdk: int = 34,
                      install_permission=None, extra_permission_attributes=(),
                      exported_updates_screen: bool = False) -> str:
    config = validate_release.load_config()
    package = validate_release.APP_ID
    permissions = [apk_manifest.REQUEST_INSTALL_PACKAGES,
                   apk_manifest.RECEIVE_BOOT_COMPLETED] \
        if install_permission is None else install_permission
    updater = "io.github.twoarchiver.ytark.updater"
    node = apk_manifest.NodeSpec("manifest", (
        apk_manifest.attr("package", package, android=False),
        apk_manifest.attr("versionCode", int(config["VERSION_CODE"])),
        apk_manifest.attr("versionName", config["VERSION_NAME"]),
    ), (
        apk_manifest.NodeSpec("uses-sdk", (
            apk_manifest.attr("minSdkVersion", 24),
            apk_manifest.attr("targetSdkVersion", target_sdk))),
        *[apk_manifest.NodeSpec("uses-permission", tuple(
            [apk_manifest.attr("name", permission)] + list(attributes)))
          for permission, attributes in (
              [(permissions[0], extra_permission_attributes)] + [(p, ()) for p in permissions[1:]])
          ],
        apk_manifest.NodeSpec("uses-permission", (
            apk_manifest.attr("name", apk_manifest.RECEIVE_BOOT_COMPLETED),)),
        apk_manifest.NodeSpec("application", (), (
            apk_manifest.NodeSpec("activity", (
                apk_manifest.attr("name", f"{updater}.UpdateActivity"),
                apk_manifest.attr("exported", exported_updates_screen))),
            apk_manifest.NodeSpec("service", (
                apk_manifest.attr("name", f"{updater}.UpdateCheckJobService"),
                apk_manifest.attr("exported", False),
                apk_manifest.attr("permission", apk_manifest.BIND_JOB_SERVICE))),
            apk_manifest.NodeSpec("provider", (
                apk_manifest.attr("name", f"{updater}.UpdateBootstrapProvider"),
                apk_manifest.attr("authorities", f"{package}.ytarkupdater"),
                apk_manifest.attr("exported", False))),
            apk_manifest.NodeSpec("provider", (
                apk_manifest.attr("name", f"{updater}.PendingUpdateProvider"),
                apk_manifest.attr("authorities", f"{package}.ytarkupdater.files"),
                apk_manifest.attr("exported", False),
                apk_manifest.attr("grantUriPermissions", True)), (
                apk_manifest.NodeSpec("grant-uri-permission", (
                    apk_manifest.attr("path", "/update.apk"),)),)),
        )),
    ))
    return _packaged_apk(node, directory)


class PackagedManifestContractTests(unittest.TestCase):
    """The compiled manifest, not the source, decides install authorization."""

    def setUp(self):
        self.directory = tempfile.mkdtemp(prefix="ytark-packaged-")
        self.addCleanup(lambda: shutil.rmtree(self.directory, ignore_errors=True))

    def test_a_compatible_package_passes(self):
        facts = validate_release.validate_packaged_manifest(
            _release_manifest(self.directory))
        self.assertEqual(facts.package, validate_release.APP_ID)
        self.assertTrue(facts.install_capability()["can_be_granted"])

    def test_a_pre_android_8_target_is_rejected(self):
        path = _release_manifest(self.directory, target_sdk=25)
        with self.assertRaisesRegex(ValueError, "below the API 26"):
            validate_release.validate_packaged_manifest(path)

    def test_a_missing_declaration_is_rejected(self):
        # REQUEST_INSTALL_PACKAGES replaced by an unrelated permission.
        path = _release_manifest(
            self.directory,
            install_permission=["android.permission.INTERNET",
                                apk_manifest.RECEIVE_BOOT_COMPLETED])
        with self.assertRaisesRegex(ValueError, "request-install-packages-not-declared"):
            validate_release.validate_packaged_manifest(path)

    def test_an_sdk_capped_declaration_is_rejected(self):
        path = _release_manifest(
            self.directory,
            extra_permission_attributes=(apk_manifest.attr("maxSdkVersion", 22),))
        with self.assertRaisesRegex(ValueError, "maxSdkVersion=22"):
            validate_release.validate_packaged_manifest(path)

    def test_a_public_updates_screen_is_rejected(self):
        path = _release_manifest(self.directory, exported_updates_screen=True)
        with self.assertRaisesRegex(ValueError, "non-exported"):
            validate_release.validate_packaged_manifest(path)

    def test_the_audit_reports_an_unusable_package_without_raising(self):
        path = _release_manifest(self.directory, target_sdk=22)
        result = validate_release.audit_packaged_manifest(path)
        self.assertFalse(result["capability"]["can_be_granted"])
        with self.assertRaises(ValueError):
            validate_release.audit_packaged_manifest(path, require_capability=True)

    def test_the_audit_rejects_a_package_that_is_not_ytark(self):
        path = str(Path(__file__).resolve().parent / "data" / "apk" / "AndroidManifest_ShortName.apk")
        with self.assertRaisesRegex(ValueError, "Expected package"):
            validate_release.audit_packaged_manifest(path, expect_package=validate_release.APP_ID)
        result = validate_release.audit_packaged_manifest(path)
        self.assertEqual(result["facts"].target_sdk, 14)


if __name__ == "__main__":
    unittest.main()
