#!/usr/bin/env bash
set -euo pipefail
mkdir -p pocket-scribe/m4/workspace
tar -xzf pocket-scribe/m4/source.tar.gz -C pocket-scribe/m4/workspace
tar -xzf pocket-scribe/m4/import-fix-0.4.1.tar.gz -C pocket-scribe/m4/workspace
(cd pocket-scribe/m4/workspace && xz -dc ../qwen-runtime-fix-0.4.2.diff.xz | patch -p1 --fuzz=0)
sed -i 's/mp.n_gpu_layers=0;mp.use_mmap=true;/mp.n_gpu_layers=0;/' pocket-scribe/m4/workspace/android/app/src/main/cpp/qwen_jni.cpp
tar -xzf pocket-scribe/m4/offline-setup-0.4.3.tar.gz -C pocket-scribe/m4/workspace
tar -xzf pocket-scribe/m4/download-buttons-0.4.4.tar.gz -C pocket-scribe/m4/workspace
mkdir -p pocket-scribe/m4/workspace/legacy
base64 --decode pocket-scribe/m4/kingdom-v4-source.html.gz.b64 | gzip -d > pocket-scribe/m4/workspace/legacy/kingdom-mobile-shell-v4.html
echo '{"type":"commonjs"}' > pocket-scribe/m4/workspace/package.json
python pocket-scribe/m4/kingdom-v050-integrate.py
base64 -d pocket-scribe/m4/kingdom-v051-fix.py.gz.b64 | gzip -d > pocket-scribe/m4/kingdom-v051-fix.py
python pocket-scribe/m4/kingdom-v051-fix.py
python pocket-scribe/m4/kingdom-v052-optimized-cpu.py
python pocket-scribe/m4/kingdom-v053-kleidiai.py
python pocket-scribe/m4/kingdom-v054-snapdragon.py
base64 -d pocket-scribe/m4/kingdom-v060-conversation-research.tar.gz.b64 | tar -xzf - -C pocket-scribe/m4/workspace
sed -i 's/mp.n_gpu_layers=0;mp.use_mmap=true;/mp.n_gpu_layers=0;/' pocket-scribe/m4/workspace/android/app/src/main/cpp/qwen_jni.cpp
sed -i '/import java.io.InputStream;/a import java.io.IOException;' pocket-scribe/m4/workspace/android/app/src/main/java/org/kingdom/pocketscribe/MainActivity.java
base64 -d pocket-scribe/m4/kingdom-v061-tool-routing.tar.gz.b64 | tar -xzf - -C pocket-scribe/m4/workspace
base64 -d pocket-scribe/m4/kingdom-v070-integrity-overlay.tar.gz.b64 | tar -xzf - -C pocket-scribe/m4/workspace
(cd pocket-scribe/m4/workspace && patch -p1 --fuzz=0 < kingdom-v070-integrity.patch)
(cd pocket-scribe/m4/workspace && base64 -d ../kingdom-v071-speech-concordance.patch.xz.b64 | xz -dc | patch -p1 --fuzz=0)
(cd pocket-scribe/m4/workspace && base64 -d ../kingdom-v072-gospel-parallels.patch.xz.b64 | xz -dc | patch -p1 --fuzz=0)
python pocket-scribe/m4/kingdom-v073-sblgnt-inline.py
echo 'Scripture importer source around verse normalization'; nl -ba pocket-scribe/m4/workspace/android/app/src/main/java/org/kingdom/pocketscribe/StudyLibrary.java | sed -n '88,175p'
echo 'Study CSS source tail'; tail -n 22 pocket-scribe/m4/workspace/android/app/src/main/assets/styles.css
(cd pocket-scribe/m4/workspace && cat ../kingdom-v074-strong-patch.part{1,2,3,4} | base64 -d | xz -dc | patch -p1 --fuzz=3)
python pocket-scribe/m4/kingdom-v075-apply.py
python pocket-scribe/m4/community-v1/install_research.py
python pocket-scribe/m4/workshop-v1/install.py
node --check pocket-scribe/m4/workspace/android/app/src/main/assets/app.js
