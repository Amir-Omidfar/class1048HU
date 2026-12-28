import { useCallback, useEffect, useState } from "react";
import { Box, Card, Chip, Skeleton, Stack, Typography } from "@mui/material";
import { useRouter } from "next/router";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import CommentForm from "../../components/CommentForm";
import Layout from "../../components/Layout";
import { Post } from "../../components/PostCard";
import { useApi } from "../../utils/api";
import { formatDate, formatNumber, textDir } from "../../utils/format";
import { sectionName, useSite } from "../../utils/site";

interface Comment {
  id: number;
  text: string;
  user_id: number;
  created_at: string;
}

export default function PostDetailPage() {
  const { id } = useRouter().query;
  const api = useApi();
  const { me } = useSite();
  const { t, i18n } = useTranslation();
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!id) return;
    try {
      const [postRes, commentsRes] = await Promise.all([api.get(`/posts/${id}`), api.get(`/comments/${id}`)]);
      setPost(postRes.data);
      setComments(commentsRes.data);
    } catch (err) {
      console.error("Failed to fetch post or comments", err);
    } finally {
      setLoading(false);
    }
  }, [api, id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (!post)
    return (
      <Layout>{loading ? <Skeleton variant="rounded" height={300} /> : <Typography>{t("postNotFound")}</Typography>}</Layout>
    );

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
          {t("postedOn")} {formatDate(post.created_at, i18n.language, true)}
        </Typography>
        <Typography
          dir={textDir(post.language)}
          lang={post.language}
          sx={{ textAlign: "start", whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxWidth: "70ch" }}
        >
          {post.content}
        </Typography>
        {!!post.tags?.length && (
          <Stack direction="row" useFlexGap flexWrap="wrap" gap={1} sx={{ mt: 3 }}>
            {post.tags.map((tag) => <Chip key={tag} label={tag} size="small" />)}
          </Stack>
        )}
      </Card>

      <Typography variant="h5" component="h2" sx={{ mt: 4, mb: 2 }}>
        {t("comments")} ({formatNumber(comments.length, i18n.language)})
      </Typography>
      <CommentForm postId={post.id} onCommentAdded={fetchData} />
      <Stack spacing={1.5} sx={{ mt: 3 }}>
        {comments.map((c) => (
          <Card key={c.id} sx={{ px: 2.5, py: 1.5 }}>
            <Typography variant="body2" color="text.secondary">
              <Box component="span" sx={{ fontWeight: 700, color: "text.primary" }}>
                {t(c.user_id === me?.id ? "you" : "role_member")}
              </Box>
              {" · "}
              {formatDate(c.created_at, i18n.language, true)}
            </Typography>
            <Typography dir="auto" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {c.text}
            </Typography>
          </Card>
        ))}
      </Stack>
    </Layout>
  );
}
