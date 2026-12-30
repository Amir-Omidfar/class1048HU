import { useCallback, useEffect, useState } from "react";
import { Box, Button, Card, Chip, Skeleton, Stack, Typography } from "@mui/material";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/router";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import Attachments from "../../components/Attachments";
import CommentForm from "../../components/CommentForm";
import Layout from "../../components/Layout";
import PostActions from "../../components/PostActions";
import { Post } from "../../components/PostCard";
import RecordingPlayer from "../../components/RecordingPlayer";
import RichText from "../../components/RichText";
import { useApi } from "../../utils/api";
import { formatDate, formatNumber } from "../../utils/format";
import { sectionName } from "../../utils/site";
import { isRecording, PostFile } from "../../utils/upload";

interface Comment {
  id: number;
  text: string;
  is_owner: boolean;
  author_name: string | null;
  created_at: string;
}

export default function PostDetailPage() {
  const { id } = useRouter().query;
  const api = useApi();
  const { isSignedIn } = useAuth();
  const { t, i18n } = useTranslation();
  const [post, setPost] = useState<(Post & { recordings: PostFile[] }) | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);

  // Separate from the post: reloading that would restart a recording that is playing
  async function reloadComments() {
    try {
      setComments((await api.get(`/comments/${id}`)).data);
    } catch (err) {
      console.error("Failed to fetch comments", err);
    }
  }

  const fetchData = useCallback(async () => {
    if (!id) return;
    try {
      const [postRes, commentsRes] = await Promise.all([api.get(`/posts/${id}`), api.get(`/comments/${id}`)]);
      setPost(postRes.data);
      setComments(commentsRes.data);
    } catch (err: any) {
      console.error("Failed to fetch post or comments", err);
      // Also happens on signing out while reading a private post
      if (err.response?.status === 404) setPost(null);
    } finally {
      setLoading(false);
    }
  }, [api, id]);

  useEffect(() => {
    fetchData();
  }, [fetchData, isSignedIn]); // names appear after signing in

  // Opened from the comment count of a post card: the comments were not there yet when the page opened
  const loadedId = post?.id;
  useEffect(() => {
    if (loadedId && window.location.hash === "#comments") document.getElementById("comments")?.scrollIntoView();
  }, [loadedId]);

  async function deleteComment(commentId: number) {
    if (!confirm(t("confirmDeleteComment"))) return;
    try {
      await api.delete(`/comments/${commentId}`);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err) {
      console.error("Failed to delete comment", err);
      alert(t("deleteCommentFailed"));
    }
  }

  if (!post)
    return (
      <Layout>{loading ? <Skeleton variant="rounded" height={300} /> : <Typography>{t("postNotFound")}</Typography>}</Layout>
    );

  const recordings = post.recordings.filter(isRecording);
  return (
    <Layout
      title={post.title}
      activeSection={post.section_id}
      eyebrow={
        <Link href={`/sections/${post.section_id}`} style={{ color: "inherit" }}>
          {sectionName({ name_en: post.section_name_en, name_fa: post.section_name_fa }, i18n.language)}
        </Link>
      }
    >
      <Card component="article" sx={{ p: { xs: 2.5, sm: 4 } }}>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          {post.author_name && <Box component="bdi" sx={{ fontWeight: 700, color: "text.primary" }}>{post.author_name}</Box>}
          {post.author_name && " · "}
          {t("postedOn")} {formatDate(post.created_at, i18n.language, true)}
        </Typography>
        {recordings.length > 0 && (
          <Stack spacing={2.5} sx={{ my: 2 }}>
            {recordings.map((r) => <RecordingPlayer key={r.id} recording={r} />)}
          </Stack>
        )}
        <RichText post={post} />
        <Attachments files={post.recordings.filter((f) => !isRecording(f))} />
        {!!post.tags?.length && (
          <Stack direction="row" useFlexGap flexWrap="wrap" gap={1} sx={{ mt: 3 }}>
            {post.tags.map((tag) => <Chip key={tag} label={tag} size="small" />)}
          </Stack>
        )}
        <Stack direction="row" useFlexGap flexWrap="wrap" columnGap={0.5} sx={{ mt: 3, marginInlineStart: -1 }}>
          <PostActions post={post} commentCount={comments.length} />
        </Stack>
      </Card>

      <Typography id="comments" variant="h5" component="h2" sx={{ mt: 4, mb: 2, scrollMarginTop: 96 }}>
        {t("comments")} ({formatNumber(comments.length, i18n.language)})
      </Typography>
      <CommentForm postId={post.id} onCommentAdded={reloadComments} />
      <Stack spacing={1.5} sx={{ mt: 3 }}>
        {comments.map((c) => (
          <Card key={c.id} sx={{ px: 2.5, py: 1.5 }}>
            <Typography variant="body2" color="text.secondary">
              <Box component="bdi" sx={{ fontWeight: 700, color: "text.primary" }}>
                {c.is_owner ? t("you") : c.author_name || t("role_member")}
              </Box>
              {" · "}
              {formatDate(c.created_at, i18n.language, true)}
            </Typography>
            <Typography dir="auto" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {c.text}
            </Typography>
            {c.is_owner && (
              <Button size="small" color="error" onClick={() => deleteComment(c.id)} sx={{ ml: -0.75, minWidth: 0 }}>
                {t("delete")}
              </Button>
            )}
          </Card>
        ))}
      </Stack>
    </Layout>
  );
}
