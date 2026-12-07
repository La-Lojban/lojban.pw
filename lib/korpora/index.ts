import * as fs from "fs";
import * as path from "path";
import * as prettier from "prettier";
import archiver from "archiver";
import { getKorporaTsvPath, getMdPagesPath } from "../paths";
import { listKorporaSourceFiles } from "./corpusCore";

const corpusAssetsUrl = "/assets/korpora-tsv";
const indexFilename = "korpora-tsv.md";

async function createCorpusZip(files: string[]): Promise<string | null> {
  if (files.length === 0) return null;

  const sourceDir = getKorporaTsvPath();
  const zipFilename = "korpora-tsv-all.zip";
  const zipPath = path.join(sourceDir, zipFilename);

  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(zipPath);
    const archive = archiver("zip", {
      zlib: { level: 9 },
    });

    output.on("close", () => {
      resolve(zipFilename);
    });

    archive.on("error", (err: Error) => {
      reject(err);
    });

    archive.pipe(output);

    files.forEach((file) => {
      archive.file(path.join(sourceDir, file), { name: file });
    });

    archive.finalize();
  });
}

async function writeCorpusIndex(): Promise<void> {
  const mdPagesPath = getMdPagesPath();
  if (!fs.existsSync(mdPagesPath)) return;

  const targetDirectory = path.join(mdPagesPath, "en");
  fs.mkdirSync(targetDirectory, { recursive: true });

  const files = listKorporaSourceFiles();
  const zipFilename = await createCorpusZip(files);

  const listBody =
    files.length === 0
      ? "_No corpus files in `data/assets/korpora-tsv/`._"
      : files
          .map((file) => {
            const { name, ext } = path.parse(file);
            return `- [${name} (${ext.slice(1).toUpperCase()})](${corpusAssetsUrl}/${file})`;
          })
          .join("\n");

  const zipLink = zipFilename
    ? `\n\n**Download all corpus files:** [${zipFilename}](${corpusAssetsUrl}/${zipFilename})`
    : "";

  const content = `---
title: Korpora Downloads
meta.type: korpora
---

CSV and TSV source files live in \`data/assets/korpora-tsv/\` (served at \`${corpusAssetsUrl}/\`).

${listBody}${zipLink}
`;

  const targetPath = path.join(targetDirectory, indexFilename);
  const formatted = await prettier.format(content, { filepath: targetPath });
  fs.writeFileSync(targetPath, formatted);
}

void writeCorpusIndex();
