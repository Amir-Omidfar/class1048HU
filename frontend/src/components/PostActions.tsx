import { useEffect, useRef, useState } from "react";
import { Box, Button, Snackbar } from "@mui/material";
import CommentIcon from "@mui/icons-material/ChatBubbleOutline";
import LikedIcon from "@mui/icons-material/Favorite";
import LikeIcon from "@mui/icons-material/FavoriteBorder";
import ShareIcon from "@mui/icons-material/Share";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { useApi } from "../utils/api";
import { formatNumber } from "../utils/format";
import { useSite } from "../utils/site";
import type { Post } from "./PostCard";

const look = { minWidth: 0, px: 1, color: "text.secondary" };

/** Like, comments and share. `commentCount` is for the post's own page, where comments come and go. */
export default function PostActions({ post, commentCount }: { post: Post; commentCount?: number }) {
  const { t, i18n } = useTranslation();
  const api = useApi();
  const { isLoaded, isSignedIn } = useAuth();
  const { isMember } = useSite();
  const [like, setLike] = useState({ liked: post.is_liked, count: post.like_count });
  const [message, setMessage] = useState("");
  const [showMessage, setShowMessage] = useState(false);
  const saving = useRef(false);

  // The post is loaded again after signing in or out
  useEffect(() => setLike({ liked: post.is_liked, count: post.like_count }), [post]);

  async function toggleLike() {
    if (saving.current) return;
    saving.current = true;
    const before = like;
    setLike({ liked: !before.liked, count: before.count + (before.liked ? -1 : 1) });
    try {
      const { data } = await api.request({ method: before.liked ? "DELETE" : "PUT", url: `/posts/${post.id}/like` });
      setLike({ liked: data.is_liked, count: data.like_count });
    } catch (err) {
      console.error("Failed to save the like", err);
      setLike(before);
      say(t("likeFailed"));
    } finally {
      saving.current = false;
    }
  }

  function say(text: string) {
    setMessage(text);
    setShowMessage(true);
  }

  async function share() {
    const url = `${window.location.origin}/posts/${post.id}`;
    const note = post.members_only ? t("membersOnlyLink") : "";
    // Phones and tablets have a menu with the person's own apps
    if (navigator.maxTouchPoints > 0 && navigator.share) {
      try {
        return await navigator.share({ title: post.title, url, ...(note && { text: note }) });
      } catch (err: any) {
        if (err.name === "AbortError") return; // closed without choosing an app
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      say([t("linkCopied"), note].filter(Boolean).join(" "));
    } catch {
      prompt(t("copyLink"), url);
    }
  }

  const number = (n = 0) => formatNumber(n, i18n.language);
  const comments = commentCount ?? post.comment_count;
  const likeIcon = like.liked ? <LikedIcon /> : <LikeIcon />;

  return (
    <>
      {isLoaded && !isSignedIn ? (
        <Button size="small" sx={look} startIcon={likeIcon} component={Link} href="/sign-in" title={t("loginToLike")} aria-label={`${t("loginToLike")} (${number(like.count)})`}>
          {number(like.count)}
        </Button>
      ) : (
        <Button
          size="small"
          sx={{ ...look, ...(like.liked && { color: "secondary.main" }) }}
          startIcon={likeIcon}
          onClick={toggleLike}
          disabled={!isMember}
          title={t("like")}
          aria-label={`${t("like")} (${number(like.count)})`}
          aria-pressed={!!like.liked}
        >
          {number(like.count)}
        </Button>
      )}
      <Button size="small" sx={look} startIcon={<CommentIcon />} component={Link} href={`/posts/${post.id}#comments`} title={t("comments")} aria-label={`${t("comments")} (${number(comments)})`}>
        {number(comments)}
      </Button>
      <Button size="small" sx={look} startIcon={<ShareIcon />} onClick={share} aria-label={t("share")} title={post.members_only ? t("membersOnlyLink") : undefined}>
        <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>{t("share")}</Box>
      </Button>
      <Snackbar open={showMessage} message={message} autoHideDuration={4000} onClose={(_e, reason) => reason !== "clickaway" && setShowMessage(false)} />
    </>
  );
}
