#!/usr/bin/env python3
"""Fix SBLGNT USFM import: preserve every inline verse marker in publisher files."""
from pathlib import Path
R=Path(__file__).resolve().parent/"workspace"
JAVA=R/"android/app/src/main/java/org/kingdom/pocketscribe"
src=JAVA/"StudyLibrary.java"
s=src.read_text(encoding="utf-8")
start=s.index("    private void parseUsfm(SQLiteDatabase db,String edition,byte[] data) throws Exception{")
end=s.index("    private void parseHebrew(",start)
old=s[start:end]
if "USFM_VERSE.matcher(line)" not in old:
    raise RuntimeError("Unexpected USFM parser; refusing to replace an unknown implementation")
replacement=r'''    private void parseUsfm(SQLiteDatabase db,String edition,byte[] data) throws Exception{
        // SBLGNT uses multiple \v markers on one physical line; line-anchored
        // parsing imported only 1,293 of its approximately 7,900 verses.
        UsfmVerseScanner.scan(new InputStreamReader(new ByteArrayInputStream(data),StandardCharsets.UTF_8),
            (id,chapter,verse,raw) -> saveUsfmVerse(db,edition,CODE.getOrDefault(id,""),chapter,verse,raw));
    }
'''
src.write_text(s[:start]+replacement+s[end:],encoding="utf-8")
(JAVA/"UsfmVerseScanner.java").write_text(r'''package org.kingdom.pocketscribe;

import java.io.BufferedReader;
import java.io.Reader;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Splits USFM by every verse marker, including multiple markers on one line. */
public final class UsfmVerseScanner {
    public interface VerseConsumer {
        void accept(String bookCode, int chapter, int verse, String rawText) throws Exception;
    }
    private static final Pattern VERSE = Pattern.compile("\\\\v\\s+(\\d+)(?:[a-z]|-\\d+)?(?=\\s|$)");
    private static final Pattern CHAPTER = Pattern.compile("^\\\\c\\s+(\\d+)(?=\\s|$)");
    private UsfmVerseScanner() {}

    public static void scan(Reader source, VerseConsumer consumer) throws Exception {
        BufferedReader reader = source instanceof BufferedReader ? (BufferedReader) source : new BufferedReader(source);
        String bookCode = "", line;
        int chapter = 0, verse = 0;
        StringBuilder body = new StringBuilder();
        while ((line = reader.readLine()) != null) {
            String trimmed = line.trim();
            if (trimmed.startsWith("\\id ")) {
                if (verse > 0) consumer.accept(bookCode, chapter, verse, body.toString());
                bookCode = trimmed.substring(4).trim().split("\\s+")[0].toUpperCase(java.util.Locale.ROOT);
                chapter = 0; verse = 0; body.setLength(0);
                continue;
            }
            Matcher c = CHAPTER.matcher(trimmed);
            if (c.find()) {
                if (verse > 0) consumer.accept(bookCode, chapter, verse, body.toString());
                chapter = Integer.parseInt(c.group(1));
                verse = 0; body.setLength(0);
                line = trimmed.substring(c.end());
            }
            Matcher m = VERSE.matcher(line);
            int start = 0;
            boolean found = false;
            while (m.find()) {
                if (verse > 0) {
                    body.append(' ').append(line, start, m.start());
                    consumer.accept(bookCode, chapter, verse, body.toString());
                }
                verse = Integer.parseInt(m.group(1));
                body.setLength(0);
                start = m.end();
                found = true;
            }
            if (found) body.append(' ').append(line.substring(start));
            else if (verse > 0 && !trimmed.startsWith("\\s") && !trimmed.startsWith("\\r"))
                body.append(' ').append(line);
        }
        if (verse > 0) consumer.accept(bookCode, chapter, verse, body.toString());
    }
}
''',encoding="utf-8")
tests=R/"tests/java/UsfmVerseScannerTest.java"
tests.parent.mkdir(parents=True,exist_ok=True)
tests.write_text(r'''package org.kingdom.pocketscribe;

import java.io.StringReader;
import java.util.ArrayList;
import java.util.List;

/** SBLGNT sample format includes both line-initial and inline verse markers. */
public final class UsfmVerseScannerTest {
    private static void check(boolean ok,String why) { if(!ok) throw new AssertionError(why); }
    public static void main(String[] args) throws Exception {
        String src="\\id MAT - SBL Edition\n\\c 1\n\\p\n"+
            "\\v 1 Βίβλος γενέσεως Ἰησοῦ χριστοῦ.\n\\p\n"+
            "\\v 2 Ἀβραὰμ ἐγέννησεν τὸν Ἰσαάκ, \\v 3 Ἰούδας δὲ ἐγέννησεν, \\v 4 Ἀρὰμ ἐγέννησεν, \\v 5 Σαλμὼν ἐγέννησεν, \\v 6 Ἰεσσαὶ ἐγέννησεν τὸν Δαυὶδ.\n"+
            "\\p\nΔαυὶδ δὲ ἐγέννησεν τὸν Σολομῶνα, \\v 7 Σολομὼν δὲ ἐγέννησεν τὸν Ῥοβοάμ.\n"+
            "\\c 2\n\\v 1 Τοῦ δὲ Ἰησοῦ γεννηθέντος. \\v 2 ἦλθον προσκυνῆσαι.\n";
        List<String> rows=new ArrayList<>();
        UsfmVerseScanner.scan(new StringReader(src),(book,ch,v,text)->rows.add(book+" "+ch+":"+v+"="+text.trim()));
        check(rows.size()==9,"Must index every inline verse: "+rows);
        check(rows.get(2).startsWith("MAT 1:3=Ἰούδας"),"verse 3 was dropped");
        check(rows.get(5).startsWith("MAT 1:6=Ἰεσσαὶ"),"verse 6 was dropped");
        check(rows.get(5).contains("Δαυὶδ δὲ ἐγέννησεν τὸν Σολομῶνα"),"continuation lost");
        check(!rows.get(1).contains("Ἰούδας"),"verse text leaked into previous verse");
        check(rows.get(6).startsWith("MAT 1:7=Σολομὼν"),"marker after paragraph lost");
        check(rows.get(8).startsWith("MAT 2:2=ἦλθον"),"chapter 2 verse 2 missing");
        List<String> two=new ArrayList<>();
        UsfmVerseScanner.scan(new StringReader("\\id JHN\n\\c 1 \\v 1 Ἐν ἀρχῇ. \\v 2 ὁ λόγος.\n"),
            (book,ch,v,text)->two.add(book+" "+ch+":"+v+"="+text.trim()));
        check(two.size()==2 && two.get(0).startsWith("JHN 1:1=Ἐν"),"inline chapter and verse");
    }
}
''',encoding="utf-8")
(R/"tests/test_sblgnt_inline_verse_import.py").write_text(r'''from pathlib import Path
import subprocess
import tempfile
import unittest
R=Path(__file__).resolve().parents[1]
JAVA=R/'android/app/src/main/java/org/kingdom/pocketscribe'
class InlineSblgntVerses(unittest.TestCase):
    def test_inline_markers_covered_by_real_jvm(self):
        with tempfile.TemporaryDirectory() as folder:
            subprocess.run(['javac','-encoding','UTF-8','-d',folder,str(JAVA/'UsfmVerseScanner.java'),str(R/'tests/java/UsfmVerseScannerTest.java')],check=True,capture_output=True)
            subprocess.run(['java','-cp',folder,'org.kingdom.pocketscribe.UsfmVerseScannerTest'],check=True,capture_output=True)
    def test_no_lowering_completeness_requirement(self):
        s=(JAVA/'StudyLibrary.java').read_text()
        self.assertIn('UsfmVerseScanner.scan(',s)
        self.assertIn('ScriptureEditionPolicy.verify(',s)
        self.assertIn('db.setTransactionSuccessful()',s)
        p=(JAVA/'ScriptureEditionPolicy.java').read_text()
        self.assertIn('minVerses=7800;minBooks=27;',p)
''',encoding="utf-8")
print("Applied 0.7.3 SBLGNT importer fix and JVM regression")
