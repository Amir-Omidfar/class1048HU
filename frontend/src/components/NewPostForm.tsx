import { TextField, Button, MenuItem, Stack } from "@mui/material";
import React, { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useApi } from "../utils/api";
import { useRouter } from "next/router";
import { useTranslation } from "react-i18next";

interface Props {
  post?: {
    id: number;
    title: string;
    content: string;
    tags: string[];
    language: string;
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
    };

    try {
      if (isEditing && post) {
        await api.put(`/posts/${post.id}`, payload);
      } else {
        await api.post("/posts", payload);
      }
      router.push("/");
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
        <Button variant="contained" type="submit">
          {isEditing ? t("updatePost") : t("createPost")}
        </Button>
      </Stack>
    </form>
  );
}
