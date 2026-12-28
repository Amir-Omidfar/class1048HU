import { useTranslation } from "react-i18next";
import Layout from "../components/Layout";
import NewPostForm from "../components/NewPostForm";

export default function CreatePostPage() {
  const { t } = useTranslation();
  return (
    <Layout title={t("createPost")} activeSection={null}>
      <NewPostForm />
    </Layout>
  );
}
