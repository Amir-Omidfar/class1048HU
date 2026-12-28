import { TextField, Button, MenuItem, Stack } from "@mui/material";
import React, { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useApi } from "../utils/api";
import { useRouter } from "next/router";
import { useTranslation } from "react-i18next";
import { sectionName, useSite } from "../utils/site";

interface Props {
  post?: {
    id: number;
    title: string;
    content: string;
    tags: string[];
    language: string;
    section_id: number;
  };
}

export default function NewPostForm({ post }: Props) {
  const api = useApi();
  const { isLoaded, isSignedIn } = useAuth();
  const { t, i18n } = useTranslation();
  const router = useRouter();

  const [title, setTitle] = useState(post?.title || "");
  const [content, setContent] = useState(post?.content || "");
  const [tags, setTags] = useState(post?.tags?.join(", ") || "");
  const [language, setLanguage] = useState(post?.language || i18n.language || "en");

  const { sections, reloadSections } = useSite();
  const [chosenSection, setChosenSection] = useState<number | null>(post?.section_id ?? null);
  // Each section followed by its folders
  const options = sections
    .filter((s) => s.parent_id === null)
    .flatMap((s) => [s, ...sections.filter((f) => f.parent_id === s.id)]);
  // Until one is chosen, use the section the user came from, else the first
  const fromUrl = options.find((s) => s.id === Number(router.query.section));
  const sectionId = chosenSection ?? fromUrl?.id ?? options[0]?.id;

  const isEditing = !!post;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded) return;
    if (!isSignedIn) {
      router.push("/sign-in");
      return;
    }

    const payload = {
      title,
      content,
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      language,
      section_id: sectionId,
    };

    try {
      if (isEditing && post) {
        await api.put(`/posts/${post.id}`, payload);
      } else {
        await api.post("/posts", payload);
      }
      reloadSections();
      router.push(`/sections/${sectionId}`);
    } catch (err) {
      console.error("Post save error", err);
      alert("Failed to save post");
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{padding: "20px", width:"70%"}}>
      <Stack spacing={2}>
        <TextField
          label={t("postTitle")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          slotProps={{
            input: {
              dir: language === "fa" ? "rtl" : "ltr", // Dynamically set text direction
            }
          }}
        />
        <TextField
          label={t("writePost")}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          multiline
          rows={6}
          required
          slotProps={{
            input: {
              dir: language === "fa" ? "rtl" : "ltr", // Dynamically set text direction
            }
          }}
        />
        <TextField
          slotProps={{
            input: {
              dir: language === "fa" ? "rtl" : "ltr", // Dynamically set text direction
            }
          }}
          label={t("tag")}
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
              {s.parent_id ? "📁 " : ""}{sectionName(s, i18n.language)}
            </MenuItem>
          ))}
        </TextField>
        <Button variant="contained" type="submit" disabled={!sectionId}>
          {isEditing ? t("updatePost") : t("createPost")}
        </Button>
      </Stack>
    </form>
  );
}
