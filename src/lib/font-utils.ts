const GENERIC_FONTS = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui'
]);

const normalizeFontToken = (value: string) => value.replace(/['"]/g, '').trim();

export const extractFontFamilies = (cssText: string) => {
  const families: string[] = [];
  const fontFaceRegex = /@font-face\s*{[^}]*}/gi;
  const fontFamilyRegex = /font-family\s*:\s*([^;}{]+);?/gi;

  let match = fontFaceRegex.exec(cssText);
  while (match) {
    const block = match[0];
    let familyMatch = fontFamilyRegex.exec(block);
    while (familyMatch) {
      const raw = normalizeFontToken(familyMatch[1]);
      const primary = raw.split(',')[0]?.trim();
      const name = primary ? normalizeFontToken(primary) : '';
      const lower = name.toLowerCase();
      if (name && !GENERIC_FONTS.has(lower) && !name.includes('var(')) {
        families.push(name);
      }
      familyMatch = fontFamilyRegex.exec(block);
    }
    match = fontFaceRegex.exec(cssText);
  }

  let bodyMatch = fontFamilyRegex.exec(cssText);
  while (bodyMatch) {
    const raw = normalizeFontToken(bodyMatch[1]);
    const primary = raw.split(',')[0]?.trim();
    const name = primary ? normalizeFontToken(primary) : '';
    const lower = name.toLowerCase();
    if (name && !GENERIC_FONTS.has(lower) && !name.includes('var(')) {
      families.push(name);
    }
    bodyMatch = fontFamilyRegex.exec(cssText);
  }

  return Array.from(new Set(families));
};

export const extractFontFaceBlocks = (cssText: string) =>
  cssText.match(/@font-face\s*{[^}]*}/gi) ?? [];

export const buildFontStack = (primary: string | undefined, fallback: string) => {
  if (!primary) return fallback;
  const formatted = primary.includes(' ') ? `"${primary}"` : primary;
  return `${formatted}, ${fallback}`;
};
