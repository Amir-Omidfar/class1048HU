import { Box, Link as MuiLink, Stack, Typography } from "@mui/material";
import FileIcon from "@mui/icons-material/InsertDriveFileOutlined";
import { useTranslation } from "react-i18next";
import { formatSize } from "../utils/format";
import { isImage, PostFile } from "../utils/upload";

/** The images and documents of a post. Recordings have their own player. */
export default function Attachments({ files }: { files: PostFile[] }) {
  const { t, i18n } = useTranslation();
  const images = files.filter(isImage);
  const documents = files.filter((f) => !isImage(f));
  return (
    <>
      {images.length > 0 && (
        <Box sx={{ display: "grid", gap: 1.5, mt: 3, gridTemplateColumns: images.length > 1 ? { xs: "1fr", sm: "1fr 1fr" } : "1fr" }}>
          {images.map((f) => (
            <a key={f.id} href={f.url} target="_blank" rel="noopener noreferrer">
              <Box
                component="img"
                src={f.url}
                alt={f.file_name}
                loading="lazy"
                sx={{ display: "block", width: "100%", maxHeight: images.length > 1 ? 320 : "70vh", objectFit: "contain", bgcolor: "background.default", borderRadius: 1 }}
              />
            </a>
          ))}
        </Box>
      )}
      {documents.length > 0 && (
        <Stack spacing={1} sx={{ mt: 3 }}>
          {documents.map((f) => (
            <MuiLink
              key={f.id}
              href={f.url}
              target="_blank"
              rel="noopener noreferrer"
              underline="hover"
              sx={{ display: "flex", alignItems: "center", gap: 1.25, border: 1, borderColor: "divider", borderRadius: 1, px: 1.75, py: 1.25 }}
            >
              <FileIcon fontSize="small" />
              <Box component="span" sx={{ flexGrow: 1, minWidth: 0, overflowWrap: "anywhere" }}><bdi>{f.file_name}</bdi></Box>
              <Typography component="span" variant="body2" color="text.secondary" noWrap sx={{ flexShrink: 0 }}>
                {formatSize(f.size, t, i18n.language)}
              </Typography>
            </MuiLink>
          ))}
        </Stack>
      )}
    </>
  );
}
