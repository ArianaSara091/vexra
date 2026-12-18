import postcss from 'postcss';

const PROFILE_ROOT = '.vexra-profile-root';
const PROFILE_CSS_MARKERS = [
  '/* VEXRA_WINTER_WONDERLAND */',
  '/* VEXRA_PROFILE_THEME_AURORA */',
  '/* VEXRA_PROFILE_THEME_SUNSET */',
  '/* VEXRA_PROFILE_THEME_MIDNIGHT */',
  '/* VEXRA_PROFILE_THEME_CARBON */',
  '/* VEXRA_PROFILE_THEME_HOLOGRAPHIC */',
  '/* VEXRA_PROFILE_THEME_RUBY */',
  '/* VEXRA_INTRO_WARNING */',
  '/* VEXRA_LOOK_RAIN_OFF */',
  '/* VEXRA_LOOK_BADGES_OFF */',
  '/* VEXRA_LOOK_MUSIC_OFF */',
  '/* VEXRA_LOOK_CRIMSON */',
  '/* VEXRA_CARD_LAYOUT_POSTER */',
  '/* VEXRA_CARD_LAYOUT_SPLIT */',
  '/* VEXRA_CARD_LAYOUT_CENTERED */',
  '/* VEXRA_CARD_LAYOUT_ADDRESS */',
  '/* VEXRA_CARD_LAYOUT_MINIMAL */',
  '/* VEXRA_CARD_LAYOUT_NEON */',
  '/* VEXRA_CARD_LAYOUT_GLASS */',
  '/* VEXRA_CARD_LAYOUT_WIDE */',
  '/* VEXRA_CARD_LAYOUT_FOCUS */',
  '/* VEXRA_CARD_LAYOUT_LUXURY */',
  '/* VEXRA_CARD_LAYOUT_AURORA */',
  '/* VEXRA_CARD_LAYOUT_SUNSET */',
  '/* VEXRA_CARD_LAYOUT_MIDNIGHT */',
  '/* VEXRA_CARD_LAYOUT_CARBON */',
  '/* VEXRA_CARD_LAYOUT_HOLOGRAPHIC */',
  '/* VEXRA_CARD_LAYOUT_RUBY */',
];

function safeCssValue(value: string): boolean {
  return !/(?:url\s*\(|expression\s*\(|javascript\s*:|vbscript\s*:|behavior\s*:|-moz-binding|@import|<\s*\/?\s*style|\\|data\s*:\s*(?:text\/html|image\/svg))/i.test(value);
}

function safeDeclarations(node: any): string | null {
  if (!Array.isArray(node.nodes)) return null;
  const declarations: string[] = [];
  for (const child of node.nodes) {
    if (child.type === 'comment') continue;
    if (child.type !== 'decl' || !/^(?:--)?[a-z][a-z0-9-]*$/i.test(child.prop) || !safeCssValue(child.value)) return null;
    declarations.push(child.toString());
  }
  return declarations.length ? declarations.join('; ') + ';' : '';
}

function sanitizeRule(node: any, keyframes = false): string | null {
  const selectors = postcss.list.comma(String(node.selector || '')).map((selector) => selector.trim());
  if (!selectors.length || selectors.some((selector) => !selector || /[<>]|:global|:host|::slotted/i.test(selector))) return null;

  let scopedSelectors: string[];
  if (keyframes) {
    if (selectors.some((selector) => !/^(?:from|to|(?:\d+(?:\.\d+)?%))(?:\s*,\s*(?:from|to|(?:\d+(?:\.\d+)?%)))*$/i.test(selector))) return null;
    scopedSelectors = selectors;
  } else {
    if (selectors.some((selector) => /(^|[\s>+~,(])(?:html|body|:root)(?=$|[\s>+~.#:[,(])/i.test(selector))) return null;
    scopedSelectors = selectors.map((selector) => selector.startsWith(PROFILE_ROOT) ? selector : PROFILE_ROOT + ' ' + selector);
  }

  const declarations = safeDeclarations(node);
  if (declarations === null) return null;
  return scopedSelectors.join(', ') + ' { ' + declarations + ' }';
}

function sanitizeNodes(nodes: any[], context: 'root' | 'media' | 'keyframes' = 'root'): string[] | null {
  const output: string[] = [];
  for (const node of nodes) {
    if (node.type === 'comment') continue;
    if (node.type === 'rule') {
      const rule = sanitizeRule(node, context === 'keyframes');
      if (rule === null) return null;
      output.push(rule);
      continue;
    }
    if (node.type !== 'atrule') return null;

    const name = String(node.name || '').toLowerCase();
    const params = String(node.params || '').trim();
    if (name === 'media' && context !== 'keyframes') {
      if (!params || params.length > 180 || !/^[a-z0-9\s():.,%-]+$/i.test(params) || /url|javascript|expression/i.test(params)) return null;
      if (!Array.isArray(node.nodes)) return null;
      const nested = sanitizeNodes(node.nodes, 'media');
      if (nested === null) return null;
      output.push('@media ' + params + ' { ' + nested.join(' ') + ' }');
      continue;
    }
    if ((name === 'keyframes' || name === '-webkit-keyframes') && context !== 'keyframes') {
      if (!/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/.test(params) || !Array.isArray(node.nodes)) return null;
      const nested = sanitizeNodes(node.nodes, 'keyframes');
      if (nested === null) return null;
      output.push('@' + name + ' ' + params + ' { ' + nested.join(' ') + ' }');
      continue;
    }
    return null;
  }
  return output;
}

/**
 * Allows ordinary profile CSS plus safe @media and @keyframes blocks.
 * All ordinary selectors are scoped to the public profile root. External
 * resources, imports, scripts and global page selectors remain prohibited.
 */
export function sanitizeProfileCss(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 12000) return null;
  let css = input.trim();
  const enabledMarkers = PROFILE_CSS_MARKERS.filter((marker) => css.includes(marker));
  for (const marker of PROFILE_CSS_MARKERS) css = css.replaceAll(marker, '');
  css = css.trim();
  if (!css) return enabledMarkers.join('\n');

  try {
    const root = postcss.parse(css);
    const rules = sanitizeNodes(root.nodes || []);
    if (rules === null) return null;
    return [...enabledMarkers, rules.join('\n')].filter(Boolean).join('\n');
  } catch {
    return null;
  }
}
