import { useTranslation } from "react-i18next";
import Layout from "../components/Layout";
import ApprovalNotice from "../components/ApprovalNotice";
import NewPostForm from "../components/NewPostForm";
import { useSite } from "../utils/site";

export default function CreatePostPage() {
  const { t } = useTranslation();
  const { me } = useSite();
  return (
    <Layout title={t("createPost")} activeSection={null}>
      <ApprovalNotice />
      {me?.role !== "guest" && <NewPostForm />}
    </Layout>
  );
}
