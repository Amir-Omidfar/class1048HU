import sanitizeHtml from "sanitize-html";

/** Keeps only the formatting the editor offers, so a post can never run code on the page. */
export function cleanHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: ["p", "br", "strong", "em", "u", "s", "h2", "h3", "ul", "ol", "li", "blockquote", "a", "hr"],
    allowedAttributes: {
      "*": ["dir"], // direction of each paragraph
      a: ["href", "target", "rel"],
      ol: ["start"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer nofollow" }),
    },
  });
}

/** The text of already cleaned HTML, one line per paragraph. */
export function toPlainText(html: string) {
  const text = sanitizeHtml(html.replace(/<br\s*\/?>|<\/(p|h2|h3|li|blockquote)>/g, "$&\n"), {
    allowedTags: [],
    allowedAttributes: {},
  });
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\n{2,}/g, "\n")
    .trim();
}
