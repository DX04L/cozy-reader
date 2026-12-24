# Bible text sources and licences

Cozy Reader converts the sources below to chapter and verse JSON, and packages that JSON as EPUB files. Normalizing layout, removing markup and supplying paragraph breaks changes presentation. Existing CUV and WEB EPUB files keep their original files and anchors.

| Edition | Source | Terms |
| --- | --- | --- |
| CUV (1919) | [Scrollmapper ChiUn / SWORD](https://github.com/scrollmapper/bible_databases/blob/59b18c5af5845728c275d5b7178ad0d024172b1f/formats/json/ChiUn.json) | Public domain |
| WEB | [eBible.org World English Bible](https://ebible.org/engwebp/) via [open-bibles](https://github.com/seven1m/open-bibles/tree/3c3298f0e12b14f279c3080851e07745d8403d0a) | Public domain |
| KJV (1769) | [eBible.org edition](https://ebible.org/eng-kjv/) via [open-bibles](https://github.com/seven1m/open-bibles/blob/3c3298f0e12b14f279c3080851e07745d8403d0a/eng-kjv.osis.xml). The reader includes the 66-book canon. | Public domain in most jurisdictions. UK rights in the Authorized Version are vested in the Crown and administered by the Crown's patentees. |
| ASV (1901) | [open-bibles ASV](https://github.com/seven1m/open-bibles/blob/3c3298f0e12b14f279c3080851e07745d8403d0a/eng-asv.zefania.xml) | Public domain |
| BSB | [Berean Bible](https://berean.bible/terms.htm) via [open-bibles](https://github.com/seven1m/open-bibles/blob/3c3298f0e12b14f279c3080851e07745d8403d0a/eng-bsb.usfx.xml) | Public domain |
| WLC | [Westminster Leningrad Codex](https://github.com/scrollmapper/bible_databases/blob/59b18c5af5845728c275d5b7178ad0d024172b1f/formats/json/WLC.json) | Public domain |
| Byzantine Textform 2013 | Maurice A. Robinson and William G. Pierpont, [Scrollmapper OSIS export and licence](https://github.com/scrollmapper/bible_databases/tree/59b18c5af5845728c275d5b7178ad0d024172b1f/sources/grc/Byz). The JSON keeps the main text and removes alternate readings and annotation markup. | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) applies to the Byzantine text and the adapted JSON and EPUB. |
| SBLGNT | Michael W. Holmes, editor. Copyright 2010 by the Society of Biblical Literature and Logos Bible Software. [SBL Greek New Testament source](https://github.com/LogosBible/SBLGNT/tree/489e9591fcb25c7d13c953247376aec4e3b5f431). The JSON omits apparatus reference marks. | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

Hebrew reference mappings include ranges from [SIL Machine's English versification](https://github.com/sillsdev/machine.py/blob/78d8aa6ae2e08765a7de90d52b0fa5f93596ff78/machine/scripture/eng.vrs.txt), formatted as ranges in this project. The following MIT notice applies to that source.

```
MIT License

Copyright (c) 2026 SIL Global

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```
