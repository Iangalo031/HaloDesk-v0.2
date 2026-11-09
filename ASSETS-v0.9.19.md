# Assets — HaloDesk 0.9.19

The approved 0.9.18 brain is reused byte-for-byte: `public/halodesk-marketing/assets/business-brain-hd-v2.webp`, 1659 × 948 pixels, transparent, 232,092 bytes. SHA-256: `686ec1472203e5e9733b601b5e05a512e3071b44c474536f18a702dca670017c`. Its generation and encoding history is documented in `ASSETS-v0.9.18.md`.

No new image generation, image download, video, animation library or font request was introduced. Dolly movement uses CSS transforms on the existing image. The source and knowledge illustrations remain code-native SVG; no new frames or screenshots are downloaded as the visitor scrolls. The standalone HTML embeds the brain once and reuses the same data URL in its client render.
