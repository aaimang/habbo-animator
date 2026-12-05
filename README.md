# Habbo Animator

Make animated GIFs of Habbo avatars in your browser: one avatar with clips on a
timeline, or a group scene with many avatars on one floor.

- Live site: https://aaimang.github.io/habbo-animator/
- Based on [Habbianos/animator](https://github.com/Habbianos/animator) (GNU GPL v3).

The original README text follows.

Simple library/tool to animate your avater using Habbo's imager.

## TODOs

-   [ ] Build the sequence URL list (allowing being reusable with placeholders or not);
    -   [ ] Preload images;
-   [ ] Export result:
    -   [ ] Using [UPNG.js](https://github.com/photopea/UPNG.js) to render the animation to `.apng` file;
    -   [ ] Export all frames with [UZIP.js](https://github.com/photopea/UZIP.js);
    -   [ ] Export CSS animation;
-   [ ] Interactive UI to create sequences and animations;
    -   [ ] Creation of a `antlr4` grammar to easily save/load/share sequences;

## Run locally

The page is static. Serve the `src` folder with any web server:

```bash
python3 -m http.server 5188 --bind 127.0.0.1 --directory src
```

Then open http://localhost:5188. The page gets frames from the Habbo imager in
your browser and makes the GIF in the browser (`src/lib/gif-encoder.js`).

### How a GIF is made

- The timeline is a list of clips. One clip holds one pose (stand, walk, sit,
  lay) plus any mix of wave, carry or drink, a sign, and a face gesture.
- With "Move across the stage", a walking avatar moves one tile per few frames.
- `src/lib/clip-renderer.js` plans one imager URL and one stage position per
  frame. The preview and the GIF use the same frames.

### Pages

- `index.html`: One avatar. Clips on a timeline, one GIF.
- `scene.html`: Group scene. Many avatars on one floor, drawn back to front.
  Scene examples are in `src/lib/scene-examples.js`.
- `guide.html`: Guide for new users. Example thumbnails are in `src/guide-media/`.
- Links such as `index.html?example=coffee` or `scene.html?example=cafe` open an example.

### SEO

- Every page in `src/` has a unique title and description, a canonical URL,
  Open Graph tags and a robots meta tag. The main text is plain HTML, so
  crawlers can read it without JavaScript.
- `src/robots.txt` allows all crawlers and points to the sitemap.
- After you add, remove or change a page, build the sitemap and run the check:

```bash
node tools/seo.mjs build
```

```bash
node tools/seo.mjs check
```

- A page with `<meta name="robots" content="noindex">` is left out of the sitemap.

### Examples

The "Example" menu has timelines that mix walking with actions. Each one walks
back to its start, so the GIF loops with no jump. Sample GIFs are in
[`examples/`](examples/).
