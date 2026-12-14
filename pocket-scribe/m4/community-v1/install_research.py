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
test = root / "tests/test_kingdom_merged_apk.py"
assert page.is_file() and activity.is_file() and test.is_file(), "Reconstruct Research Companion first"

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
old_label = 'Local Kingdom prototype · Service and federation are simulations'
assert html.count(old_label) == 1, "Unexpected simulated header"
html = html.replace(old_label, 'Local community workspace · no shared server connected')
html = html.replace('Local prototype · offline-first', 'Local community workspace · offline-first')
html = html.replace('<span class="notification-dot" aria-hidden="true"></span>', '')
page.write_text(html, encoding="utf-8")

# Keep explicit existing research regression assertions, but update only those
# which intentionally checked that simulated community code was still present.
tests = test.read_text(encoding="utf-8")
for old, new in (
    ("'koh.mobile.prototype.state.v1'", "'koh.community.local.v1'"),
    ("self.assertIn('simulations',p)", "self.assertIn('community-local-v1',p)"),
    ("self.assertIn('No cloud calls are made by this prototype',html)",
     "self.assertIn('no shared server connected',html)"),
):
    assert tests.count(old) == 1, "Missing expected old-shell assertion: " + old
    tests = tests.replace(old, new)
test.write_text(tests, encoding="utf-8")

# Launch the shared HTTPS *pilot* in the user's external browser. Never load
# untrusted shared-community pages into the privileged research WebView.
java = activity.read_text(encoding="utf-8")
anchor = 'if("file".equals(uri.getScheme()) && uri.getPath()!=null){'
assert java.count(anchor) == 1, "Expected current Research Companion navigation guard"
bridge = '''
                if("koh-community".equals(uri.getScheme())){
                    if(!request.isForMainFrame())return true;
                    try {
                        if(!"open".equals(uri.getHost()))throw new IllegalArgumentException();
                        String raw=uri.getQueryParameter("url");
                        if(raw==null||raw.length()>2048)throw new IllegalArgumentException();
                        java.net.URI target=new java.net.URI(raw);
                        String path=target.getRawPath();
                        if(!"https".equalsIgnoreCase(target.getScheme())
                            ||target.getHost()==null||target.getUserInfo()!=null
                            ||target.getRawQuery()!=null||target.getRawFragment()!=null
                            ||!(path==null||path.isEmpty()||"/".equals(path)))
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
activity.write_text(java.replace(anchor, bridge + anchor, 1), encoding="utf-8")

# Run in the normal workspace test discovery alongside all research contracts.
shutil.copyfile(here / "integration_research_tests.py",
                root / "tests/test_kingdom_community_integration.py")
print("Integrated Kingdom local community and external shared-service entry, retained research runtime.")
