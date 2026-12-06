// Where the model's GGUF lives after `ollama pull` — the file llama-server
// loads instead of the daemon.
//
//   node tools/llama_gguf.mjs gemma4:12b
//   → /home/runner/.ollama/models/blobs/sha256-abc...
//
// Ollama keeps a manifest per tag, and the manifest's layers name blobs by
// digest: the model layer is the weights, the (optional) projector layer is
// the vision encoder. Prints the model's blob, then the projector's if there
// is one, one per line, so a caller can hand llama-server -m and --mmproj.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const model = process.argv[2];
if (!model) {
  console.error('usage: node tools/llama_gguf.mjs <model-tag>');
  process.exit(2);
}

const [name, tag = 'latest'] = model.includes(':') ? model.split(':') : [model, 'latest'];
const manifestPath = path.join(os.homedir(), '.ollama', 'models', 'manifests', 'registry.ollama.ai', 'library', name, tag);
if (!fs.existsSync(manifestPath)) {
  console.error(`no manifest at ${manifestPath}: pull it first (ollama pull ${model})`);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const isProjector = (m) => /projector|mmproj/i.test(m.mediaType ?? '');
const layers = manifest.layers ?? [];
const weights = layers.find((l) => /application\/vnd\.ollama\.image\.model/.test(l.mediaType ?? ''));
const projector = layers.find((l) => isProjector(l));

const blob = (layer) => {
  const file = path.join(os.homedir(), '.ollama', 'models', 'blobs', layer.digest.replace(':', '-'));
  if (!fs.existsSync(file)) throw new Error(`the blob for ${layer.mediaType} is not at ${file}`);
  return file;
};

if (!weights) {
  console.error(`the manifest for ${model} carries no model layer`);
  process.exit(1);
}
console.log(blob(weights));
if (projector) console.log(blob(projector));