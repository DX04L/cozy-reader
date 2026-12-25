// A minimal Word document with one book's highlights and notes, for OneDrive, which cannot turn
// a web page into a document the way Google Drive does.
import { configureZip } from '@/utils/zip';
import type { NotesDocument } from './cozyNotes';

const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
const OFFICE_RELATIONS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const xml = (body: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${body}`;
const escapeXml = (text: string) =>
  text
    // Control characters are not allowed in XML at all.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const run = (text: string, format = '') =>
  `<w:r><w:rPr>${format}</w:rPr>${text
    .trim()
    .split(/\r?\n/)
    .map((line) => `<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
    .join('<w:br/>')}</w:r>`;
const paragraph = (content: string, format = '') => `<w:p><w:pPr>${format}</w:pPr>${content}</w:p>`;

export async function renderNotesDocx(document: NotesDocument): Promise<ArrayBuffer> {
  const links = document.entries.map(({ url }, index) => ({ id: `link${index}`, url }));
  const body = [
    paragraph(run(document.title, '<w:b/><w:sz w:val="36"/>')),
    document.author ? paragraph(run(document.author)) : '',
    paragraph(run(document.notice, '<w:i/>')),
    ...document.entries.flatMap(({ quote, note, day }, index) => [
      quote ? paragraph(run(quote), '<w:spacing w:before="360"/><w:ind w:left="480"/>') : '',
      note ? paragraph(run(note, '<w:b/>'), quote ? '' : '<w:spacing w:before="360"/>') : '',
      paragraph(
        `${run(`${day}  `)}<w:hyperlink r:id="${links[index]!.id}">${run(
          document.openLabel,
          '<w:color w:val="0563C1"/><w:u w:val="single"/>',
        )}</w:hyperlink>`,
      ),
    ]),
  ].join('');

  await configureZip();
  const { BlobWriter, TextReader, ZipWriter } = await import('@zip.js/zip.js');
  const zip = new ZipWriter(new BlobWriter(DOCX_MIME));
  const add = (name: string, content: string) => zip.add(name, new TextReader(xml(content)));
  await add(
    '[Content_Types].xml',
    `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${WORD}.document.main+xml"/></Types>`,
  );
  await add(
    '_rels/.rels',
    `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="document" Type="${OFFICE_RELATIONS}/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  await add(
    'word/_rels/document.xml.rels',
    `<Relationships xmlns="${PACKAGE}/relationships">${links
      .map(
        ({ id, url }) =>
          `<Relationship Id="${id}" Type="${OFFICE_RELATIONS}/hyperlink" Target="${escapeXml(url)}" TargetMode="External"/>`,
      )
      .join('')}</Relationships>`,
  );
  await add(
    'word/document.xml',
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${OFFICE_RELATIONS}"><w:body>${body}</w:body></w:document>`,
  );
  return (await zip.close()).arrayBuffer();
}
