"""Rebuild the offline KJV and Strong's data from pinned, data-only inputs."""
import gzip, json, re, tarfile, tempfile, urllib.request, shutil
from pathlib import Path
from hashlib import sha256
here=Path(__file__).resolve().parent
crosswire="2aaeb2eca794921052658158acff727824a9e6df"
strongs="0acd2f251c2d35ff8db2dece4e0593979d3ac223"
books="Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev".split()
names=["Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth","1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther","Job","Psalms","Proverbs","Ecclesiastes","Song of Songs","Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi","Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians","Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John","2 John","3 John","Jude","Revelation"]
def build():
    dictionary={}
    for lang in ['greek','hebrew']:
        url=f'https://raw.githubusercontent.com/openscriptures/strongs/{strongs}/{lang}/strongs-{lang}-dictionary.js'
        with urllib.request.urlopen(url,timeout=90) as r:
            data=r.read().decode()
        rows=json.loads(data[data.index('{'):data.rindex('}')+1])
        for code,x in rows.items():
            dictionary[code]=[x.get('lemma',''),x.get('translit') or x.get('xlit',''),x.get('derivation',''),x.get('strongs_def',''),x.get('kjv_def','')]
    assert len(dictionary)>14000
    table={}
    url=f'https://codeload.github.com/metaxiamultimedia/scriptures-js-source-crosswire-kjv/tar.gz/{crosswire}'
    with tempfile.TemporaryFile() as tmp:
        with urllib.request.urlopen(url,timeout=180) as r:shutil.copyfileobj(r,tmp)
        tmp.seek(0)
        with tarfile.open(fileobj=tmp,mode='r|gz') as archive:
            for entry in archive:
                m=re.search(r'/data/crosswire-KJV/([^/]+)/(\d+)/(\d+)\.json$',entry.name)
                if not m or not entry.isfile():continue
                book,ch,v=m.groups()
                record=json.load(archive.extractfile(entry))
                tagged=[]
                for w in record.get('words') or []:
                    tags=re.findall(r'strong:([GH])0*(\d+)',w.get('lemma') or '')
                    codes=list(dict.fromkeys([prefix+str(int(n)) for prefix,n in tags] or w.get('strongs') or []))
                    surface=w['text']
                    if w.get('metadata',{}).get('divineName'):surface=surface.upper()
                    surface=surface.replace('[','(').replace(']',')')
                    tagged.append(surface+('['+','.join(codes)+']' if codes else ''))
                table[(book,int(ch),int(v))]=' '.join(tagged)
    print('KJV verses',len(table),'books',sorted(set(x[0] for x in table)),flush=True)
    assert set(x[0] for x in table)==set(books) and len(table)==31102
    verses=[[books.index(b),c,v,t] for (b,c,v),t in table.items()]
    verses.sort()
    pack=json.dumps([names,verses,dictionary],ensure_ascii=False,separators=(',',':')).encode()
    zipped=gzip.compress(pack,compresslevel=9,mtime=0)
    print('Offline text and lexicon',len(pack),len(zipped),sha256(zipped).hexdigest())
    (here/'scripture.json.gz').write_bytes(zipped)
if __name__=='__main__':build()
