import { useState } from "react";
import { Button, Stack, TextField } from "@mui/material";
import { useTranslation } from "react-i18next";
import { SignedIn, SignedOut } from "@clerk/nextjs";
import Link from "next/link";
import { useApi } from "../utils/api";
import { useSite } from "../utils/site";
import ApprovalNotice from "./ApprovalNotice";

interface CommentFormProps {
  postId: string | number;
  onCommentAdded: () => void;
}

export default function CommentForm({ postId, onCommentAdded }: CommentFormProps) {
  const { t, i18n } = useTranslation();
  const api = useApi();
  const { isMember } = useSite();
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
        <Button component={Link} href="/sign-in" variant="outlined">
          {t("loginToComment")}
        </Button>
      </SignedOut>
      <SignedIn>
        <ApprovalNotice />
        {isMember && <Stack component="form" onSubmit={handleSubmit} spacing={1.5} alignItems="flex-start">
          <TextField
            placeholder={t("writeComment")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            multiline
            minRows={2}
            fullWidth
            slotProps={{ htmlInput: { "aria-label": t("writeComment"), dir: "auto" } }}
          />
          <Button variant="contained" disabled={loading || !text.trim()} type="submit">
            {t("postComment")}
          </Button>
        </Stack>}
      </SignedIn>
    </>
  );
}
