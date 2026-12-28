import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";
import { useApi } from "../../utils/api";
import NewPostForm from "../../components/NewPostForm";

interface Post {
  id: number;
  title: string;
  content: string;
  tags: string[];
  language: string;
  section_id: number;
}

export default function EditPostPage() {
  const router = useRouter();
  const api = useApi();
  const { id } = router.query;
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

  if (failed) return <div>Post not found</div>;
  if (!post) return <div>Loading...</div>;

  return <NewPostForm post={post} />;
}
