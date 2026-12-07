import path from "node:path";
import * as playwright from "playwright-core";
import rehypeParse from "rehype-parse";
import { optimize } from "svgo";
import { unified } from "unified";
import { is } from "unist-util-is";
import { visit } from "unist-util-visit";

import { isParent } from "./mdast-util-node-is";

import type { Code, Paragraph } from "mdast";
// import type Mermaid from "mermaid";
import type { MermaidConfig } from "mermaid";
import type { Config as SvgoConfig } from "svgo";
import type { Plugin, Transformer } from "unified";
import type { Node, Parent } from "unist";
import type { VFile } from "vfile";

// we want to check types for browser-executed mermaid codes, but don't want to "import" any mermaid modules in them.
// declare const mermaid: typeof Mermaid;

export const UserTheme = {
  Forest: "forest",
  Dark: "dark",
  Default: "default",
  Neutral: "neutral",
  Null: "null",
} as const;

export type Theme = typeof UserTheme[keyof typeof UserTheme];

export interface RemarkMermaidOptions extends MermaidConfig {
  /**
   * Launch options to pass to playwright.
   *
   * @default {}
   */
  launchOptions?: playwright.LaunchOptions;

  /**
   * Whether to wrap svg with <div> element.
   *
   * @default "false"
   */
  wrap?: boolean;

  /**
   * When wrapping with <div>, you can choose what classname to add.
   * @default []
   */
  className?: string[];
}

function svgParse(svg: string): Node {
  const processor = unified().use(rehypeParse);
  const ast = processor.parse(svg);
  return ast;
}

function isMermaid(node: unknown): node is Code {
  if (!is(node, { type: "code", lang: "mermaid" })) {
    return false;
  }
  return true;
}

type MermaidBlock = [Code, number, Parent];

const remarkMermaid: Plugin<[RemarkMermaidOptions?]> = function mermaidTrans(
  options
): Transformer {
  const DEFAULT_SETTINGS = {
    launchOptions: {
      // In CI, PLAYWRIGHT_BROWSERS_PATH is set and playwright finds its own browser there.
      // Locally (no downloaded browsers), fall back to the system Chrome.
      ...(!process.env.PLAYWRIGHT_BROWSERS_PATH && {
        executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ?? "/usr/bin/google-chrome",
      }),
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-web-security",
      ],
    },
    theme: "default",
    wrap: false,
    className: [],
  };

  const settings = Object.assign({}, DEFAULT_SETTINGS, options);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return async (node: Node, _file: VFile) => {
    const mermaidBlocks = getMermaidBlocks(node);
    if (mermaidBlocks.length === 0) {
      return;
    }
    const browser = await playwright.chromium.launch(settings.launchOptions);
    const errorMessages: string[] = [];
    let svgResults: string[];
    try {
      const page = await browser.newPage({ viewport: { width: 1000, height: 3000 } });
      page.on("console", (msg) => {
        if (msg.type() === "error") errorMessages.push(msg.text());
      });
      await page.setContent(
        `<!DOCTYPE html><html><body>${mermaidBlocks
          .map(([node]) => `<pre class="mermaid">${node.value}</pre>`)
          .join("")}</body></html>`
      );
      // Use the installed package so static builds do not depend on a CDN.
      await page.addScriptTag({ path: path.join(process.cwd(), "node_modules/mermaid/dist/mermaid.min.js") });
      svgResults = await page.evaluate(async (config: MermaidConfig) => {
        const { mermaid } = window as Window & { mermaid?: typeof import("mermaid").default };
        if (!mermaid) throw new Error("Mermaid browser bundle did not load");
        mermaid.initialize(config);
        await mermaid.run();
        return Array.from(document.querySelectorAll(".mermaid"), (pre) =>
          pre.querySelector("svg")?.outerHTML ?? ""
        );
      }, { ...settings, startOnLoad: false });
    } catch (error) {
      errorMessages.push(String(error));
      svgResults = [];
    } finally {
      await browser.close();
    }

    if (errorMessages.length > 0) {
      console.log(errorMessages);
    } else {
      mermaidBlocks.forEach(([, index, parent], i) => {
        const svgAst = svgParse(optSvg(svgResults[i] ?? svgResults[0]));
        if (settings.wrap) {
          parent.children[index] = {
            type: "parent",
            children: [],
            data: {
              hChildren: [
                {
                  type: "element",
                  children: [svgAst],
                  tagName: "div",
                  properties: {
                    className: settings.className,
                  },
                },
              ],
            },
          } as Parent;
        } else {
          parent.children[index] = {
            type: "paragraph",
            children: [],
            data: {
              hChildren: [svgAst],
            },
          } as Paragraph;
        }
      });
    }
  };
};

function getMermaidBlocks(node: Node): MermaidBlock[] {
  const blocks: MermaidBlock[] = [];

  visit(
    node,
    isMermaid,
    (node: Code, index: number | undefined, parent: Parent | undefined) => {
      if (!isParent(parent) || index === undefined) {
        return;
      }
      blocks.push([node, index, parent]);
    }
  );

  return blocks;
}

function optSvg(svg: string) {
  const svgoOptions: SvgoConfig = {
    js2svg: {
      indent: 2,
      pretty: true,
    },
    multipass: false,
    plugins: [
      {
        name: "preset-default",
        params: {
          overrides: {
            cleanupEnableBackground: false,
            convertShapeToPath: false,
            inlineStyles: {
              onlyMatchedOnce: false,
            },
            moveElemsAttrsToGroup: false,
            moveGroupAttrsToElems: false,
            removeEmptyAttrs: false,
            removeUselessStrokeAndFill: {
              removeNone: true,
            },
          },
        },
      },
      "convertStyleToAttrs",
      "removeOffCanvasPaths",
      "removeRasterImages",
      "removeScriptElement",
      "removeStyleElement",
      "removeXMLNS",
      "reusePaths",
      {
        name: "removeAttrs",
        params: {
          attrs: ["class"],
        },
      },
    ],
  };

  try {
    const value = optimize(svg, svgoOptions).data;
    return value;
  } catch (err) {
    // csso (used by svgo for CSS in SVGs) can throw "before doesn't belong to list"
    // on some Mermaid output; fall back to unoptimized SVG so the build succeeds
    return svg;
  }
}

export default remarkMermaid;
