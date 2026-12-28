import { useEffect } from "react";
import { Box, Typography } from "@mui/material";
import { Recording } from "../utils/upload";

// Safari 26's own video controls can throw this after a page with a recording is left. It is
// harmless, but the error screen in development covers the whole page.
function ignoreSafariControlsError(e: ErrorEvent) {
  if (e.message?.endsWith("Can't find variable: EmptyRanges")) {
    e.stopImmediatePropagation();
    e.preventDefault();
  }
}

export default function RecordingPlayer({ recording }: { recording: Recording }) {
  useEffect(() => {
    // Never removed, because the error comes later. Adding the same listener again has no effect.
    window.addEventListener("error", ignoreSafariControlsError, true);
  }, []);
  const { url, file_name, content_type } = recording;
  return (
    <Box component="figure" sx={{ m: 0 }}>
      {content_type.startsWith("video/") ? (
        <Box
          component="video"
          controls
          playsInline
          preload="metadata"
          src={url}
          aria-label={file_name}
          sx={{ display: "block", width: "100%", maxHeight: "70vh", bgcolor: "#000", borderRadius: 1 }}
        />
      ) : (
        <Box component="audio" controls preload="metadata" src={url} aria-label={file_name} sx={{ display: "block", width: "100%" }} />
      )}
      <Typography component="figcaption" variant="body2" color="text.secondary" sx={{ mt: 0.5, overflowWrap: "anywhere" }}>
        <bdi>{file_name}</bdi>
      </Typography>
    </Box>
  );
}
