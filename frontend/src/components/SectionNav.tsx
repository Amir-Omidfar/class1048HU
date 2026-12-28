import { List, ListItemButton, ListItemText } from "@mui/material";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { Section, sectionName, useSite } from "../utils/site";

export default function SectionNav({ activeId }: { activeId?: number }) {
  const { t, i18n } = useTranslation();
  const { sections } = useSite();
  const childrenOf = (id: number | null) => sections.filter((s) => s.parent_id === id);

  const item = (s: Section, count: number, nested = false) => (
    <ListItemButton
      key={s.id}
      component={Link}
      href={`/sections/${s.id}`}
      selected={s.id === activeId}
      sx={{ textAlign: "start", paddingInlineStart: nested ? 4 : 2 }}
    >
      <ListItemText primary={`${nested ? "📁 " : ""}${sectionName(s, i18n.language)} (${count})`} />
    </ListItemButton>
  );

  return (
    <List component="nav" aria-label={t("sections")} dense>
      <ListItemButton component={Link} href="/" selected={activeId === undefined} sx={{ textAlign: "start" }}>
        <ListItemText primary={t("allPosts")} />
      </ListItemButton>
      {childrenOf(null).map((s) => {
        const folders = childrenOf(s.id);
        const total = folders.reduce((n, f) => n + f.post_count, s.post_count);
        return [item(s, total), ...folders.map((f) => item(f, f.post_count, true))];
      })}
    </List>
  );
}
