"""Cross-module acceptance contract: legacy simulations replaced, research preserved."""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "android/app/src/main/assets"
JAVA = ROOT / "android/app/src/main/java/org/kingdom/pocketscribe/MainActivity.java"


class CombinedKingdomContracts(unittest.TestCase):
    def test_five_local_community_sections_replace_simulations(self):
        html = (ASSETS / "kingdom.html").read_text(encoding="utf-8")
        self.assertEqual(html.count('<script data-koh="community-local-v1">'), 1)
        self.assertNotIn('<script data-koh="runtime">', html)
        self.assertIn("koh.community.local.v1", html)
        self.assertNotIn("koh.mobile.prototype.state.v1", html)
        for name in ("home", "needs", "services", "commons", "fellowship"):
            self.assertIn('data-screen="' + name + '"', html)
        self.assertIn("communityUI(communityStore(", html)
        self.assertIn("Local community workspace", html)

    def test_no_injected_demo_records_before_local_runtime(self):
        html = (ASSETS / "kingdom.html").read_text(encoding="utf-8")
        for value in ("4 public objects shared", "2 witnesses", "Promise due today"):
            self.assertNotIn(value, html)
        self.assertEqual(len(re.findall(r"<main>", html)), 5)
        self.assertEqual(len(re.findall(r"<main>\s*</main>", html)), 5)

    def test_shared_community_requires_explicit_external_browser(self):
        html = (ASSETS / "kingdom.html").read_text(encoding="utf-8")
        java = JAVA.read_text(encoding="utf-8")
        self.assertIn("koh-community://open", html)
        self.assertIn('if("koh-community".equals(uri.getScheme()))', java)
        self.assertIn("request.isForMainFrame()", java)
        self.assertIn('"https".equalsIgnoreCase(target.getScheme())', java)
        self.assertIn("target.getRawQuery()!=null", java)
        self.assertIn("target.getRawFragment()!=null", java)
        self.assertIn("target.getUserInfo()!=null", java)
        self.assertIn("Intent.ACTION_VIEW", java)
        self.assertNotIn("setAllowUniversalAccessFromFileURLs(true)", java)

    def test_research_companion_and_voice_unchanged(self):
        app = (ASSETS / "app.js").read_text(encoding="utf-8")
        study = (ASSETS / "index.html").read_text(encoding="utf-8")
        java = JAVA.read_text(encoding="utf-8")
        for name in ("DictionaryInstallStatus", "voice-input-disabled"):
            self.assertIn(name, app)
        for name in ("ask-form", "download-qwen", "download-kokoro"):
            self.assertIn(name, study)
        for name in ("ResearchTools", "SpeechRecognizer", "KokoroTtsService"):
            self.assertIn(name, java)

    def test_shared_server_not_in_android_webview(self):
        html = (ASSETS / "kingdom.html").read_text(encoding="utf-8")
        self.assertNotRegex(html, r'<script[^>]+src="https?://')
        self.assertIn("no shared server connected", html)
        self.assertNotIn("KOH_FED_ADMIN_TOKEN", html)


if __name__ == "__main__":
    unittest.main()
