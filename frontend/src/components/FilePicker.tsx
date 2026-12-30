import { useRef } from "react";
import { Box, Button, LinearProgress, Stack, Typography } from "@mui/material";
import UploadIcon from "@mui/icons-material/UploadFileOutlined";
import { useTranslation } from "react-i18next";
import { formatNumber, formatSize } from "../utils/format";
import { FILE_TYPES, PostFile, prepareFile } from "../utils/upload";

interface Props {
  existing: PostFile[];
  files: File[];
  disabled: boolean;
  /** Share of the first file that has been sent, while uploading. */
  progress: number | null;
  /** True while photos are made ready; saving then would leave them out. */
  preparing: boolean;
  onPreparing: (preparing: boolean) => void;
  onAdd: (files: File[]) => void;
  onRemove: (file: File) => void;
  onDeleteExisting: (file: PostFile) => void;
}

export default function FilePicker({ existing, files, disabled, progress, preparing, onPreparing, onAdd, onRemove, onDeleteExisting }: Props) {
  const { t, i18n } = useTranslation();
  const input = useRef<HTMLInputElement>(null);

  async function add(chosen: File[]) {
    onPreparing(true);
    const good: File[] = [];
    // One at a time: several large photos at once can be too much for a phone
    for (const file of chosen) {
      const ready = await prepareFile(file);
      if (ready) good.push(ready);
    }
    onAdd(good);
    onPreparing(false);
    if (good.length < chosen.length) alert(t("fileNotSupported"));
  }

  const row = (key: string, name: string, bytes: number, onRemove: () => void, bar?: number | null) => (
    <Box key={key}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography sx={{ flexGrow: 1, minWidth: 0, overflowWrap: "anywhere" }}><bdi>{name}</bdi></Typography>
        <Typography variant="body2" color="text.secondary" noWrap sx={{ flexShrink: 0 }}>
          {typeof bar === "number" ? `${formatNumber(Math.floor(bar * 100), i18n.language)}%` : formatSize(bytes, t, i18n.language)}
        </Typography>
        <Button size="small" color="error" onClick={onRemove} disabled={disabled}>{t("delete")}</Button>
      </Stack>
      {typeof bar === "number" && <LinearProgress variant="determinate" value={bar * 100} aria-label={name} />}
    </Box>
  );

  return (
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.75 }}>
      <Typography fontWeight={600}>{t("files")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t("filesHelp")}</Typography>
      <Stack spacing={1} sx={{ mb: 1 }}>
        {existing.map((r) => row(`r${r.id}`, r.file_name, r.size, () => onDeleteExisting(r)))}
        {files.map((f, i) =>
          row(`f${i}`, f.name, f.size, () => onRemove(f), i === 0 ? progress : null)
        )}
      </Stack>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={FILE_TYPES.join(",")}
        onChange={(e) => {
          add(Array.from(e.target.files || []));
          e.target.value = ""; // so the same file can be chosen again
        }}
      />
      <Button startIcon={<UploadIcon />} onClick={() => input.current?.click()} disabled={disabled} loading={preparing} loadingPosition="start">
        {t("addFiles")}
      </Button>
    </Box>
  );
}
