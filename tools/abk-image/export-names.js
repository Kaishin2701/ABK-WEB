'use strict';
((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AbkImageExportNames = factory();
})(globalThis, () => {
  function makeName(pageName, template = '{default}') {
    const base = String(pageName || '').replace(/\.[^.]+$/, '').trim() || 'Design';
    const pattern = String(template || '{default}');
    const raw = pattern.replace(/\{default(?: name)?\}/gi, () => base);
    const safe = raw.replace(/\.webp$/i, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().replace(/[. ]+$/g, '') || base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '') || 'Design';
    return safe + '.webp';
  }
  function uniqueNames(pageNames, template) {
    const used = new Set();
    return pageNames.map((pageName, index) => {
      const proposed = makeName(pageName, Array.isArray(template) ? template[index] : template);
      const base = proposed.slice(0, -5);
      let name = proposed, suffix = 2;
      while (used.has(name.toLowerCase())) name = base + ' (' + suffix++ + ').webp';
      used.add(name.toLowerCase());
      return name;
    });
  }
  return { makeName, uniqueNames };
});
