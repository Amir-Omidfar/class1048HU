import { Alert, Button, Card, TextField, MenuItem, Stack } from "@mui/material";
import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useApi } from "../utils/api";
import { useRouter } from "next/router";
import { useTranslation } from "react-i18next";
import RichTextEditor, { plainTextContent } from "./RichTextEditor";
import FilePicker from "./FilePicker";
import { textDir } from "../utils/format";
import { sectionName, useSite } from "../utils/site";
import { PostFile, uploadFile } from "../utils/upload";

interface Props {
  post?: {
    id: number;
    title: string;
    content: string;
    content_html: string | null;
    tags: string[] | null;
    language: string;
    section_id: number;
    recordings: PostFile[];
  };
}

export default function NewPostForm({ post }: Props) {
  const api = useApi();
  const { isLoaded, isSignedIn } = useAuth();
  const { t, i18n } = useTranslation();
  const router = useRouter();

  const [title, setTitle] = useState(post?.title || "");
  const initialContent = post ? post.content_html ?? plainTextContent(post.content) : "";
  const [html, setHtml] = useState(""); // "" while there is no text
  const [originalHtml, setOriginalHtml] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [existing, setExisting] = useState(post?.recordings ?? []);
  const [files, setFiles] = useState<File[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [uploadFailed, setUploadFailed] = useState(false);
  const upload = useRef<AbortController | null>(null);
  // Set once the post is stored, so trying a failed upload again does not create a second post
  const [savedId, setSavedId] = useState(post?.id);

  const uploading = progress !== null;
  useEffect(() => {
    if (!uploading) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploading]);
  useEffect(() => () => upload.current?.abort(), []); // leaving the page stops the upload
  const originalTags = post?.tags?.join(", ") || "";
  const [tags, setTags] = useState(originalTags);
  const [chosenLanguage, setLanguage] = useState(post?.language);
  const language = chosenLanguage ?? i18n.language;

  const { sections, reloadSections } = useSite();
  const [chosenSection, setChosenSection] = useState<number | null>(post?.section_id ?? null);
  // Each section followed by its folders
  const options = sections
    .filter((s) => s.parent_id === null)
    .flatMap((s) => [s, ...sections.filter((f) => f.parent_id === s.id)]);
  // Until one is chosen, use the section the user came from, else the first
  const fromUrl = options.find((s) => s.id === Number(router.query.section));
  const sectionId = chosenSection ?? fromUrl?.id ?? options[0]?.id;

  const changed = title !== (post?.title || "") || tags !== originalTags || html !== (originalHtml ?? "") || files.length > 0;

  function cancel() {
    if (uploading) {
      upload.current?.abort();
      return;
    }
    if (uploadFailed) {
      router.push(`/posts/${savedId}`); // the post itself is already saved
      return;
    }
    if (changed && !confirm(t("confirmDiscard"))) return;
    router.push("/");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded) return;
    if (!isSignedIn) {
      router.push("/sign-in");
      return;
    }

    setSaving(true);
    const payload = {
      title,
      content_html: html,
      tags: tags.split(/[,،]/).map((t) => t.trim()).filter(Boolean),
      language,
      section_id: sectionId,
    };

    let id = savedId;
    try {
      if (id) await api.put(`/posts/${id}`, payload);
      else id = (await api.post("/posts", payload)).data.id as number;
      setSavedId(id);
      reloadSections();
    } catch (err) {
      console.error("Post save error", err);
      alert(t("saveFailed"));
      setSaving(false);
      return;
    }

    if (!files.length) {
      router.push(`/sections/${sectionId}`);
      return;
    }
    setUploadFailed(false);
    upload.current = new AbortController();
    try {
      for (const file of files) {
        setProgress(0);
        await uploadFile(api, id, file, setProgress, upload.current.signal);
        setFiles((prev) => prev.slice(1));
      }
      router.push(`/posts/${id}`);
    } catch (err) {
      console.error("File upload error", err);
      setUploadFailed(true);
      setSaving(false);
    }
    setProgress(null);
  }

  async function deleteFile(file: PostFile) {
    if (!confirm(t("confirmDeleteFile"))) return;
    try {
      await api.delete(`/recordings/${file.id}`);
      setExisting((prev) => prev.filter((r) => r.id !== file.id));
    } catch (err) {
      console.error("Failed to delete file", err);
      alert(t("deleteFileFailed"));
    }
  }

  return (
    <Card sx={{ p: { xs: 2, sm: 4 }, maxWidth: 760, mx: "auto" }}>
      <Stack component="form" onSubmit={handleSubmit} spacing={2.5}>
        <TextField
          label={t("postTitle")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          slotProps={{ htmlInput: { dir: textDir(language) } }}
        />
        <RichTextEditor
          initialContent={initialContent}
          label={t("writePost")}
          dir={textDir(language)}
          onChange={(value) => {
            setHtml(value);
            setOriginalHtml((original) => original ?? value); // the first report is the unedited text
          }}
        />
        <TextField
          slotProps={{ htmlInput: { dir: textDir(language) } }}
          label={t("tag")}
          helperText={t("tagsHelp")}
          value={tags}
          onChange={(e) => setTags(e.target.value)}
        />
        <TextField
          select
          label={t("language")}
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
        >
          <MenuItem value="en">English</MenuItem>
          <MenuItem value="fa">فارسی</MenuItem>
        </TextField>
        <TextField
          select
          label={t("section")}
          value={options.length ? sectionId : ""}
          onChange={(e) => setChosenSection(Number(e.target.value))}
          required
        >
          {options.map((s) => (
            <MenuItem key={s.id} value={s.id} sx={{ paddingInlineStart: s.parent_id ? 4 : 2 }}>
              {s.parent_id ? "— " : ""}{sectionName(s, i18n.language)}
            </MenuItem>
          ))}
        </TextField>
        <FilePicker
          existing={existing}
          files={files}
          disabled={saving}
          progress={progress}
          preparing={preparing}
          onPreparing={setPreparing}
          onAdd={(added) => setFiles((prev) => [...prev, ...added])}
          onRemove={(file) => setFiles((prev) => prev.filter((f) => f !== file))}
          onDeleteExisting={deleteFile}
        />
        {uploadFailed && <Alert severity="warning">{t("uploadFailed")}</Alert>}
        <Stack direction="row" spacing={1.5}>
          <Button variant="contained" size="large" type="submit" disabled={!sectionId || !html || saving || preparing} sx={{ flexGrow: 1 }}>
            {uploading ? t("uploading") : savedId ? t("updatePost") : t("create_post")}
          </Button>
          <Button variant="outlined" size="large" onClick={cancel} disabled={saving && !uploading}>
            {t(uploading ? "cancelUpload" : uploadFailed ? "goToPost" : "cancel")}
          </Button>
        </Stack>
      </Stack>
    </Card>
  );
}
