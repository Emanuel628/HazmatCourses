import {readFileSync} from 'node:fs';

const svgData = name => 'data:image/svg+xml,' + encodeURIComponent(
  readFileSync(new URL('../docs/branding/' + name, import.meta.url), 'utf8')
);

export const fullLogo = svgData('9-diamonds-full.svg');
export const compactLogo = svgData('9-diamonds-compact.svg');
export const brandFavicon = compactLogo;
