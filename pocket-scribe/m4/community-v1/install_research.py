#!/usr/bin/env python3
"""Compose upstream Kingdom community PR #1026 onto Research Companion 0.7.5.

This bridge owns no community business logic. The original community-v1 store
and UI are the only local owners; the Research Companion's model, Bible and
sermon tools retain their original implementation and private storage.
"""
from pathlib import Path
import re
import shutil

here = Path(__file__).resolve().parent
root = here.parent / "workspace"
assets = root / "android/app/src/main/assets"
page = assets / "kingdom.html"
activity = root / "android/app/src/main/java/org/kingdom/pocketscribe/MainActivity.java"
test_current = root / "tests/test_kingdom_android.py"
test_archive = root / "tests/test_kingdom_merged_apk.py"
assert page.is_file() and activity.is_file(), "Reconstruct Research Companion first"
assert test_current.is_file() or test_archive.is_file(), "Missing Kingdom shell regression test"

html = page.read_text(encoding="utf-8")
legacy = re.compile(r'<script data-koh="runtime">.*?</script>', flags=re.S)
assert len(legacy.findall(html)) == 1, "Expected one and only one legacy simulation runtime"
code = (here / "store.cjs").read_text(encoding="utf-8") + "\n" + (here / "ui.js").read_text(encoding="utf-8")
assert "</script" not in code.lower(), "Unsafe inline script boundary"
html = legacy.sub(lambda _ : '<script data-koh="community-local-v1">\n' + code + '\n</script>', html, count=1)

# Remove hardcoded sample people, resources, notices and fake proof before JS
# loads. Local communityUI will populate the five <main> elements from storage.
html, removed = re.subn(r'(<main>).*?(</main>)', r'\1\2', html, flags=re.S)
assert removed == 5, "Unexpected screen layout, refuse to leave fabricated examples"
html, replaced = re.subn(
    r'(<div class="screen active" data-screen="home">).*?(?=<main>)',
    r'\1\n    ', html, count=1, flags=re.S)
assert replaced == 1, "Unexpected home hero layout"
old_labels = (
    'Local Kingdom prototype · Service and federation are simulations',
    'Local Kingdom prototype; services and federation are simulations',
)
assert sum(html.count(label) for label in old_labels) == 1, "Unexpected simulated header"
for label in old_labels:
    html = html.replace(label, 'Local community workspace · no shared server connected')
html = html.replace('Local prototype · offline-first', 'Local community workspace · offline-first')
html = html.replace('<span class="notification-dot" aria-hidden="true"></span>', '')
page.write_text(html, encoding="utf-8")

# Adapt only the legacy shell checks, not the model / voice tests.
if test_current.is_file():
    tests = test_current.read_text(encoding="utf-8")
    old = "self.assertIn('simulations',h)"
    assert tests.count(old) == 1, "Expected old community simulation assertion"
    test_current.write_text(tests.replace(old, "self.assertIn('community-local-v1',h)"), encoding="utf-8")
if test_archive.is_file():
    tests = test_archive.read_text(encoding="utf-8")
    for old, new in (
        ("'koh.mobile.prototype.state.v1'", "'koh.community.local.v1'"),
        ("self.assertIn('simulations',p)", "self.assertIn('community-local-v1',p)"),
        ("self.assertIn('No cloud calls are made by this prototype',html)",
         "self.assertIn('no shared server connected',html)"),
    ):
        assert tests.count(old) == 1, "Expected old-shell assertion: " + old
        tests = tests.replace(old, new)
    test_archive.write_text(tests, encoding="utf-8")

# Launch the shared HTTPS *pilot* in the user's external browser. Never load
# untrusted shared-community pages into the privileged research WebView.
java = activity.read_text(encoding="utf-8")
anchor = re.compile(r'if\("file"\.equals\(uri\.getScheme\(\)\)\s*&&\s*uri\.getPath\(\)!=null\)\s*\{')
assert len(anchor.findall(java)) == 1, "Expected current Research Companion navigation guard"
bridge = '''
                if("koh-community".equals(uri.getScheme())){
                    if(!request.isForMainFrame())return true;
                    try {
                        boolean pairing="passport".equals(uri.getHost());
                        if(!pairing&&!"open".equals(uri.getHost()))throw new IllegalArgumentException();
                        String raw=uri.getQueryParameter("url");
                        if(raw==null||raw.length()>2048)throw new IllegalArgumentException();
                        java.net.URI target=new java.net.URI(raw);
                        String path=target.getRawPath();
                        if(!"https".equalsIgnoreCase(target.getScheme())
                            ||target.getHost()==null||target.getUserInfo()!=null
                            ||target.getRawQuery()!=null||target.getRawFragment()!=null
                            ||!(pairing?"/app/passport-device-pair-v1.html".equals(path):(path==null||path.isEmpty()||"/".equals(path))))
                            throw new IllegalArgumentException();
                        Intent open=new Intent(Intent.ACTION_VIEW,Uri.parse(target.toASCIIString()));
                        open.addCategory(Intent.CATEGORY_BROWSABLE);
                        MainActivity.this.startActivity(open);
                    }catch(Exception ex){
                        android.widget.Toast.makeText(MainActivity.this,
                            "Enter a trusted HTTPS community server and install a browser.",
                            android.widget.Toast.LENGTH_LONG).show();
                    }
                    return true;
                }
                '''
activity.write_text(anchor.sub(lambda m: bridge + m.group(0), java, count=1), encoding="utf-8")

# Run in the normal workspace test discovery alongside all research contracts.
shutil.copyfile(here / "integration_research_tests.py",
                root / "tests/test_kingdom_community_integration.py")
print("Integrated Kingdom local community and external shared-service entry, retained research runtime.")
