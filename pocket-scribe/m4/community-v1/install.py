from pathlib import Path
import re
here = Path(__file__).resolve().parent
assets = here.parent / 'workspace/android/app/src/main/assets'
p = assets / 'kingdom.html'
html = p.read_text()
# Leave the original navigation and sermon bridge in place; remove only the simulation runtime.
runtime = re.compile(r'<script data-koh="runtime">.*?</script>', re.S)
assert len(runtime.findall(html)) == 1, 'Expected one legacy community runtime'
code = (here / 'store.cjs').read_text() + '\n' + (here / 'ui.js').read_text()
assert '</script' not in code.lower()
html = runtime.sub(lambda _: '<script data-koh="community-local-v1">\n' + code + '\n</script>', html, count=1)
html = html.replace('Local Kingdom prototype; services and federation are simulations', 'Local community workspace; no shared server or federation connection')
p.write_text(html)
# Update only the old simulation assertion; retain research/native integration checks.
test = here.parent / 'workspace/tests/test_kingdom_android.py'
source = test.read_text()
assert "self.assertIn('simulations',h)" in source
test.write_text(source.replace("self.assertIn('simulations',h)", "self.assertIn('community-local-v1',h);self.assertIn('no shared server or federation connection',h)"))
