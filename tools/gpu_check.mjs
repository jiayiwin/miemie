import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--enable-gpu-rasterization'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.setContent('<canvas id=c width=64 height=64></canvas>');
console.log(JSON.stringify(await p.evaluate(() => {
  const g = document.getElementById('c').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info');
  return { r: g.getParameter(e.UNMASKED_RENDERER_WEBGL), msaa: g.getParameter(g.MAX_SAMPLES), tex: g.getParameter(g.MAX_TEXTURE_SIZE), vtx: g.getParameter(g.MAX_VERTEX_TEXTURE_IMAGE_UNITS),
    f16: !!g.getExtension('EXT_color_buffer_float'), hf: !!g.getExtension('EXT_color_buffer_half_float'), lin: !!g.getExtension('OES_texture_float_linear'), par: !!g.getExtension('KHR_parallel_shader_compile'), tq: !!g.getExtension('EXT_disjoint_timer_query_webgl2'), md: !!g.getExtension('WEBGL_multi_draw') };
}), null, 1));
await b.close();
