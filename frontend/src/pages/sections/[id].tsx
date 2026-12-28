import { useRouter } from "next/router";
import PostFeed from "../../components/PostFeed";

export default function SectionPage() {
  const { id } = useRouter().query;
  if (!id) return null; // the router has no query on the first render
  return <PostFeed key={String(id)} sectionId={Number(id)} />;
}
