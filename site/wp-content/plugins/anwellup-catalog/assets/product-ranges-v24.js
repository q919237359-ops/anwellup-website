/* Buyer ranges are projections of existing catalogue models, never replacement SKU records. */
(function () {
  'use strict';
  function rangeFamilies(families, range, assets) {
    if (!range) return families;
    return range.familyIds.flatMap(id => {
      const original = families.find(family => family.id === id);
      if (!original) return [];
      const allowed = range.variantSkus && range.variantSkus[id];
      const variants = allowed ? original.variants.filter(variant => allowed.includes(variant.sku)) : original.variants;
      if (!variants.length) return [];
      const materials = allowed ? [...new Set(variants.map(variant => variant.material || (original.materials.length === 1 ? original.materials[0] : '')).filter(Boolean))] : original.materials;
      const image = range.familyImages && range.familyImages[id];
      return [{ ...original, variants, materials,
        name: range.familyLabels && range.familyLabels[id] || original.name,
        summary: range.familyDescriptions && range.familyDescriptions[id] || original.summary,
        imageUrl: image && assets && assets[image] ? '/wp-content/plugins/anwellup-catalog/' + assets[image] : original.imageUrl
      }];
    });
  }
  function readFilters(search, ranges, categories) {
    const params = new URLSearchParams(search);
    const range = params.get('range');
    const category = params.get('category');
    return {
      range: ranges.some(item => item.id === range) ? range : 'all',
      category: !ranges.some(item => item.id === range) && categories.some(item => item.id === category) ? category : 'all',
      query: (params.get('q') || '').slice(0, 160), material: params.get('material') || 'all'
    };
  }
  function writeFilters(search, filters) {
    const params = new URLSearchParams(search);
    for (const key of ['range', 'category', 'material']) {
      if (!filters[key] || filters[key] === 'all') params.delete(key);
      else params.set(key, filters[key]);
    }
    if (filters.query.trim()) params.set('q', filters.query); else params.delete('q');
    const value = params.toString(); return value ? '?' + value : '';
  }
  window.AWProductRanges = { rangeFamilies, readFilters, writeFilters };
})();
