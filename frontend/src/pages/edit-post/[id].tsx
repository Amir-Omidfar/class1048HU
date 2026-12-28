import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";
import { useApi } from "../../utils/api";
import { useTranslation } from "react-i18next";
import Layout from "../../components/Layout";
import NewPostForm from "../../components/NewPostForm";

import { Recording } from "../../utils/upload";

interface Post {
  id: number;
  title: string;
  content: string;
  content_html: string | null;
  tags: string[] | null;
  language: string;
  section_id: number;
  recordings: Recording[];
}

export default function EditPostPage() {
  const router = useRouter();
  const api = useApi();
  const { id } = router.query;
  const { t } = useTranslation();
  const [post, setPost] = useState<Post | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (id) {
      api
        .get(`/posts/${id}`)
        .then((res) => setPost(res.data))
        .catch(() => setFailed(true));
    }
  }, [id]);

  return (
    <Layout title={t("edit")} activeSection={null}>
      {failed && t("postNotFound")}
      {post && <NewPostForm post={post} />}
    </Layout>
  );
}
