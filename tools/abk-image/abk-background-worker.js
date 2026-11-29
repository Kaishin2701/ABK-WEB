'use strict';
// The original pixels stay in this worker; only the runtime and model are fetched.
let segmenterPromise;
async function getSegmenter() {
  if (!segmenterPromise) segmenterPromise = (async () => {
    const { pipeline } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
    return pipeline('background-removal', 'onnx-community/ormbg-ONNX', {
      device: 'wasm', dtype: 'q8',
      progress_callback: progress => {
        if (progress.status === 'progress' && Number.isFinite(progress.progress)) {
          self.postMessage({ type: 'progress', value: Math.max(0, Math.min(100, Math.round(progress.progress))) });
        } else if (progress.status === 'ready') self.postMessage({ type: 'ready' });
      }
    });
  })().catch(error => { segmenterPromise = null; throw error; });
  return segmenterPromise;
}
self.onmessage = async event => {
  if (event.data?.type !== 'remove') return;
  try {
    self.postMessage({ type: 'status', message: 'Loading model; the first download is approximately 44 MB…' });
    const segmenter = await getSegmenter();
    self.postMessage({ type: 'status', message: 'Removing background on your device…' });
    const output = await segmenter(event.data.src);
    const image = output?.[0];
    if (!image || image.channels !== 4 || !image.width || !image.height) throw new Error('The model returned an unsupported image.');
    const pixels = new Uint8ClampedArray(image.data);
    self.postMessage({ type: 'result', width: image.width, height: image.height, pixels: pixels.buffer }, [pixels.buffer]);
  } catch (error) { self.postMessage({ type: 'error', message: error?.message || 'Background removal failed.' }); }
};
