import type { Plugin, Rolldown } from 'vite';

/*
 * Extra stylesheets for old browsers, such as the one on a Samsung Family Hub fridge.
 * vite's legacy plugin only covers JavaScript. An old browser throws away a whole CSS rule when it doesn't know
 * something in its selector (Svelte's :where), and ignores newer units and functions. Up-to-date browsers never load these.
 */

/** The app's stylesheet rewritten without :where, inset, dvh, and min/max/clamp. Expects minified CSS. */
export function legacyCss(css: string): string {
  return css
    .replace(/:where\(([^()]*)\)/g, '$1')
    .replace(/\binset:0\b/g, 'top:0;right:0;bottom:0;left:0')
    .replace(/(\d)dvh\b/g, '$1vh')
    .replace(/width:min\(([\d.]+px),\s*([\d.]+vw)\)/g, 'width:$2;max-width:$1')
    .replace(/max\(([\d.]+px),\s*env\([^()]*\)\)/g, '$1')
    // clamp(), which the build may have already written as max(a,min(b,c)): use the smallest size.
    .replace(/clamp\(([^,()]+),[^()]*\)|max\(([^,()]+),\s*min\([^()]*\)\)/g, (_, a, b) => a ?? b)
    .replace(/\{([^{}]*display:grid[^{}]*)\}/g, (_, body: string) => `{${body.replace(/(^|;)gap:([^;]+)/g, '$1grid-gap:$2;gap:$2')}}`);
}

/** Margins that stand in for `gap` in flex rows and columns, for browsers that only support gap in grids. */
export function flexGapCss(css: string): string {
  let out = '';
  for (const [, selector, body] of legacyCss(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const gap = /(?:^|;)gap:([^;]+)/.exec(body)?.[1].split(' ');
    if (!gap || !/display:flex/.test(body)) continue;
    const column = /flex-direction:column/.test(body);
    out += `${selector}>*+*{${column ? `margin-top:${gap[0]}` : `margin-left:${gap[1] ?? gap[0]}`}}`;
  }
  return out;
}

export function legacyStyles(): Plugin {
  let base = '/';
  return {
    name: 'legacy-styles',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        if (!bundle) return;
        const css = Object.values(bundle)
          .map((f) => (f.type === 'asset' && f.fileName.endsWith('.css') ? String(f.source) : ''))
          .join('');
        if (!css) return;
        const ctx = this as unknown as Rolldown.PluginContext;
        const emit = (name: string, source: string) => base + ctx.getFileName(ctx.emitFile({ type: 'asset', name, source }));
        const gap = emit('flexgap-legacy.css', flexGapCss(css));
        const full = emit('styles-legacy.css', legacyCss(css));
        // Plain old JavaScript: this runs as written in every browser. The links go after <head> so that they win over
        // the copy of the normal stylesheet that the old-browser app adds to <head> when it starts.
        const script = `(function () {
  function load(href) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.documentElement.appendChild(l); }
  if (window.CSS && CSS.supports && CSS.supports('selector(:where(a))')) return;
  var box = document.createElement('div');
  box.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute';
  box.appendChild(document.createElement('div')); box.appendChild(document.createElement('div'));
  document.documentElement.appendChild(box);
  var hasGap = box.scrollHeight === 1;
  document.documentElement.removeChild(box);
  if (!hasGap) load(${JSON.stringify(gap)});
  load(${JSON.stringify(full)});
})();`;
        return [{ tag: 'script', children: script, injectTo: 'head' }];
      }
    }
  };
}
