# HaloDesk 0.9.16 artwork and animation

The Business Brain reuses `public/halodesk-marketing/assets/hero-backdrop.webp`: the same original 997 × 463, 60,126-byte WebP used by the accepted hero. Its bytes are unchanged.

- SHA-256: `4e69ea8057777e1c9e6f9383bb93344544ea0764ee5ccd94d42f736934c3a20a`.
- An SVG viewport and vector clip isolate the original neural-brain region without editing or replacing the raster. The source is enlarged for the showcase; no higher-resolution replacement is claimed.
- Animated light paths reuse the original calibrated `brainRoutes` points from `brain-paths.ts`. These points follow visible connections in that artwork.
- Surrounding connection lines, feature icons, example panels and progress states are authored SVG/HTML/CSS. No new image-generation asset, WebGL library, video or animation package is introduced.
- The unused 194,484-byte organic-brain bitmap from the rejected 0.9.15 direction is removed from the project.

The production section references the existing static asset URL, allowing browser cache reuse with the hero. It stores no image payload in Neon and adds no database or AI request. The separate 416,907-byte review HTML embeds the image along with React, local styles, scripts and readable initial markup; it is not included in the production homepage response.

Original `hero-phone.webp`, `chapters.webp`, all hero CSS, marketing scripts, import scripts and neural-path calibration remain unchanged from 0.9.14.
