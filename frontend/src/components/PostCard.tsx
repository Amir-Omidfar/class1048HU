import { Box, Button, Card, Chip, Link as MuiLink, Stack, Typography } from "@mui/material";
import AttachmentIcon from "@mui/icons-material/AttachFile";
import PlayIcon from "@mui/icons-material/PlayCircleOutline";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { useApi } from "../utils/api";
import { formatDate, textDir } from "../utils/format";
import { sectionName, useSite } from "../utils/site";
import PostActions from "./PostActions";

export interface Post {
  id: number;
  title: string;
  content: string;
  content_html: string | null;
  author_name: string | null;
  tags: string[] | null;
  language: string;
  created_at: string;
  section_id: number;
  section_name_en: string;
  section_name_fa: string;
  has_recording: boolean;
  has_attachment: boolean;
  members_only: boolean;
  comment_count: number;
  like_count: number;
  is_liked: boolean;
  is_owner?: boolean;
}

interface Props {
  post: Post;
  onDelete?: (id: number) => void;
  onTag?: (tag: string) => void;
}

export default function PostCard({ post, onDelete, onTag }: Props) {
  const { t, i18n } = useTranslation();
  const { reloadSections } = useSite();
  const api = useApi();
  const dir = textDir(post.language);

  async function handleDelete() {
    if (!confirm(t("confirmDelete"))) return;
    try {
      await api.delete(`/posts/${post.id}`);
      onDelete?.(post.id);
      reloadSections();
    } catch (err) {
      console.error("Delete failed", err);
      alert(t("deleteFailed"));
    }
  }

  return (
    <Card component="article" sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography variant="body2" color="text.secondary">
        <MuiLink component={Link} href={`/sections/${post.section_id}`} underline="hover" fontWeight={600}>
          {sectionName({ name_en: post.section_name_en, name_fa: post.section_name_fa }, i18n.language)}
        </MuiLink>
        {" · "}
        {post.author_name && <bdi>{post.author_name}</bdi>}
        {post.author_name && " · "}
        {formatDate(post.created_at, i18n.language)}
      </Typography>

      {/* Follows the language of the post, not of the page */}
      <Box dir={dir} lang={post.language} sx={{ textAlign: "start", my: 1 }}>
        <Typography variant="h6" component="h2" sx={{ overflowWrap: "anywhere" }}>
          <MuiLink component={Link} href={`/posts/${post.id}`} color="inherit" underline="hover">
            {post.title}
          </MuiLink>
        </Typography>
        <Typography
          color="text.secondary"
          sx={{
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            overflowWrap: "anywhere",
          }}
        >
          {post.content}
        </Typography>
      </Box>

      {(post.has_recording || post.has_attachment || !!post.tags?.length) && <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1} sx={{ mb: 1 }}>
        {post.has_recording && <Chip icon={<PlayIcon />} label={t("recording")} size="small" color="primary" />}
        {post.has_attachment && <Chip icon={<AttachmentIcon />} label={t("attachment")} size="small" />}
        {post.tags?.map((tag) => (
          <Chip key={tag} label={tag} size="small" onClick={onTag && (() => onTag(tag))} />
        ))}
      </Stack>}

      {/* Lines the first icon up with the text above */}
      <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" columnGap={0.5} sx={{ marginInlineStart: -1 }}>
        <PostActions post={post} />
        {post.is_owner && (
          <Box sx={{ marginInlineStart: "auto" }}>
            <Button size="small" component={Link} href={`/edit-post/${post.id}`}>
              {t("edit")}
            </Button>
            <Button size="small" color="error" onClick={handleDelete}>
              {t("delete")}
            </Button>
          </Box>
        )}
      </Stack>
    </Card>
  );
}
