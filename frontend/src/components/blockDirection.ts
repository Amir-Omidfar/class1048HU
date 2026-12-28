import { Extension } from "@tiptap/react";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { mainDirection } from "../utils/format";

/**
 * Gives each top-level block (a paragraph, a whole list, a quote) one direction,
 * so bullets, numbers and indents are on the same side as the text. Blocks
 * without letters follow the language of the post.
 */
export const BlockDirection = Extension.create({
  name: "blockDirection",
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        decorations({ doc }) {
          const blocks: Decoration[] = [];
          doc.forEach((node, offset) => {
            const dir = mainDirection(node.textContent);
            if (dir) blocks.push(Decoration.node(offset, offset + node.nodeSize, { dir }));
          });
          return DecorationSet.create(doc, blocks);
        },
      },
    }),
  ],
});

/** The same rule for a published post. */
export function applyBlockDirection(root: HTMLElement) {
  root.querySelectorAll("[dir]").forEach((el) => el.removeAttribute("dir"));
  for (const block of Array.from(root.children)) {
    const dir = mainDirection(block.textContent || "");
    if (dir) block.setAttribute("dir", dir);
  }
}
