import { useState } from "react";
import { TextField, Button, Stack } from "@mui/material";
import { useTranslation } from "react-i18next";
import { SignedIn, SignedOut } from "@clerk/nextjs";
import { useApi } from "../utils/api";

interface CommentFormProps {
  postId: string | number;
  onCommentAdded: () => void;
}

export default function CommentForm({ postId, onCommentAdded }: CommentFormProps) {
  const { t, i18n } = useTranslation();
  const api = useApi();
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;

    setLoading(true);
    try {
      await api.post("/comments", { postId, text, language: i18n.language });
      setText("");
      onCommentAdded();
    } catch (err) {
      console.error("Failed to add comment:", err);
      alert(t("commentFailed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
    <SignedOut>
      <Button href="/sign-in" variant="outlined">{t("login")}</Button>
    </SignedOut>
    <SignedIn>
    <form onSubmit={handleSubmit}>
      <Stack spacing={2}>
        <TextField 
          label={t("writeComment")}
          value={text}
          onChange={(e) => setText(e.target.value)}
          multiline
          rows={3}
          fullWidth
          />
          <Button variant="contained" disabled={loading} type="submit">
            {t("postComment")}
          </Button>
      </Stack>
    </form>
    </SignedIn>
    </>
  );
}
