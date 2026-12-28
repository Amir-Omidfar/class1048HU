import { ReactNode, useEffect, useState } from "react";
import { Box, Button, Divider, IconButton, Popover, Stack, TextField, Tooltip } from "@mui/material";
import BoldIcon from "@mui/icons-material/FormatBold";
import ItalicIcon from "@mui/icons-material/FormatItalic";
import UnderlineIcon from "@mui/icons-material/FormatUnderlined";
import BulletIcon from "@mui/icons-material/FormatListBulleted";
import NumberedIcon from "@mui/icons-material/FormatListNumbered";
import QuoteIcon from "@mui/icons-material/FormatQuote";
import LinkIcon from "@mui/icons-material/Link";
import UndoIcon from "@mui/icons-material/Undo";
import RedoIcon from "@mui/icons-material/Redo";
import { Content, Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { useTranslation } from "react-i18next";
import { BlockDirection } from "./blockDirection";
import { proseSx } from "./RichText";

interface Props {
  initialContent: Content;
  label: string;
  dir: "ltr" | "rtl";
  /** Receives "" while the editor has no text. */
  onChange: (html: string) => void;
}

/** Turns the plain text of an older post into paragraphs. */
export const plainTextContent = (text: string): Content => ({
  type: "doc",
  content: text.split("\n").map((line) => ({
    type: "paragraph",
    content: line ? [{ type: "text", text: line }] : [],
  })),
});

export default function RichTextEditor({ initialContent, label, dir, onChange }: Props) {
  const { t } = useTranslation();
  const [linkAnchor, setLinkAnchor] = useState<HTMLElement | null>(null);
  const [url, setUrl] = useState("");

  const report = ({ editor }: { editor: Editor }) =>
    onChange(editor.getText().trim() ? editor.getHTML() : "");

  const editor = useEditor({
    immediatelyRender: false, // there is no editor on the server
    enableCoreExtensions: { textDirection: false }, // BlockDirection does this
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        link: { openOnClick: false, defaultProtocol: "https", protocols: ["mailto"] },
      }),
      BlockDirection,
      Placeholder, // marks the empty editor; the text itself is set in the styles below
    ],
    content: initialContent,
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label } },
    onCreate: report, // so an older post can be saved without editing its text
    onUpdate: report,
  });

  // The label changes with the language of the page
  useEffect(() => {
    editor?.setOptions({
      editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label } },
    });
  }, [editor, label]);

  const state = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor && {
        bold: editor.isActive("bold"),
        italic: editor.isActive("italic"),
        underline: editor.isActive("underline"),
        h2: editor.isActive("heading", { level: 2 }),
        h3: editor.isActive("heading", { level: 3 }),
        bullet: editor.isActive("bulletList"),
        numbered: editor.isActive("orderedList"),
        quote: editor.isActive("blockquote"),
        link: editor.isActive("link"),
        canUndo: editor.can().undo(),
        canRedo: editor.can().redo(),
      },
  });

  const chain = () => editor!.chain().focus();
  const tool = (name: string, icon: ReactNode, run: (e: React.MouseEvent<HTMLElement>) => void, active?: boolean, disabled = !editor) => (
    <Tooltip title={t(name)} key={name}>
      <span>
        <IconButton
          size="small"
          aria-label={t(name)}
          aria-pressed={active}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()} // keep the text selected
          onClick={run}
          sx={{ width: 34, height: 34, borderRadius: 1, fontSize: 14, fontWeight: 750, ...(active && { bgcolor: "primary.main", color: "#fff", "&:hover": { bgcolor: "primary.main" } }) }}
        >
          {icon}
        </IconButton>
      </span>
    </Tooltip>
  );
  const gap = (key: number) => <Divider key={key} orientation="vertical" flexItem sx={{ mx: 0.5 }} />;

  function saveLink() {
    const href = url.trim();
    if (!href) chain().extendMarkRange("link").unsetLink().run();
    else {
      const full = /^(https?:|mailto:)/i.test(href) ? href : `https://${href}`;
      // With nothing selected, the address itself becomes the link text
      if (editor!.state.selection.empty && !state?.link)
        chain().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href: full } }] }).run();
      else chain().extendMarkRange("link").setLink({ href: full }).run();
    }
    setLinkAnchor(null);
  }

  return (
    <Box sx={{ border: 1, borderColor: "rgba(0,0,0,.23)", borderRadius: 1, "&:focus-within": { borderColor: "primary.main", boxShadow: (th) => `0 0 0 1px ${th.palette.primary.main}` } }}>
      <Stack direction="row" useFlexGap flexWrap="wrap" gap={0.25} role="toolbar" aria-label={t("formatting")} sx={{ p: 0.75, borderBottom: 1, borderColor: "divider" }}>
        {tool("heading", "H1", () => chain().toggleHeading({ level: 2 }).run(), state?.h2)}
        {tool("subheading", "H2", () => chain().toggleHeading({ level: 3 }).run(), state?.h3)}
        {gap(1)}
        {tool("bold", <BoldIcon fontSize="small" />, () => chain().toggleBold().run(), state?.bold)}
        {tool("italic", <ItalicIcon fontSize="small" />, () => chain().toggleItalic().run(), state?.italic)}
        {tool("underline", <UnderlineIcon fontSize="small" />, () => chain().toggleUnderline().run(), state?.underline)}
        {tool("link", <LinkIcon fontSize="small" />, (e) => { setUrl(editor!.getAttributes("link").href || ""); setLinkAnchor(e.currentTarget); }, state?.link)}
        {gap(2)}
        {tool("bulletList", <BulletIcon fontSize="small" />, () => chain().toggleBulletList().run(), state?.bullet)}
        {tool("numberedList", <NumberedIcon fontSize="small" />, () => chain().toggleOrderedList().run(), state?.numbered)}
        {tool("quote", <QuoteIcon fontSize="small" />, () => chain().toggleBlockquote().run(), state?.quote)}
        {gap(3)}
        {tool("undo", <UndoIcon fontSize="small" />, () => chain().undo().run(), undefined, !state?.canUndo)}
        {tool("redo", <RedoIcon fontSize="small" />, () => chain().redo().run(), undefined, !state?.canRedo)}
      </Stack>

      <Box
        dir={dir}
        sx={[
          {
            "& .tiptap": { minHeight: 220, px: 1.75, py: 1.5, outline: "none" },
            "& .tiptap p.is-editor-empty:first-of-type::before": {
              content: JSON.stringify(label), // follows the page language
              color: "text.disabled",
              float: "inline-start",
              height: 0,
              pointerEvents: "none",
            },
          },
          { "& .tiptap": proseSx as any },
        ]}
      >
        <EditorContent editor={editor} />
      </Box>

      <Popover open={!!linkAnchor} anchorEl={linkAnchor} onClose={() => setLinkAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "left" }}>
        <Stack direction="row" spacing={1} sx={{ p: 1.5 }}>
          <TextField
            autoFocus
            label={t("linkAddress")}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault(); // do not submit the post
                saveLink();
              }
            }}
            slotProps={{ htmlInput: { dir: "ltr", inputMode: "url" } }}
          />
          <Button onClick={saveLink}>{t("save")}</Button>
        </Stack>
      </Popover>
    </Box>
  );
}
