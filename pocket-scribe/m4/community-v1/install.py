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

# Shared community runs in the user's external HTTPS browser, not the privileged research WebView.
activity = here.parent / 'workspace/android/app/src/main/java/org/kingdom/pocketscribe/MainActivity.java'
java = activity.read_text()
anchor = 'if("file".equals(uri.getScheme())&&uri.getPath()!=null){String local=uri.getPath();'
assert java.count(anchor) == 1, 'Expected exactly one local navigation guard'
bridge = '''if("koh-community".equals(uri.getScheme())){
                    try {
                        if(!"open".equals(uri.getHost()))return true;
                        String raw=uri.getQueryParameter("url");
                        if(raw==null||raw.length()>2048)throw new IllegalArgumentException();
                        java.net.URI target=new java.net.URI(raw);
                        if(!"https".equalsIgnoreCase(target.getScheme())||target.getHost()==null||target.getUserInfo()!=null||target.getRawQuery()!=null||target.getRawFragment()!=null||!(target.getPath().isEmpty()||"/".equals(target.getPath())))throw new IllegalArgumentException();
                        android.content.Intent intent=new android.content.Intent(android.content.Intent.ACTION_VIEW,android.net.Uri.parse(target.toASCIIString()));
                        intent.addCategory(android.content.Intent.CATEGORY_BROWSABLE);
                        MainActivity.this.startActivity(intent);
                    }catch(Exception ex){android.widget.Toast.makeText(MainActivity.this,"Enter a valid HTTPS community server or install a browser.",android.widget.Toast.LENGTH_LONG).show();}
                    return true;
                }
                '''
activity.write_text(java.replace(anchor,bridge+anchor,1))
with test.open('a') as out:
    out.write('\nclass TestCommunityLaunch(unittest.TestCase):\n def test_external_community_boundary(self):\n  h=(a/"kingdom.html").read_text()\n  self.assertIn("koh-community://open",h)\n  j=(r/"android/app/src/main/java/org/kingdom/pocketscribe/MainActivity.java").read_text()\n  self.assertIn("ACTION_VIEW",j)\n  self.assertIn("target.getUserInfo()!=null",j)\n  self.assertIn("target.getHost()==null",j)\n')
