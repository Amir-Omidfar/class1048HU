import { useLayoutEffect, useRef } from "react";
import { Box, SxProps, Theme, Typography } from "@mui/material";
import { applyBlockDirection } from "./blockDirection";
import { textDir } from "../utils/format";

/** Shared by the editor and the published post, so writing looks like the result. */
export const proseSx: SxProps<Theme> = {
  lineHeight: 1.85,
  overflowWrap: "anywhere",
  textAlign: "start",
  "& > :first-of-type": { mt: 0 },
  "& > :last-child": { mb: 0 },
  "& p": { my: 1.25 },
  "& h2": { fontSize: "1.45rem", lineHeight: 1.45, mt: 3.5, mb: 1 },
  "& h3": { fontSize: "1.17rem", lineHeight: 1.5, mt: 2.5, mb: 0.75 },
  "& ul, & ol": { my: 1.25, paddingInlineStart: "1.6em", paddingInlineEnd: 0 },
  "& li > p": { my: 0.25 },
  "& ol:dir(rtl)": { listStyleType: "persian" },
  "& a": { color: "primary.main" },
  "& hr": { border: 0, borderTop: 1, borderColor: "divider", my: 3 },
  "& blockquote": {
    mx: 0,
    my: 2,
    paddingInlineStart: 2,
    borderInlineStart: "3px solid",
    borderInlineStartColor: "secondary.main",
    color: "text.secondary",
  },
};

interface Props {
  post: { content: string; content_html: string | null; language: string };
}

export default function RichText({ post }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (box.current) applyBlockDirection(box.current);
  }, [post.content_html]);

  const common = { dir: textDir(post.language), lang: post.language };
  // Posts from before the editor are plain text
  if (!post.content_html)
    return (
      <Typography {...common} sx={{ textAlign: "start", whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxWidth: "70ch" }}>
        {post.content}
      </Typography>
    );
  return (
    <Box
      ref={box}
      {...common}
      sx={[{ maxWidth: "70ch" }, proseSx as any]}
      // Cleaned by the backend (cleanHtml) before it is stored
      dangerouslySetInnerHTML={{ __html: post.content_html }}
    />
  );
}
