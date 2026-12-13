#!/usr/bin/env python3
"""0.7.5 read-only source update: dictionary status, Android ASR, phone-only Sigil."""
from pathlib import Path
import re,shutil
R=Path(__file__).resolve().parent/'workspace'
A=R/'android/app/src/main/assets'
J=R/'android/app/src/main/java/org/kingdom/pocketscribe/MainActivity.java'
def change(path,old,new):
    s=path.read_text()
    if old not in s:raise RuntimeError(f'Missing expected source pattern in {path}: {old[:110]}')
    path.write_text(s.replace(old,new))
# Android speech recognition: code 13 indicates missing on-device language. Do not retry.
change(J,' * There is no Termux server, StickS3, JavaScript-to-arbitrary-network bridge, or API account dependency.',
       ' * No external peripheral, Termux server, arbitrary-network bridge, or API account is required.')
change(J,'''    private void stopMicrophone(){
        if(recognizer!=null){try{recognizer.cancel();recognizer.destroy();}catch(Exception ignored){}recognizer=null;}
    }''','''    private void stopMicrophone(){
        micHandler.removeCallbacksAndMessages(null);
        if(recognizer!=null){
            SpeechRecognizer old=recognizer;recognizer=null;
            try{old.cancel();old.destroy();}catch(Exception ignored){}
        }
    }
    private void stopUnavailableSpeech(String message){
        voiceInputEnabled=false;
        getPreferences(0).edit().putBoolean("continuous_mic",false).apply();
        stopMicrophone();
        event("speech-state","idle");
        event("voice-input-disabled",message);
    }''')
change(J,'''        recognizer=SpeechRecognizer.createOnDeviceSpeechRecognizer(this);
        recognizer.setRecognitionListener(new RecognitionListener(){''','''        recognizer=SpeechRecognizer.createOnDeviceSpeechRecognizer(this);
        final SpeechRecognizer session=recognizer;
        recognizer.setRecognitionListener(new RecognitionListener(){''')
change(J,'''            @Override public void onError(int code){recognizer=null;
                if(code!=SpeechRecognizer.ERROR_NO_MATCH&&code!=SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
                    event("dictation-error","On-device recognition stopped (code "+code+").");
                event("speech-state","idle");resumeMicrophone();}
            @Override public void onResults(Bundle results){
                ArrayList<String> words=results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);''','''            @Override public void onError(int code){
                if(recognizer!=session)return;
                recognizer=null;try{session.destroy();}catch(Exception ignored){}
                if(code==SpeechRecognizer.ERROR_NO_MATCH||code==SpeechRecognizer.ERROR_SPEECH_TIMEOUT){
                    event("speech-state","idle");resumeMicrophone();return;
                }
                if(code==SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE||code==SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED){
                    stopUnavailableSpeech("Offline English speech recognition is unavailable. Install the English offline speech pack in Android speech settings, then turn on the microphone.");return;
                }
                if(code==SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS){
                    stopUnavailableSpeech("Microphone permission is missing. Allow it in Android app settings, then turn on listening.");return;
                }
                stopUnavailableSpeech("Android speech recognition is unavailable. Check the device speech service before turning on listening again.");
            }
            @Override public void onResults(Bundle results){
                if(recognizer!=session)return;
                ArrayList<String> words=results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);''')
change(J,'''                recognizer=null;event("speech-state","idle");resumeMicrophone();
''','''                recognizer=null;try{session.destroy();}catch(Exception ignored){}
                event("speech-state","idle");resumeMicrophone();
''')
change(J,'''            if(enabled)resumeMicrophone();else stopMicrophone();
''','''            if(enabled)resumeMicrophone();else{stopMicrophone();event("speech-state","idle");}
''')
# Installed dictionary state is sourced from GET /api/library/status and rebuilt on load.
module="""(function(root){
'use strict';
function presentation(items,language,busy){
 const name=language==='G'?'Greek':'Hebrew / Aramaic';
 const entry=Array.isArray(items)?items.find(x=>x&&x.language===language&&Number(x.entries)>0):null;
 if(entry)return {installed:true,disabled:true,text:name+' dictionary installed ('+Number(entry.entries).toLocaleString('en-US')+' entries)',label:name+' dictionary already installed'};
 if(busy)return {installed:false,disabled:true,text:'Installing '+name+' dictionary…',label:name+' dictionary installation in progress'};
 return {installed:false,disabled:false,text:'Install '+name+' word dictionary',label:'Install '+name+' word dictionary'};
}
root.DictionaryInstallStatus={presentation};
if(typeof module!=='undefined'&&module.exports)module.exports={presentation};
})(typeof window!=='undefined'?window:globalThis);
"""
for f in [A/'dictionary-install-status.js',R/'web/dictionary-install-status.js']:
 f.write_text(module)
js=A/'app.js'
change(js,'let installing=false;','let installing=false;\nconst lexiconInstallBusy={G:false,H:false};\nlet installedLexicons=[];')
change(js,'''    case 'dictation-error':case 'voice-error':case 'file-error':setAvatar('judgment');toast(value);break;''','''    case 'dictation-error':case 'voice-error':case 'file-error':{
      setAvatar('judgment');toast(value);
      const seq=avatar.sequence;clearTimeout(avatar.timer);
      avatar.timer=setTimeout(()=>{if(avatar.sequence===seq)setAvatar('idle');},2500);break;
    }
    case 'voice-input-disabled':{
      $('#voice-input-enabled').checked=false;
      $('#voice-conversation-status').textContent='Microphone off. You can still type or use Android keyboard dictation.';
      setAvatar('idle');toast(value);break;
    }''')
change(js,"case 'library-progress':case 'library-ready':case 'library-error':$('#library-setup-status').textContent=value;refreshStudyStatus().catch(console.warn);if(name==='library-error')toast(value);break;",'''case 'library-progress':$('#library-setup-status').textContent=value;break;
    case 'library-ready':case 'library-error':{
      $('#library-setup-status').textContent=value;
      if(/^(G|H) dictionary /.test(String(value)))lexiconInstallBusy[String(value).charAt(0)]=false;
      refreshStudyStatus().catch(console.warn);
      if(name==='library-error')toast(value);break;
    }''')
change(js,'''  $('#lexicon-status').textContent=(response.lexicons||[]).length
    ?'Installed dictionaries: '+response.lexicons.map(x=>x.language+' '+Number(x.entries).toLocaleString()+' entries').join(' · ')
    :'Word dictionaries are optional one-time downloads. Install them for original word definitions.';''','''  installedLexicons=response.lexicons||[];
  $('#lexicon-status').textContent=installedLexicons.length
    ?'Installed dictionaries: '+installedLexicons.map(x=>(x.language==='G'?'Greek':'Hebrew / Aramaic')+' '+Number(x.entries).toLocaleString()+' entries').join(' · ')
    :'Word dictionaries are optional one-time downloads. Install them for original word definitions.';
  updateDictionaryInstallButtons();''')
change(js,'async function refreshStudyStatus(){','''function updateDictionaryInstallButtons(){
  for(const [id,lang] of [['install-greek-lexicon','G'],['install-hebrew-lexicon','H']]){
    const button=$('#'+id);
    const view=DictionaryInstallStatus.presentation(installedLexicons,lang,lexiconInstallBusy[lang]);
    button.textContent=view.text;button.disabled=view.disabled;
    button.classList.toggle('installed',view.installed);
    button.setAttribute('aria-label',view.label);
    button.setAttribute('aria-busy',String(lexiconInstallBusy[lang]));
  }
}
async function refreshStudyStatus(){''')
change(js,'''  $('#'+button).onclick=()=>{
    if(!native){toast('Word dictionaries install in Android');return;}
    $('#library-setup-status').textContent='Downloading the '+(language==='G'?'Greek':'Hebrew/Aramaic')+' Strong’s dictionary…';
    window.PocketNative.installStrongLexicon(language);
  };''','''  $('#'+button).onclick=()=>{
    if(!native){toast('Word dictionaries install in Android');return;}
    if(lexiconInstallBusy[language]||installedLexicons.some(x=>x.language===language&&Number(x.entries)>0))return;
    lexiconInstallBusy[language]=true;updateDictionaryInstallButtons();
    $('#library-setup-status').textContent='Downloading the '+(language==='G'?'Greek':'Hebrew/Aramaic')+' Strong’s dictionary…';
    try{window.PocketNative.installStrongLexicon(language)}catch(error){
      lexiconInstallBusy[language]=false;updateDictionaryInstallButtons();fail(error);
    }
  };''')
shutil.copyfile(js,R/'web/app.js')
for p in [A/'index.html',R/'web/index.html']:
 s=p.read_text().replace('Neither requires the StickS3.', 'Both run entirely on your phone.').replace('without the StickS3 once models are installed.', 'on the phone once models are installed.')
 if 'src="app.js" defer' not in s:raise RuntimeError('Missing app.js script')
 p.write_text(s.replace('<script src="app.js" defer></script>','<script src="dictionary-install-status.js" defer></script><script src="app.js" defer></script>'))
for p in [A/'styles.css',R/'web/styles.css']:
 with p.open('a') as f:f.write('\n#install-greek-lexicon.installed:disabled,#install-hebrew-lexicon.installed:disabled{opacity:1;color:#77756e;background:#e8e8e3;border-color:#c6c6bf;cursor:default;box-shadow:none}\n')
# Remove abandoned accessory demo/firmware. Preserve on-phone Living Sigil.
for p in [R/'firmware',R/'tools',R/'docs/sticks3-serial-bringup.md',R/'docs/milestone-2-release.md',R/'tests/test_serial_contract.py']:
 if p.is_dir():shutil.rmtree(p)
 elif p.exists():p.unlink()
for p in [A/'sigil-demo/index.html',R/'visuals/living-sigil/index.html']:
 s=p.read_text().replace('The Living Sigil — StickS3 Avatar States','The Living Sigil — Phone Avatar States')
 s=s.replace('Eight sacred-geometric companion states, plus saved and connection-status overlays. The vertical device preview uses the StickS3’s native <strong>135 × 240</strong> pixel coordinate system.', 'Phone-based geometric companion states with reading and speaking visualizations.')
 block='''      <section class="preview-column">
        <h2>StickS3 · device view</h2>
        <div class="device-housing"><canvas id="stickCanvas" width="540" height="960" aria-label="Animated vertical StickS3 screen"></canvas><div class="device-button"></div></div>
        <p class="caption">The compact form: only the symbol, a short label, and persistent connection state.</p>
      </section>
'''
 if block not in s:raise RuntimeError('Expected old hardware preview not found')
 s=s.replace(block,'').replace('Phone · expanded counterpart','Phone · living companion').replace('The exact same state and core geometry, with richer space and linework.', 'Phone-sized visualization of conversation and study state.')
 s=s.replace('Independent visual prototype. No BLE transport or Kokoro library required to preview. Honors reduced-motion preferences.', 'Independent phone preview requiring no external hardware. Honors reduced-motion preferences.')
 p.write_text(s)
for p in [A/'sigil.js',R/'web/sigil.js',A/'sigil-demo/sigil.js',R/'visuals/living-sigil/sigil.js']:
 s=p.read_text().replace("const canvases = [$('#stickCanvas'),$('#phoneCanvas'),$('#sigilCanvas')].filter(Boolean);","const canvases = [$('#phoneCanvas'),$('#sigilCanvas')].filter(Boolean);")
 s=s.replace("  let transportConnected=false; // Never label the Stick as paired without an authenticated transport.\n",'')
 start=s.index('  function drawDevice(ctx,t,mode,level){');end=s.index('  function drawPhone(',start);s=s[:start]+s[end:]
 s=s.replace('const ratio=canvas.width/(isPhone?360:isCompact?160:135);','const ratio=canvas.width/(isPhone?360:160);')
 s=s.replace('if(isPhone)drawPhone(c,sec,state.mode,state.smoothed);else if(isCompact)drawCompact(c,sec,state.mode,state.smoothed);else drawDevice(c,sec,state.mode,state.smoothed);','if(isPhone)drawPhone(c,sec,state.mode,state.smoothed);else drawCompact(c,sec,state.mode,state.smoothed);')
 s=s.replace('  // For a device, quantize envelope to uint8 and send timestamps ahead of audio on BLE.\n','').replace(', setTransportConnected(value){transportConnected=value===true;}', '')
 p.write_text(s)
for p in [A/'sigil-demo/styles.css',R/'visuals/living-sigil/styles.css']:
 s=p.read_text().replace('grid-template-columns:244px 320px minmax(220px,1fr)', 'grid-template-columns:minmax(220px,320px) minmax(220px,1fr)')
 s=re.sub(r'\.device-housing\{[^}]+\}\.device-housing canvas\{[^}]+\}\.device-button\{[^}]+\}','',s)
 p.write_text(s)
p=R/'server/app.py'
change(p,"        if path=='/app.js':\n            return self.file_reply(ROOT/'web'/'app.js','application/javascript; charset=utf-8')","        if path=='/dictionary-install-status.js':\n            return self.file_reply(ROOT/'web'/'dictionary-install-status.js','application/javascript; charset=utf-8')\n        if path=='/app.js':\n            return self.file_reply(ROOT/'web'/'app.js','application/javascript; charset=utf-8')")
# Remove source code and docs that describe obsolete hardware, without changing domain features.
for p in [R/'docs/living-sigil-states.md',R/'docs/kokoro-voice-resonance.md',R/'visuals/living-sigil/README.md']:
 p.write_text('# Phone-based Living Sigil\n\nThe Research Companion operates entirely on Android. Listening, speaking, thinking, researching, and saved visual states reflect actual phone state. There is no paired peripheral or device transport. Respect reduced-motion preferences.\n')
for p in (R/'docs').rglob('*.md'):
 s=p.read_text()
 s=s.replace('StickS3','external accessory').replace('M5StickS3','external accessory').replace('stickS3','external accessory')
 s=s.replace('sticks3-serial-bringup.md','living-sigil-states.md')
 p.write_text(s)
for p in (R/'visuals').rglob('*.md'):
 p.write_text(p.read_text().replace('StickS3','phone').replace('M5StickS3','phone'))
for p in (R/'visuals/living-sigil/assets').glob('*135x240*'):p.unlink()
# New tests verify the bug fix in CI.
(R/'tests/js/test_dictionary_install_status.cjs').write_text("""'use strict';
const assert=require('node:assert/strict'),s=require('../../web/dictionary-install-status.js');
assert.equal(s.presentation([],'G',false).disabled,false);
assert.equal(s.presentation([],'H',true).disabled,true);
assert.equal(s.presentation([{language:'G',entries:5624}],'G',false).installed,true);
assert.equal(s.presentation([{language:'G',entries:5624}],'G',false).disabled,true);
assert.equal(s.presentation([{language:'H',entries:8673}],'H',false).disabled,true);
assert.equal(s.presentation([{language:'G',entries:5624}],'H',false).disabled,false);
assert.equal(s.presentation([{language:'H',entries:0}],'H',false).disabled,false);
console.log('Dictionary state: 7 checks passed');
""")
(R/'tests/test_v075_voice_dictionary.py').write_text("""from pathlib import Path
import unittest
R=Path(__file__).resolve().parents[1]
class Regression(unittest.TestCase):
 def test_android_error13_is_terminal(self):
  s=(R/'android/app/src/main/java/org/kingdom/pocketscribe/MainActivity.java').read_text()
  self.assertIn('SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE',s)
  self.assertIn('voiceInputEnabled=false;',s)
  self.assertIn('micHandler.removeCallbacksAndMessages(null)',s)
 def test_dictionary_state_persisted(self):
  s=(R/'android/app/src/main/assets/app.js').read_text()
  self.assertIn('DictionaryInstallStatus.presentation',s)
  self.assertIn('button.disabled=view.disabled',s)
 def test_phone_only(self):
  self.assertFalse((R/'firmware').exists())
  for p in (R/'android/app/src/main/assets').rglob('*.html'):self.assertNotIn('StickS3',p.read_text())
""")
print('Research Companion v0.7.5 fixes applied')
