# SAEED PODCAST — Studio V20

Local-first Arabic podcast drafting studio on GitHub Pages.
- Import TXT, Markdown, text-layer PDF (bundled PDF.js), or PPTX with embedded text. Scanned PDF OCR is not supported.
- Draft an editable single- or two-presenter script locally, save drafts in this browser, download TXT, use locally installed Arabic device voices, or record your own microphone.
- Optional Gemini: select or record audio, transcribe it, write an actual podcast dialogue, and generate single- or dual-speaker downloadable WAV or MP3. Uses Gemini 3.5 Flash-Lite and Gemini 3.8 Flash-Lite TTS; requires network access and a personal API key. No automatic retries or fallback to paid models.
- A key may be remembered unencrypted in this browser's localStorage with the user's consent, or kept only in page memory. It is never committed to GitHub. Other pages on the same origin may access localStorage; use only a trusted personal device. Disconnect removes the remembered key. Use a dedicated Free Tier project without billing enabled. The application cannot verify billing status or guarantee quotas; free-tier content may be used by Google to improve products. Do not submit confidential material.
- The app shell works offline after first successful installation; PDF reader assets are cached on first PDF import. The cloud features require internet. Drafts are local storage, not a cloud backup. Generated audio must be downloaded to preserve it. Existing legacy engine files are not used by the studio.

MP3 export is encoded locally in a Web Worker using the unmodified [lamejs 1.2.1 library](https://github.com/zhuker/lamejs/tree/32f6198fc9d7dc69894977152a08442607738c40), based on LAME (https://lame.sourceforge.io/). The corresponding source is available at that pinned revision; see `vendor/LAME-LICENSE.txt` and `vendor/LAME-COPYING.txt`. No extra Gemini request or external conversion service is used.

PDF.js is distributed under Apache-2.0; see vendor/PDFJS-LICENSE.txt.

## V20 production studio
- Brand refresh (charcoal, petroleum blue, gold and turquoise), redesigned icon and hero.
- Eight content profiles, source-faithful/creative writing, dialect, delivery and speaker selection. Poetry is spoken recitation only; no singing or music. Documentary and news are source-faithful. Local mode for non-podcast genres passes the source through without pretending to create new text.
- Generate selected text in the editor as a separate WAV excerpt without replacing the full recording. Full audio can be manually archived in a separate IndexedDB library, played, downloaded or deleted. Keep backups: browser storage can be cleared.
- Existing draft, library and Gemini key storage keys are unchanged; the original API model IDs, transcription, WAV and MP3 paths remain intact.
- YouTube publication is outside this update. Real Gemini production requires testing with a personal key; local/mocked tests do not consume quota.

- Final visual identity includes a lightweight WebP hero, color-coded content families and reduced-motion support. Generated WAV waveform reacts to the recording amplitude without modifying the audio playback graph.
