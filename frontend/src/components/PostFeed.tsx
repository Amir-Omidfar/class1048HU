import { useEffect, useState } from "react";
import { Alert, Box, Button, InputAdornment, MenuItem, Skeleton, Stack, TextField, Typography } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import AddIcon from "@mui/icons-material/Add";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import Layout from "./Layout";
import ApprovalNotice from "./ApprovalNotice";
import PostCard, { Post } from "./PostCard";
import { useApi } from "../utils/api";
import { sectionName, useSite } from "../utils/site";

const TYPING_PAUSE_MS = 250;

export default function PostFeed({ sectionId }: { sectionId?: number }) {
  const api = useApi();
  const { t, i18n } = useTranslation();
  const { isSignedIn } = useAuth();
  const { sections, sectionsLoaded, isMember } = useSite();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [language, setLanguage] = useState("");
  const [tag, setTag] = useState("");
  const [search, setSearch] = useState("");

  const section = sections.find((s) => s.id === sectionId);
  const parent = sections.find((s) => s.id === section?.parent_id);
  const title = section
    ? sectionName(section, i18n.language)
    : t(sectionId && sectionsLoaded ? "sectionNotFound" : "allPosts");
  const filtered = !!(language || tag || search);

  useEffect(() => {
    let current = true; // ignore answers that arrive after the filters changed again
    const timer = setTimeout(async () => {
      try {
        const res = await api.get("/posts", {
          params: {
            language: language || undefined,
            tag: tag.trim() || undefined,
            search: search.trim() || undefined,
            section: sectionId,
          },
        });
        if (!current) return;
        setPosts(res.data);
        setFailed(false);
      } catch (err) {
        console.error("Failed to fetch posts", err);
        if (current) setFailed(true);
      }
    }, TYPING_PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [api, language, tag, search, sectionId, isSignedIn]);

  return (
    <Layout
      title={title}
      eyebrow={parent && <Link href={`/sections/${parent.id}`} style={{ color: "inherit" }}>{sectionName(parent, i18n.language)}</Link>}
      activeSection={sectionId ?? "all"}
      action={
        isMember && (
          <Button
            component={Link}
            href={section ? `/create-post?section=${section.id}` : "/create-post"}
            variant="contained"
            startIcon={<AddIcon />}
            sx={{ bgcolor: "#fff", color: "primary.main", "&:hover": { bgcolor: "#E8F0F6" } }}
          >
            {t("create_post")}
          </Button>
        )
      }
    >
      <ApprovalNotice />
      <Box sx={{ display: "grid", gap: 1.5, mb: 2.5, gridTemplateColumns: { xs: "1fr 1fr", sm: "2fr 1fr 160px" } }}>
        <TextField
          placeholder={t("search")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ gridColumn: { xs: "1 / -1", sm: "auto" }, bgcolor: "background.paper" }}
          slotProps={{
            htmlInput: { "aria-label": t("search") },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
        <TextField
          placeholder={t("filterTag")}
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          slotProps={{ htmlInput: { "aria-label": t("filterTag") } }}
          sx={{ bgcolor: "background.paper" }}
        />
        <TextField
          select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          sx={{ bgcolor: "background.paper" }}
          slotProps={{ select: { displayEmpty: true, SelectDisplayProps: { "aria-label": t("language") } } }}
        >
          <MenuItem value="">{t("allLanguages")}</MenuItem>
          <MenuItem value="en">English</MenuItem>
          <MenuItem value="fa">فارسی</MenuItem>
        </TextField>
      </Box>

      {failed ? (
        <Alert severity="error">{t("loadFailed")}</Alert>
      ) : (
        <Stack spacing={2}>
          {posts === null && [0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={150} />)}
          {posts?.map((p) => (
            <PostCard
              key={p.id}
              post={p}
              onTag={setTag}
              onDelete={(id) => setPosts((prev) => prev && prev.filter((x) => x.id !== id))}
            />
          ))}
          {posts?.length === 0 && (
            <Typography color="text.secondary" sx={{ py: 6, textAlign: "center" }}>
              {t(filtered ? "noMatches" : "noPosts")}
            </Typography>
          )}
        </Stack>
      )}
    </Layout>
  );
}
