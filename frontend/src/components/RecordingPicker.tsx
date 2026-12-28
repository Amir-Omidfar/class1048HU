import { useRef } from "react";
import { Box, Button, LinearProgress, Stack, Typography } from "@mui/material";
import UploadIcon from "@mui/icons-material/UploadFileOutlined";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../utils/format";
import { MAX_RECORDING_BYTES, Recording, RECORDING_TYPES } from "../utils/upload";

interface Props {
  existing: Recording[];
  files: File[];
  disabled: boolean;
  /** Share of the first file that has been sent, while uploading. */
  progress: number | null;
  onFiles: (files: File[]) => void;
  onDeleteExisting: (recording: Recording) => void;
}

export default function RecordingPicker({ existing, files, disabled, progress, onFiles, onDeleteExisting }: Props) {
  const { t, i18n } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const size = (bytes: number) =>
    t("megabytes", { size: formatNumber(Math.max(0.1, Math.round(bytes / 1024 ** 2 * 10) / 10), i18n.language) });

  function add(list: FileList | null) {
    const chosen = Array.from(list || []);
    const good = chosen.filter(
      (f) => f.size > 0 && f.size <= MAX_RECORDING_BYTES && RECORDING_TYPES.some((x) => f.name.toLowerCase().endsWith(x))
    );
    if (good.length < chosen.length) alert(t("recordingNotSupported"));
    onFiles([...files, ...good]);
  }

  const row = (key: string, name: string, bytes: number, onRemove: () => void, bar?: number | null) => (
    <Box key={key}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography sx={{ flexGrow: 1, minWidth: 0, overflowWrap: "anywhere" }}><bdi>{name}</bdi></Typography>
        <Typography variant="body2" color="text.secondary" noWrap sx={{ flexShrink: 0 }}>
          {typeof bar === "number" ? `${formatNumber(Math.floor(bar * 100), i18n.language)}%` : size(bytes)}
        </Typography>
        <Button size="small" color="error" onClick={onRemove} disabled={disabled}>{t("delete")}</Button>
      </Stack>
      {typeof bar === "number" && <LinearProgress variant="determinate" value={bar * 100} aria-label={name} />}
    </Box>
  );

  return (
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.75 }}>
      <Typography fontWeight={600}>{t("recordings")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t("recordingsHelp")}</Typography>
      <Stack spacing={1} sx={{ mb: 1 }}>
        {existing.map((r) => row(`r${r.id}`, r.file_name, r.size, () => onDeleteExisting(r)))}
        {files.map((f, i) =>
          row(`f${i}`, f.name, f.size, () => onFiles(files.filter((_, n) => n !== i)), i === 0 ? progress : null)
        )}
      </Stack>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={RECORDING_TYPES.join(",")}
        onChange={(e) => {
          add(e.target.files);
          e.target.value = ""; // so the same file can be chosen again
        }}
      />
      <Button startIcon={<UploadIcon />} onClick={() => input.current?.click()} disabled={disabled}>
        {t("addRecording")}
      </Button>
    </Box>
  );
}
