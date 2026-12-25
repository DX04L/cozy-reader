// The Bible EPUB: one file per book, chapter anchors #c<ch> and verse anchors
// #c<ch>v<v>. Output is deterministic: the same text gives the same file, and
// so the same book hash in the reader's library.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';

// OSIS-style codes, Traditional Chinese and English names, Protestant order.
export const BOOKS = [
  ['GEN', '創世記', 'Genesis'], ['EXO', '出埃及記', 'Exodus'], ['LEV', '利未記', 'Leviticus'],
  ['NUM', '民數記', 'Numbers'], ['DEU', '申命記', 'Deuteronomy'], ['JOS', '約書亞記', 'Joshua'],
  ['JDG', '士師記', 'Judges'], ['RUT', '路得記', 'Ruth'], ['1SA', '撒母耳記上', '1 Samuel'],
  ['2SA', '撒母耳記下', '2 Samuel'], ['1KI', '列王紀上', '1 Kings'], ['2KI', '列王紀下', '2 Kings'],
  ['1CH', '歷代志上', '1 Chronicles'], ['2CH', '歷代志下', '2 Chronicles'], ['EZR', '以斯拉記', 'Ezra'],
  ['NEH', '尼希米記', 'Nehemiah'], ['EST', '以斯帖記', 'Esther'], ['JOB', '約伯記', 'Job'],
  ['PSA', '詩篇', 'Psalms'], ['PRO', '箴言', 'Proverbs'], ['ECC', '傳道書', 'Ecclesiastes'],
  ['SNG', '雅歌', 'Song of Songs'], ['ISA', '以賽亞書', 'Isaiah'], ['JER', '耶利米書', 'Jeremiah'],
  ['LAM', '耶利米哀歌', 'Lamentations'], ['EZK', '以西結書', 'Ezekiel'], ['DAN', '但以理書', 'Daniel'],
  ['HOS', '何西阿書', 'Hosea'], ['JOL', '約珥書', 'Joel'], ['AMO', '阿摩司書', 'Amos'],
  ['OBA', '俄巴底亞書', 'Obadiah'], ['JON', '約拿書', 'Jonah'], ['MIC', '彌迦書', 'Micah'],
  ['NAM', '那鴻書', 'Nahum'], ['HAB', '哈巴谷書', 'Habakkuk'], ['ZEP', '西番雅書', 'Zephaniah'],
  ['HAG', '哈該書', 'Haggai'], ['ZEC', '撒迦利亞書', 'Zechariah'], ['MAL', '瑪拉基書', 'Malachi'],
  ['MAT', '馬太福音', 'Matthew'], ['MRK', '馬可福音', 'Mark'], ['LUK', '路加福音', 'Luke'],
  ['JHN', '約翰福音', 'John'], ['ACT', '使徒行傳', 'Acts'], ['ROM', '羅馬書', 'Romans'],
  ['1CO', '哥林多前書', '1 Corinthians'], ['2CO', '哥林多後書', '2 Corinthians'],
  ['GAL', '加拉太書', 'Galatians'], ['EPH', '以弗所書', 'Ephesians'], ['PHP', '腓立比書', 'Philippians'],
  ['COL', '歌羅西書', 'Colossians'], ['1TH', '帖撒羅尼迦前書', '1 Thessalonians'],
  ['2TH', '帖撒羅尼迦後書', '2 Thessalonians'], ['1TI', '提摩太前書', '1 Timothy'],
  ['2TI', '提摩太後書', '2 Timothy'], ['TIT', '提多書', 'Titus'], ['PHM', '腓利門書', 'Philemon'],
  ['HEB', '希伯來書', 'Hebrews'], ['JAS', '雅各書', 'James'], ['1PE', '彼得前書', '1 Peter'],
  ['2PE', '彼得後書', '2 Peter'], ['1JN', '約翰一書', '1 John'], ['2JN', '約翰二書', '2 John'],
  ['3JN', '約翰三書', '3 John'], ['JUD', '猶大書', 'Jude'], ['REV', '啟示錄', 'Revelation'],
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const EPUBS = [
  {
    id: 'cuv',
    epubName: 'cuv-bible.epub',
    title: '和合本聖經',
    creator: '和合本翻譯委員會',
    lang: 'zh-Hant',
    identifier: 'urn:ai-ebook-reader:cuv-bible-1919-zh-hant',
    rights: 'Public Domain (Chinese Union Version, 1919)',
    source: 'scrollmapper/bible_databases ChiUn (SWORD)',
    tocTitle: '目錄',
    bookName: (b) => b[1],
    chapterLabel: (b, n) => `${b[1]} 第 ${n} ${b[0] === 'PSA' ? '篇' : '章'}`,
    indent: '2em',
    verseSep: '',
  },
  {
    id: 'web',
    epubName: 'web-bible.epub',
    title: 'World English Bible',
    creator: 'eBible.org',
    lang: 'en',
    identifier: 'urn:cozy-reader:bible:web',
    rights: 'Public Domain (World English Bible)',
    source: 'seven1m/open-bibles eng-web.usfx.xml (eBible.org)',
    tocTitle: 'Contents',
    bookName: (b) => b[2],
    chapterLabel: (b, n) => (b[0] === 'PSA' ? `Psalm ${n}` : `${b[2]} ${n}`),
    verseSep: ' ',
    indent: '1.5em',
  },
  ...[
    ['kjv', 'King James Version', 'en', 'Public Domain (outside the UK)', 'seven1m/open-bibles eng-kjv.osis.xml'],
    ['asv', 'American Standard Version', 'en', 'Public Domain', 'seven1m/open-bibles eng-asv.zefania.xml'],
    ['bsb', 'Berean Standard Bible', 'en', 'Public Domain', 'seven1m/open-bibles eng-bsb.usfx.xml'],
    ['wlc', 'Westminster Leningrad Codex', 'he', 'Public Domain', 'scrollmapper/bible_databases WLC.json'],
    [
      'byz',
      'Byzantine Textform 2013',
      'grc',
      'Maurice A. Robinson and William G. Pierpont. CC BY-NC-SA 4.0, https://creativecommons.org/licenses/by-nc-sa/4.0/. Adapted: main text only.',
      'scrollmapper/bible_databases sources/grc/Byz/Byz-osis.json',
    ],
    [
      'sblgnt',
      'SBL Greek New Testament',
      'grc',
      'Copyright 2010 Society of Biblical Literature and Logos Bible Software. CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Adapted: apparatus marks removed.',
      'LogosBible/SBLGNT data/sblgnt/text',
    ],
  ].map(([id, title, lang, rights, source]) => ({
    id,
    epubName: `${id}-bible.epub`,
    title,
    creator: { byz: 'Robinson, Pierpont', sblgnt: 'Michael W. Holmes', bsb: 'Berean Bible' }[id] ?? title,
    lang,
    ...(lang === 'he' ? { dir: 'rtl' } : {}),
    identifier: `urn:cozy-reader:bible:${id}`,
    rights,
    source,
    tocTitle: 'Contents',
    bookName: (b) => b[2],
    chapterLabel: (b, n) => (b[0] === 'PSA' ? `Psalm ${n}` : `${b[2]} ${n}`),
    verseSep: ' ',
    indent: '1.5em',
  })),
];

export const label = (v) => (v.last > v.n ? `${v.n}-${v.last}` : `${v.n}`);

export function writeEpub(t, books, outDir, coverImage) {
  const files = {};
  const manifest = [];
  const spine = [];
  const navItems = [];
  const xhtml = (title, body) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${t.lang}" lang="${t.lang}"${t.dir ? ` dir="${t.dir}"` : ''}>
<head><meta charset="UTF-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="../style.css"/></head>
<body>
${body}
</body>
</html>`;
  books.forEach((book) => {
    // The file number is the canonical one, so a New Testament starts at b40
    // and every translation shares the same hrefs.
    const bi = BOOKS.findIndex((b) => b[0] === book.code);
    const meta = BOOKS[bi];
    const file = `b${String(bi + 1).padStart(2, '0')}.xhtml`;
    const chapterNav = [];
    let body = `<section epub:type="chapter" id="top"><h1>${esc(t.bookName(meta))}</h1>\n`;
    for (const ch of book.chapters) {
      body += `<h2 id="c${ch.n}">${esc(t.chapterLabel(meta, ch.n))}</h2>\n`;
      if (ch.d) body += `<p class="d">${esc(ch.d)}</p>\n`;
      let open = false;
      for (const v of ch.verses) {
        if (v.p || !open) {
          if (open) body += '</p>\n';
          body += '<p class="pg">';
          open = true;
        }
        let extra = '';
        for (let n = v.n + 1; n <= v.last; n++) extra += `<a id="c${ch.n}v${n}"></a>`;
        body += `<span class="v" id="c${ch.n}v${v.n}">${extra}<sup>${label(v)}</sup>${esc(v.text)}${t.verseSep}</span>`;
      }
      if (open) body += '</p>\n';
      chapterNav.push(`<li><a href="text/${file}#c${ch.n}">${ch.n}</a></li>`);
    }
    body += '</section>';
    files[`OEBPS/text/${file}`] = strToU8(xhtml(t.bookName(meta), body));
    manifest.push(`<item id="b${bi + 1}" href="text/${file}" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="b${bi + 1}"/>`);
    navItems.push(`<li><a href="text/${file}">${esc(t.bookName(meta))}</a><ol>${chapterNav.join('')}</ol></li>`);
  });
  files['mimetype'] = strToU8('application/epub+zip');
  files['META-INF/container.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`);
  // Verse mode is the default (one verse per line). Cozy Reader adds the
  // class cozy-bible-paragraph to <html> for paragraph mode; other readers
  // simply show verse mode.
  files['OEBPS/style.css'] = strToU8(`h1{text-align:center;margin:1.5em 0 1em}
h2{font-size:1.1em;margin:1.6em 0 .6em}
p.d{font-style:italic;font-size:.9em;margin:0 0 .5em;text-indent:0}
p.pg{margin:0;text-indent:0}
span.v{display:block;margin:0 0 .35em}
sup{font-size:.65em;color:#888;margin-right:.25em}
html.cozy-bible-paragraph p.pg{margin:0 0 .8em;text-indent:${t.indent}}
html.cozy-bible-paragraph span.v{display:inline;margin:0}`);
  files['OEBPS/nav.xhtml'] = strToU8(
    xhtml(t.tocTitle, `<nav epub:type="toc" id="toc"><h1>${esc(t.tocTitle)}</h1><ol>${navItems.join('\n')}</ol></nav>`).replace('../style.css', 'style.css'),
  );
  // The cover names no translation: every translation sits under one Bible shelf.
  if (coverImage) files['OEBPS/cover.jpg'] = new Uint8Array(readFileSync(coverImage));
  files['OEBPS/content.opf'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${t.lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">${t.identifier}</dc:identifier>
<dc:title>${esc(t.title)}</dc:title>
<dc:creator>${esc(t.creator)}</dc:creator>
<dc:language>${t.lang}</dc:language>
<dc:rights>${esc(t.rights)}</dc:rights>
<dc:source>${esc(t.source)}</dc:source>
<meta property="dcterms:modified">2026-12-19T00:00:00Z</meta>${coverImage ? '\n<meta name="cover" content="cover"/>' : ''}
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="css" href="style.css" media-type="text/css"/>${coverImage ? '\n<item id="cover" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>' : ''}
${manifest.join('\n')}
</manifest>
<spine${t.dir ? ` page-progression-direction="${t.dir}"` : ''}>
${spine.join('\n')}
</spine>
</package>`);
  // mimetype must be the first entry and stored uncompressed.
  const ordered = { mimetype: [files.mimetype, { level: 0 }] };
  for (const [k, v] of Object.entries(files)) if (k !== 'mimetype') ordered[k] = [v, { level: 9 }];
  writeFileSync(join(outDir, t.epubName), zipSync(ordered, { mtime: new Date('2026-12-19T00:00:00Z') }));
}
