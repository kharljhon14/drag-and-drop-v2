const scopePrefix = (scope: string) => `:where(${scope})`;

const shouldAttachToRoot = (selector: string) =>
  /^\[data-bs-theme/i.test(selector.trim());

const normalizeSelector = (selector: string, scope: string) => {
  const trimmed = selector.trim();
  if (trimmed.length === 0) return [];
  const scoped = scopePrefix(scope);
  const rootMatch = trimmed.match(/^(?:(?:html|:root)\s+body|:root|html|body)(?=[\s>+~.#[:]|$)/i);
  if (rootMatch) {
    const rest = trimmed.slice(rootMatch[0].length);
    return [rest ? `${scoped}${rest}` : scoped];
  }
  if (trimmed.startsWith(scope) || trimmed.startsWith(scoped)) return [trimmed];
  if (shouldAttachToRoot(trimmed)) {
    return [`${scoped}${trimmed}`, `${scoped} ${trimmed}`];
  }
  return [`${scoped} ${trimmed}`];
};

const scopeSelectorList = (selectorText: string, scope: string) =>
  selectorText
    .split(',')
    .flatMap((selector) => normalizeSelector(selector, scope))
    .join(', ');

const scopeRule = (rule: CSSRule, scope: string): string => {
  if (rule.type === CSSRule.STYLE_RULE) {
    const styleRule = rule as CSSStyleRule;
    const selectorText = scopeSelectorList(styleRule.selectorText, scope);
    return `${selectorText} { ${styleRule.style.cssText} }`;
  }

  if (rule.type === CSSRule.MEDIA_RULE) {
    const mediaRule = rule as CSSMediaRule;
    const inner = Array.from(mediaRule.cssRules)
      .map((innerRule) => scopeRule(innerRule, scope))
      .join('\n');
    return `@media ${mediaRule.conditionText} { ${inner} }`;
  }

  if (rule.type === CSSRule.SUPPORTS_RULE) {
    const supportsRule = rule as CSSSupportsRule;
    const inner = Array.from(supportsRule.cssRules)
      .map((innerRule) => scopeRule(innerRule, scope))
      .join('\n');
    return `@supports ${supportsRule.conditionText} { ${inner} }`;
  }

  return rule.cssText;
};

export const scopeCssText = (cssText: string, scope: string) => {
  const fallbackScope = () =>
    cssText.replace(/(^|})\s*([^{@}][^{]+)\{/g, (_match, boundary, selectorText) => {
      const scoped = scopeSelectorList(selectorText, scope);
      return `${boundary} ${scoped} {`;
    });

  if (typeof CSSStyleSheet === 'undefined' || typeof CSSRule === 'undefined') {
    return fallbackScope();
  }

  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(cssText);
    return Array.from(sheet.cssRules)
      .map((rule) => scopeRule(rule, scope))
      .join('\n');
  } catch {
    return fallbackScope();
  }
};
