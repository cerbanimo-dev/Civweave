#!/usr/bin/env python3
"""Build the browser target from the exact reconstructed research source, not from an APK."""
from pathlib import Path
import shutil, sys, re
source, dest = map(Path,sys.argv[1:3])
dest.mkdir(parents=True,exist_ok=True)
for file in ('app.js','index.html','styles.css','sigil.js','verse-word-renderer.js','dictionary-install-status.js','workshop-revision.js','appearance.js','appearance.css','scripture.js'):
    shutil.copyfile(source/file,dest/file)
shutil.copyfile(Path(__file__).with_name('research-api.js'),dest/'research-api.js')
p=dest/'app.js'; s=p.read_text()
def patch(old,new,count=1):
    global s
    assert s.count(old)==count, f'Browser adapter anchor changed: {old[:100]}'
    s=s.replace(old,new)
patch("  const method=options.method||'GET';","  if(!native)return window.KingdomBrowserAPI.request(path,options);\n  const method=options.method||'GET';")
patch("state.aiConfig.endpoint.startsWith('https://')","(!native||state.aiConfig.endpoint.startsWith('https://'))",2)
patch("$('#status').textContent=native?'Standalone · saved on phone':'Local development web';","$('#status').textContent=native?'Standalone · saved on phone':'Private browser storage';")
patch("$('#cancel-ai').hidden=!native;","$('#cancel-ai').hidden=false;")
patch("  if(!native)return;\n  $('#cancel-ai').disabled=true;","  if(!native){window.KingdomBrowserAPI.cancel();return;}\n  $('#cancel-ai').disabled=true;")
patch("if(native)window.PocketNative.cancelAi();","if(native)window.PocketNative.cancelAi();else window.KingdomBrowserAPI.cancel();",2)
patch("No indexed source excerpts found. Install a Bible pack or import books before requesting source-backed citations.","No retrieved source excerpts. Save and select sources manually; native Bible indexes are not available in the browser.")
patch("'No local source searches were needed.'","'Browser source excerpts only; no native Bible index searched.'")
patch("Import Qwen GGUF below or configure an endpoint.","Configure a local or trusted AI endpoint below.")
patch("Install a compatible local GGUF or configure an endpoint.","Configure a local or trusted AI endpoint.")
# Local speech only: cloud voices and browser dictation are not silently enabled.
patch("if(!native){toast('Read-aloud is available in the Android app');return}","if(!native){const voice=window.speechSynthesis?.getVoices().find(v=>v.localService&&v.lang.startsWith('en'));if(!voice){toast('No verified local browser voice available');return;}speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.voice=voice;u.rate=Number($('#speed').value);speechSynthesis.speak(u);return}")
patch("if(native)window.PocketNative.stopSpeaking();","if(native)window.PocketNative.stopSpeaking();else window.speechSynthesis?.cancel();")
patch("toast('On-device dictation requires the Android app')","toast('Use your device keyboard dictation in this browser')")
# Leave the original handlers attached to existing DOM IDs; mark platform-only
# controls hidden at build time. No fake Native bridge or runtime source rewrite.
p.write_text(s)
p=dest/'index.html';h=p.read_text()
assert h.count('href="kingdom.html"')==1
h=h.replace('href="kingdom.html"','href="../"').replace('<script src="app.js" defer>', '<script src="research-api.js" defer></script><script src="app.js" defer>')
h=h.replace('<link rel="stylesheet" href="styles.css">','<link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="browser.css"><link rel="manifest" href="../manifest.webmanifest"><link rel="apple-touch-icon" href="../icon-192.png">')
h=h.replace('THE LIVING SIGIL · PHONE-FIRST','THE LIVING SIGIL').replace('Standalone Android · Local-first','Browser · Local-first').replace('Phone voice and AI settings','Browser voice and AI settings')
h=h.replace('Import a Qwen3.5 GGUF to run sermon research and writing entirely on this phone. All AI drafts require source verification.','Configure a trusted local or HTTPS AI endpoint below. AI drafts require source verification.')
h=h.replace('Research tools ready. Install a Bible edition above to enable source-backed answers.','Use saved research sources for AI context; KJV verse and word search is available offline.')
h=h.replace('The app uses locally installed Qwen first. External endpoints are optional and require consent.','Optional model servers require consent for each request. A desktop model server may be local; browser CORS and HTTPS rules apply.')
h=h.replace('HTTPS endpoints or an on-phone loopback HTTP endpoint only. No login credentials or API keys are stored in this prototype. If your service requires an API key, it is not yet supported.','Use a trusted HTTPS or loopback chat/completions endpoint. No API keys, cookies or redirects are allowed. Start your local model server separately and configure its allowed browser origin; every request requires consent.')
h=h.replace('Models install into the app’s private storage. No account or pocket device required.','The browser does not install GGUF or Kokoro models. Use a local model server or a trusted HTTPS endpoint.')
h=h.replace('On-device AI and voice models','Model server')
h=re.sub(r'<p class="footnote">Use the <a href="#ai-setup">.*?</p>','',h,count=1)
h=re.sub(r'(<section class="foundation"><h2>Privacy and backup</h2>)<p>.*?</p>',r'\1<p>Projects are stored in this browser, not in Fellowship storage. Export archives periodically. Browser storage is not encrypted by Kingdom and can be cleared by the device; do not store sensitive counseling records. Model context is sent only after your consent.</p>',h,count=1)
h=h.replace('<a href="sigil-demo/index.html">Avatar preview</a>','')
h=re.sub(r'<p class="footnote">During conversation,.*?</p>','<p class="footnote">Read-aloud uses a local browser voice only when one is available.</p>',h,count=1)
h=h.replace('<span class="voice-pill" id="voice-pill">Phone voice available when installed · 1.5×</span>','<span class="voice-pill" id="voice-pill">Browser local voice when available</span>')
# Do not expose misleading native installation controls in browser.
h=h.replace('<section class="setup" id="ai-setup"','<section hidden class="setup" id="ai-setup"')
h=h.replace('<section class="assistant" aria-labelledby="assistant-title">','<section class="assistant" aria-labelledby="assistant-title">')
h=h.replace('This build uses','This build uses')
h=h.replace('Offline references','KJV · offline')
# Retain native-only controls in the DOM for shared callbacks.
h=h.replace('<p>Install searchable scripture','<div hidden><p>Install searchable scripture').replace('<p>Search the offline KJV','</div><p>Search the offline KJV')
h=h.replace('<details><summary>Books and academic research','<details hidden><summary>Books and academic research')
h=h.replace('<p class="footnote">Sources: World English Bible','<p hidden class="footnote">Sources: World English Bible')
p.write_text(h)
(dest/'browser.css').write_text('''[hidden],#ai-setup,#compare-gospel,#test-qwen,#voice-conversation-status,#voice-input-enabled,#voice-output-enabled,#voice-input-enabled+span,#voice-output-enabled+span,#model-state,#voice-engine,#voice-note,#dictate-question,#dictate-body,#ws-dictate,#model-message ~ details,#model-message ~ .setup-more{display:none!important}
label:has(#voice-input-enabled),label:has(#voice-output-enabled){display:none!important}
.settings:has(#voice-engine) .setting-row:nth-of-type(2){display:none}
#voice-pill{display:none} .footnote:has(a[href="#ai-setup"]){display:none}
''')
