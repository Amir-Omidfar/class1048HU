import { Box, Typography } from "@mui/material";
import { Recording } from "../utils/upload";

export default function RecordingPlayer({ recording }: { recording: Recording }) {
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
