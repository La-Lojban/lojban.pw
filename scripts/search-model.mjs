import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Tokenizer } from "@huggingface/tokenizers";
import {
  createEncoder,
  dimensions,
  modelAssets,
  modelRevision,
  quantizationScale,
} from "../public/search-semantic.mjs";

const modelUrl = `https://huggingface.co/univo-models/static-similarity-mrl-multilingual-int8-128/resolve/${modelRevision}`;
const cacheDir = path.join("tmp", "search-model", modelRevision);
const files = {
  "model.safetensors":
    "73e3c5e5496b5ddf9070238139b701839d763a479ab8023ec25bc951f780b6fc",
  "tokenizer.json":
    "88d69c30a2a4395cf169631e47f3c4fbb95d300650028d541ec531ed18eb0ff1",
  LICENSE: "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30",
};

async function writeAtomic(filename, bytes) {
  const temporaryFile = `${filename}.${process.pid}.tmp`;
  await writeFile(temporaryFile, bytes);
  await rename(temporaryFile, filename);
}

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function loadFile(name, sha256) {
  const filename = path.join(cacheDir, name);
  const cached = await readFile(filename).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  if (cached && digest(cached) === sha256) return cached;

  const response = await fetch(`${modelUrl}/${name}`, {
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok)
    throw new Error(`Search model ${name}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (digest(bytes) !== sha256)
    throw new Error(`Search model ${name} failed its SHA-256 check`);

  await writeAtomic(filename, bytes);
  return bytes;
}

function compactWeights(model) {
  // Safetensors stores a JSON header after its eight-byte header-length field.
  const headerEnd = 8 + Number(model.readBigUInt64LE(0));
  const { embeddings } = JSON.parse(model.toString("utf8", 8, headerEnd));
  const [rows, columns] = embeddings.shape;
  const [start, end] = embeddings.data_offsets;
  if (
    embeddings.dtype !== "I8" ||
    columns < dimensions ||
    end - start !== rows * columns ||
    headerEnd + end > model.length
  ) {
    throw new Error("Unexpected embedding tensor in the search model");
  }

  // The model was trained to support truncating the trailing dimensions.
  const weights = new Int8Array(rows * dimensions);
  const original = new Int8Array(
    model.buffer,
    model.byteOffset + headerEnd + start,
    end - start,
  );
  for (let row = 0; row < rows; row++) {
    weights.set(
      original.subarray(row * columns, row * columns + dimensions),
      row * dimensions,
    );
  }
  return weights;
}

export async function buildSemanticIndex(entries, content, directory) {
  await mkdir(cacheDir, { recursive: true });
  const [model, tokenizer, license] = await Promise.all(
    Object.entries(files).map(([name, sha256]) => loadFile(name, sha256)),
  );
  const weights = compactWeights(model);
  const embed = createEncoder(Tokenizer, JSON.parse(tokenizer), weights);
  const vectors = new Int8Array(entries.length * dimensions);
  const embeddingsByText = new Map();
  for (const [index, entry] of entries.entries()) {
    const text = [entry.title, entry.pageTitle, content[entry.content]]
      .filter(Boolean)
      .join(" ");
    let vector = embeddingsByText.get(text);
    if (!vector) {
      vector = embed(text);
      embeddingsByText.set(text, vector);
    }
    for (let column = 0; column < dimensions; column++) {
      vectors[index * dimensions + column] = Math.round(
        vector[column] * quantizationScale,
      );
    }
  }

  const target = path.join(directory, modelAssets);
  const tokenizerModule = fileURLToPath(
    import.meta.resolve("@huggingface/tokenizers"),
  );
  const dist = path.dirname(tokenizerModule);
  const [tokenizersBundle, tokenizersLicense] = await Promise.all([
    readFile(path.join(dist, "tokenizers.min.mjs")),
    readFile(path.join(dist, "../LICENSE")),
  ]);
  await mkdir(target, { recursive: true });
  await Promise.all([
    writeAtomic(path.join(target, "model.bin"), weights),
    writeAtomic(path.join(target, "tokenizer.json"), tokenizer),
    writeAtomic(path.join(target, "model.LICENSE.txt"), license),
    writeAtomic(path.join(target, "tokenizers.mjs"), tokenizersBundle),
    writeAtomic(path.join(target, "tokenizers.LICENSE.txt"), tokenizersLicense),
  ]);

  return {
    assets: modelAssets,
    vectors: Buffer.from(vectors.buffer).toString("base64"),
  };
}
