"""CHANGELOG.md is the single changelog source: these tests pin its structure,
the generated in-app module and the release-notes extraction."""

from __future__ import annotations

import json
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import build_changelog  # noqa: E402
import validate_release  # noqa: E402

# Every stable release published on GitHub (gh release list), newest first.
PUBLISHED = [
    ("5.2.0", "v5.2.0", "2026-12-30", 5020000, "s56"),
    ("5.1.0", "v5.1.0", "2026-12-27", 5010000, "s55"),
    ("5.0.0", "v5.0.0", "2026-12-22", 5000000, "s54"),
    ("4.7.0", "v4.7.0", "2026-12-18", 4070000, "s53"),
    ("4.6.1", "v4.6.1", "2026-12-12", 4060100, "s52"),
    ("4.6.0", "v4.6.0", "2026-12-12", 4060000, "s51"),
    ("4.5.1", "v4.5.1", "2026-12-11", 4050100, "s50"),
    ("4.4.3", "v4.4.3", "2026-11-03", 4040300, "s48"),
    ("4.4.2", "v4.4.2", "2026-11-03", 4040200, "s47"),
    ("4.4.1", "v4.4.1", "2026-11-03", 4040100, "s46"),
    ("4.4.0", "v4.4.0", "2026-11-03", 4040000, "s45"),
    ("4.3.0", "v4.3.0", "2026-10-22", 4030000, "s44"),
    ("4.2.0", "v4.2.0", "2026-10-21", 4020000, "s43"),
    ("4.1.0", "v4.1.0", "2026-10-21", 4010000, "s42"),
    ("4.0.0", "v4.0.0", "2026-10-20", 4000000, "s41"),
    ("3.9.0", "v3.9.0", "2026-10-19", 3090000, "s40"),
    ("3.8.0", "v3.8.0", "2026-10-19", 3080000, "s39"),
    ("3.7.0", "v3.7.0", "2026-10-17", 3070000, "s38"),
    ("3.6.0", "v3.6.0", "2026-10-16", 3060000, "s37"),
    ("3.5.2", "v3.5.2", "2026-10-16", 3050200, "s36"),
    ("3.5.1", "v3.5.1", "2026-10-16", 3050100, "s35"),
    ("3.5.0", "v3.5.0", "2026-10-15", 3050000, "s34"),
    ("3.4.0", "v3.4.0", "2026-10-15", 3040000, "s33"),
    ("3.3.0", "v3.3.0", "2026-10-15", 3030000, "s32"),
    ("3.2.0", "v3.2.0", "2026-10-14", 3020000, "s31"),
    ("3.1.0", "v3.1.0", "2026-10-14", 3010000, "s30"),
    ("3.0.0", "v3.0.0", "2026-10-14", 3000000, "s29"),
    ("2.9.0", "v2.9.0", "2026-10-14", 2090000, "s28"),
    ("2.8.0", "v2.8.0", "2026-10-13", 2080000, "s27"),
    ("2.7.0", "v2.7.0", "2026-10-13", 2070000, "s26"),
    ("2.6.0", "v2.6.0", "2026-10-13", 2060000, "s25"),
    ("2.5.0", "v2.5.0", "2026-10-11", 2050000, "s24"),
    ("2.4.0", "v2.4.0", "2026-10-11", 2040000, "s23"),
    ("2.3.0", "v2.3.0", "2026-10-11", 2030000, "s22"),
    ("2.2.0", "v2.2.0", "2026-10-11", 2020000, "s21"),
    ("2.1.2", "v2.1.2", "2026-10-11", 2010200, "s20"),
    ("2.1.1", "v2.1.1", "2026-10-11", 2010100, "s19"),
    ("2.1.0", "v2.1.0", "2026-10-10", 2010000, "s18"),
    ("2.0.4-ytark.17", "v2.0.4-ytark.17", "2026-10-09", 20017, "s17"),
    ("2.0.4-ytark.16", "v2.0.4-ytark.16", "2026-10-09", 20016, "s16"),
    ("2.0.3-ytark.15", "v2.0.3-ytark.15", "2026-10-09", 20015, "s15"),
    ("2.0.2-personal.14", "v2.0.2-personal.14", "2026-10-09", 20014, "s14"),
]

VALID = textwrap.dedent("""\
    # Changelog

    Intro text is ignored.

    ## [1.1.0] — Latest

    > Release tag `v1.1.0` · versionCode 1010000 · userscript `s2`

    Summary line.

    ### In the app
    - Plain change with `code` and a [link](https://example.com)
    - Second change

    ### Added
    - **Bold** feature with `code` and a [link](https://example.com)
      that continues here.
      - nested detail

    ## [1.0.0] — 2026-01-02

    > Published 2026-01-02 10:00 UTC as [App 1.0](https://github.com/2archiver/YTArk/releases/tag/v1.0.0) · tag `v1.0.0` · versionCode 1000000 · userscript `s1`

    First version.

    ### In the app
    - Everything is new

    ### Fixed
    - A fix.

    ## Unpublished drafts and other tags

    - `v1.0.0-probe` was a draft.
    """)


def parse(text: str) -> dict:
    model = build_changelog.parse(text)
    build_changelog.validate(model)
    return model


class ChangelogFormatTests(unittest.TestCase):
    def test_parses_versions_sections_items_and_notes(self):
        model = parse(VALID)
        first, second = model["entries"]
        self.assertEqual((first["version"], first["status"], first["date"]), ("1.1.0", "latest", None))
        self.assertEqual(first["meta"]["tag"], "v1.1.0")
        self.assertEqual(first["summary"], "Summary line.")
        items = first["sections"][1]["items"]
        self.assertEqual(items[0]["text"], "**Bold** feature with `code` and a [link](https://example.com) that continues here.")
        self.assertTrue(items[1]["nested"])
        self.assertEqual(second["meta"]["publishedAt"], "2026-01-02T10:00Z")
        self.assertEqual(second["meta"]["releaseUrl"], "https://github.com/2archiver/YTArk/releases/tag/v1.0.0")
        self.assertEqual(model["notes"][0]["title"], "Unpublished drafts and other tags")
        bundled = build_changelog.bundle_model(model, VALID)
        self.assertEqual(bundled["entries"][0], {
            "version": "1.1.0", "display": "1.1", "date": None, "summary": "Summary line.",
            "releaseUrl": "https://github.com/2archiver/YTArk/releases/tag/v1.1.0",
            "changes": ["Plain change with code and a link", "Second change"],
        }, "nothing technical and no release state reaches the app")
        self.assertNotIn("notes", bundled)
        self.assertEqual(bundled["entries"][1]["display"], "1.0")

    def test_rejects_structural_mistakes(self):
        cases = {
            "unsorted": VALID.replace("## [1.1.0] — Latest", "## [0.9.0] — Latest")
                             .replace("`v1.1.0`", "`v0.9.0`"),
            "unknown section": VALID.replace("### Fixed", "### Misc"),
            "angle brackets": VALID.replace("A fix.", "A <b>fix</b>."),
            "deprecated branding": VALID.replace("A fix.", "Personal  Tube TV fix."),
            "missing metadata": VALID.replace(
                "> Published 2026-01-02 10:00 UTC as [App 1.0](https://github.com/2archiver/YTArk/releases/tag/v1.0.0) · tag `v1.0.0` · versionCode 1000000 · userscript `s1`\n", ""),
            "published without link": VALID.replace(
                "[App 1.0](https://github.com/2archiver/YTArk/releases/tag/v1.0.0)", "App 1.0"),
            "date mismatch": VALID.replace("Published 2026-01-02", "Published 2026-01-03"),
            "undated with a time": VALID.replace("> Release tag", "> Published 2026-01-05 10:00 UTC. Release tag"),
            "wrong tag": VALID.replace("tag `v1.0.0`", "tag `v1.0.1`"),
            "duplicate version": VALID + "\n## [1.0.0] — 2026-01-02\n\n> Published 2026-01-02 10:00 UTC as [x](https://github.com/2archiver/YTArk/releases/tag/v1.0.0) · tag `v1.0.0` · versionCode 1000000 · userscript `s1`\n\nAgain.\n\n### In the app\n- again\n",
            "second latest": VALID.replace("## [1.0.0] — 2026-01-02", "## [1.0.0] — Latest")
                                    .replace("> Published 2026-01-02 10:00 UTC as", "> Planned as"),
            "old heading for a new version": VALID.replace("— Latest", "— Unreleased"),
            "no summary": VALID.replace("Summary line.\n", ""),
            "no changes for the app": VALID.replace("### In the app\n- Everything is new\n", ""),
            "too many changes": VALID.replace("- Second change\n", "- Second change\n" * 5),
            "nested change": VALID.replace("- Second change", "  - Second change"),
            "longer than a line": VALID.replace("Second change", "Second change " + "x" * 50),
        }
        for name, text in cases.items():
            with self.subTest(name):
                with self.assertRaises(build_changelog.ChangelogError):
                    parse(text)

    def test_the_app_can_never_say_a_version_is_not_out(self):
        """The text is written before the release and stays in the app after it."""
        for words in ("Not yet published", "not released", "Unreleased changes", "An unpublished build", "Release candidate",
                      "Draft notes", "Not tested on a TV", "UNVERIFIED on a TV", "Checks are NOT RUN", "Has not been released yet",
                      "Pre-release build", "versionCode 5"):
            for spot in ("Summary line.", "Second change", "Everything is new"):
                with self.subTest(words=words, spot=spot):
                    with self.assertRaises(build_changelog.ChangelogError):
                        parse(VALID.replace(spot, words))
        parse(VALID.replace("Second change", "The updater is not slow, and tests run"))

    def test_the_heading_never_changes_what_the_app_gets(self):
        dated = VALID.replace("— Latest", "— 2026-01-05").replace(
            "> Release tag", "> Published 2026-01-05 10:00 UTC as [App 1.1](https://github.com/2archiver/YTArk/releases/tag/v1.1.0) · tag")
        before, after = (build_changelog.bundle_model(parse(text), text)["entries"][0] for text in (VALID, dated))
        self.assertEqual({**before, "date": "2026-01-05"}, after)

    def test_versions_sort_like_android_version_codes(self):
        ordered = ["2.9.0", "2.8.0", "2.7.0", "2.6.0", "2.5.0", "2.4.0", "2.3.0", "2.2.0", "2.1.2", "2.1.0", "2.0.4", "2.0.4-ytark.17", "2.0.4-ytark.16", "2.0.2-personal.14"]
        keys = [build_changelog.version_key(version) for version in ordered]
        self.assertEqual(keys, sorted(keys, reverse=True))
        for version in ordered:
            self.assertEqual(build_changelog.version_key(version), validate_release._numeric_version_key(version))


class RepositoryChangelogTests(unittest.TestCase):
    def setUp(self):
        self.model, self.text = build_changelog.load()

    def test_documents_every_published_release_with_its_record(self):
        published = [entry for entry in self.model["entries"] if entry["status"] == "published"]
        self.assertEqual(
            [(entry["version"], entry["meta"]["tag"], entry["date"], entry["meta"]["versionCode"], entry["meta"]["scriptTag"])
             for entry in published],
            PUBLISHED,
        )
        for entry in published:
            self.assertEqual(entry["meta"]["releaseUrl"],
                             f"https://github.com/2archiver/YTArk/releases/tag/{entry['meta']['tag']}")
            self.assertEqual(validate_release.version_code_for_release(entry["version"]), entry["meta"]["versionCode"])

    def test_the_configured_release_is_the_newest_entry(self):
        config = validate_release.load_config()
        newest = self.model["entries"][0]
        self.assertEqual(newest["version"], config["VERSION_NAME"])
        self.assertEqual(newest["status"], "latest")
        self.assertIsNone(newest["date"], "no invented publication date")
        self.assertEqual(newest["meta"]["versionCode"], int(config["VERSION_CODE"]))
        self.assertEqual(newest["meta"]["scriptTag"], config["SCRIPT_TAG"])
        headings = [section["heading"] for section in newest["sections"]]
        for required in ("Changed", "Known limitations"):
            self.assertIn(required, headings)
        limitations = next(section for section in newest["sections"]
                           if section["heading"] == "Known limitations")
        self.assertTrue(any("NOT RUN" in item["text"] or "UNVERIFIED" in item["text"]
                            for item in limitations["items"]))

    def test_every_version_is_short_in_both_apps(self):
        """What is generated, not only what is written: JavaScript and Kotlin."""
        entries = json.loads(build_changelog.OUTPUT.read_text(encoding="utf-8").split(" = ", 1)[1].rsplit(";\n", 2)[0])["entries"]
        native = build_changelog.NATIVE_OUTPUT.read_text(encoding="utf-8")
        self.assertEqual([entry["version"] for entry in entries], [entry["version"] for entry in self.model["entries"]])
        for entry in entries:
            self.assertEqual(set(entry), {"version", "display", "date", "releaseUrl", "summary", "changes"})
            self.assertIn(len(entry["changes"]), range(1, 6), entry["version"])
            self.assertLessEqual(len(entry["summary"]), 36, entry["version"])
            for text in (entry["summary"], *entry["changes"]):
                self.assertLessEqual(len(text), 46, text)
                self.assertNotRegex(text, r"[<>`*\n]")
                self.assertNotRegex(text, build_changelog.NOT_FOR_THE_APP)
            details = json.dumps("\n".join("• " + change for change in entry["changes"]), ensure_ascii=False)
            self.assertIn(f'"{entry["version"]}" to {details}', native)
        self.assertNotRegex(native, build_changelog.NOT_FOR_THE_APP)

    def test_drafts_are_notes_not_versions(self):
        versions = [entry["version"] for entry in self.model["entries"]]
        self.assertFalse(any("probe" in version for version in versions))
        drafts = next(note for note in self.model["notes"] if "draft" in note["title"].lower())
        self.assertTrue(any("v2.2.0-probeJ" in item["text"] and "never published" in item["text"] for item in drafts["items"]))

    def test_bundled_module_is_current_and_deterministic(self):
        expected = build_changelog.render_module(self.model, self.text)
        self.assertEqual(build_changelog.OUTPUT.read_text(encoding="utf-8"), expected)
        self.assertEqual(build_changelog.render_module(self.model, self.text), expected)
        self.assertEqual(build_changelog.main(["--check"]), 0)

    def test_native_summaries_share_the_bundled_source_and_staleness_gate(self):
        self.assertEqual(build_changelog.NATIVE_OUTPUT.read_text(),
                         build_changelog.render_native(self.model, self.text))
        with tempfile.TemporaryDirectory() as temp:
            stale = Path(temp) / "ReleaseHighlights.generated.kt"
            stale.write_text("// stale")
            with patch.object(build_changelog, "NATIVE_OUTPUT", stale):
                self.assertEqual(build_changelog.main(["--check"]), 1)

    def test_short_summary_is_plain_bounded_and_never_cuts_words(self):
        short = build_changelog.short_summary
        self.assertEqual(short("<b>**Clear**</b> [notes](https://example.com) &amp; `text`"), "Clear notes & text")
        self.assertEqual(short(""), build_changelog.SUMMARY_FALLBACK)
        self.assertEqual(short("x" * 500), build_changelog.SUMMARY_FALLBACK)
        self.assertEqual(short("word " * 60), " ".join(["word"] * 40) + "…")
        self.assertLessEqual(len(short("release highlights " * 50)), 240)
        self.assertEqual(short("# First\n- Second"), "First Second")

    def test_check_fails_for_a_stale_module(self):
        with tempfile.TemporaryDirectory() as temp:
            stale = Path(temp) / "changelog.generated.js"
            stale.write_text("export default {};\n", encoding="utf-8")
            with patch.object(build_changelog, "OUTPUT", stale):
                self.assertEqual(build_changelog.main(["--check"]), 1)

    def test_release_notes_section_uses_the_changelog_and_no_other_version_code(self):
        config = validate_release.load_config()
        section = build_changelog.release_notes_section(self.model, config["VERSION_NAME"])
        self.assertNotIn("###", section)
        self.assertLessEqual(len(section.split()), 65)
        self.assertIn(len([line for line in section.splitlines() if line.startswith("- ")]), range(1, 6))
        self.assertIsNone(validate_release.parse_release_version_code(section),
                          "the section must not carry a versionCode the updater could misread")
        self.assertNotRegex(section, r"(?i)personal\s+tube\s+tv")
        with self.assertRaises(build_changelog.ChangelogError):
            build_changelog.release_notes_section(self.model, "9.9.9")

    def test_bundle_is_plain_text(self):
        bundled = json.dumps(build_changelog.bundle_model(self.model, self.text), ensure_ascii=False)
        self.assertNotIn("**", bundled)
        self.assertNotRegex(bundled, r"[<>]")


if __name__ == "__main__":
    unittest.main()
