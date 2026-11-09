# HaloDesk 0.9.18 artwork provenance

## Standalone neural brain

- Production path: `public/halodesk-marketing/assets/business-brain-hd-v2.webp`.
- Native dimensions: **1,659 × 948**. The 232,092-byte WebP preserves alpha and uses quality 91 / alpha quality 100 encoding. No resizing was performed.
- New artwork generated with the built-in image-generation tool, using the original hero solely as a style reference. It is not a pixel-identical recreation or an upscale of that small brain region.
- The original generated PNG is 1,416,612 bytes and is kept separately; the production package uses the optimized WebP. No PNG payload is added to Neon or the homepage bundle.
- The consuming image has explicit dimensions, lazy loading and asynchronous decoding. Playback waits for media readiness before the first automatic scene. The new file has its own versioned URL; it is an additional static asset rather than reuse of the hero's raster.
- Light accents use selected bright neuron centres from this new illustration. The original `brain-paths.ts` calibration and original hero animation are unchanged.

### Generation prompt

Use case: stylized-concept. Asset type: production website illustration, isolated neural brain on a genuinely transparent background. Input image 1 is a STYLE REFERENCE ONLY: look at the luminous triangular-neural-mesh brain near the upper middle. Recreate ONLY that subject as a NEW large, extremely sharp professional 3D asset suitable for display at 700 CSS pixels on a premium pale-lavender SaaS landing page. Composition: wide landscape, maximum native resolution (prefer about 2048 pixels wide), one complete brain centered and filling 85% of the canvas, roughly 1.75:1 subject width to height, side/front three-quarter view with a low rounded domed profile, full curved bottom contour, no flat cutoff. Preserve the visual family of the reference: vivid electric violet, indigo, periwinkle and pearly white; translucent glass-like volumetric depth; a clearly structured surface of thin triangular connecting lines and small precise luminous white neuron nodes, each line ending at real nodes. Brain shape should read as a brain with gentle lobes and a subtle separation, yet stay a clean digital neural mesh, NOT fleshy anatomical folds or dense organic gyri. Crisp geometry, high edge definition, controlled highlights, subtle internal purple volume, delicate blue-white upper rim, tiny local light blooms only. Refined studio lighting and a polished 3D render, clear structure at every scale. No text, no letters, no numbers, no interface, no chat window, no phone, no ribbons, no pedestal, no orbit rings, no surrounding objects, no checkerboard, no floor, no cast shadow, no background field. Avoid blur, low-detail smooth inflated balloons, thick luminous tubes, cottony haze, solid white patches, pink tissue, clipped edges, or literal copying/upscaling of the tiny pixels. Generate the entire isolated brain afresh with truly detailed neural geometry; leave the existing hero art unchanged.

The returned native dimensions above are the actual result, not a claimed 2K or 4K export.

## Source flow and improvement loop

`BrainVisualStories.tsx` and `brain-visual-stories.module.css` contain authored SVG/HTML/CSS for the data flow and correction cycle. These are code-native illustrations so their connections, labels, review stages and animation can stay exact. They are not raster screenshots or AI-generated flowcharts.

The source scene uses layered paper geometry, a source-reading beam, controlled data packets, a review node and a knowledge stack. The improvement scene uses an orbital feedback loop, a missing network connection and a transparent faceted core that gains the reviewed detail. Neither includes an invented accuracy score, real customer record or live business metric.

## Performance and preservation

The original hero images, phone, story artwork, stylesheet, grid intro and calibrated neural animation are byte-identical to 0.9.17. The new brain trades an additional 232,092-byte static image for actual display detail; it does not add a database read or AI call. Motion is SVG/CSS with the existing finite local sequence, one timer and one observer. No WebGL or animation library is added.

The standalone visual-preview HTML embeds the WebP once in initial markup. Its client reuses that same data URI, avoiding duplicate image bytes in the export. The live Next.js page uses the normal static WebP URL. Source, review and improvement examples remain illustrative and separate from real owner settings.
