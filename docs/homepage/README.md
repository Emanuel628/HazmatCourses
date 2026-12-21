# Homepage visual review

Full-page Chrome captures at one device pixel per CSS pixel, with third-party requests blocked. Open the PNG files at their original size to inspect text and alignment.

| Layout | Screenshots |
| --- | --- |
| Desktop | [1920](1920.png) · [1536 reference width](1536.png) · [1440](1440.png) · [1024](1024.png) |
| Tablet | [768](768.png) |
| Phone | [390](390.png) · [320](320.png) |

The approved reference uses a four-card course row. The implementation keeps four featured subjects on desktop, two per row at tablet width and one on phones. View All Courses leads to all six subjects. The preview opens the introductory lesson. Existing student and employer routes replace unavailable commercial actions. Course status replaces unconfirmed durations. The homepage retains the FAQ and regulatory references below the audience panels.

## Assets

The build uses seven locally served, size-optimized JPEGs under the [Pexels license](https://www.pexels.com/license/). The [homepage module](../../src/components/home.mjs) maps the asset names to their Pexels IDs and supplies the footer credits. These are stock images for illustration. The featured people do not endorse this training.

[Warehouse](https://www.pexels.com/photo/7018658/) · [Highway](https://www.pexels.com/photo/10071360/) · [Air](https://www.pexels.com/photo/32642359/) · [Sea](https://www.pexels.com/photo/11820859/) · [Forklift](https://www.pexels.com/photo/1267329/) · [Truck](https://www.pexels.com/photo/27508769/) · [Reports](https://www.pexels.com/photo/8062272/)

The local Inter Latin variable font is distributed under the [SIL Open Font License](../../media/Inter-LICENSE.txt). The diamond logo is a custom SVG. It is a brand mark for this website.

## Verification

The server, browser and workspace tests passed locally. Checked hero, navigation, card text, status strips, audience panels, benefit row, reference disclosure, FAQ and footer. Tested offline loading, keyboard navigation, enlarged text, horizontal reflow and automated accessibility scans. These checks do not establish full WCAG conformance.
