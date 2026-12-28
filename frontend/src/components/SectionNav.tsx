import { Fragment } from "react";
import { List, ListItemButton, ListItemIcon, ListItemText, Typography } from "@mui/material";
import LockIcon from "@mui/icons-material/LockOutlined";
import FolderIcon from "@mui/icons-material/FolderOutlined";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { Section, sectionName, useSite } from "../utils/site";
import { formatNumber } from "../utils/format";

export default function SectionNav({ active }: { active: number | "all" | "none" }) {
  const { t, i18n } = useTranslation();
  const { sections } = useSite();
  const childrenOf = (id: number | null) => sections.filter((s) => s.parent_id === id);

  const item = (key: number | "all", href: string, label: string, count?: number, folder = false, locked = false) => (
    <ListItemButton
      component={Link}
      href={href}
      selected={key === active}
      aria-current={key === active ? "page" : undefined}
      sx={{ borderRadius: 1.5, mb: 0.25, py: 0.5, pl: folder ? 3 : 1.5, "&.Mui-selected": { color: "primary.main" } }}
    >
      {folder && (
        <ListItemIcon sx={{ minWidth: 30, color: "inherit" }}>
          <FolderIcon fontSize="small" />
        </ListItemIcon>
      )}
      <ListItemText
        primary={label}
        slotProps={{ primary: { fontWeight: key === active ? 700 : folder ? 400 : 600, fontSize: 15 } }}
      />
      {locked && <LockIcon titleAccess={t("membersOnly")} sx={{ fontSize: 16, mr: 1, color: "text.secondary" }} />}
      {count !== undefined && (
        <Typography variant="body2" color="text.secondary">
          {formatNumber(count, i18n.language)}
        </Typography>
      )}
    </ListItemButton>
  );
  const link = (s: Section, count: number, folder = false) =>
    item(s.id, `/sections/${s.id}`, sectionName(s, i18n.language), count, folder, s.members_only && !folder);

  return (
    <List component="nav" aria-label={t("sections")} disablePadding>
      {item("all", "/", t("allPosts"))}
      {childrenOf(null).map((s) => {
        const folders = childrenOf(s.id);
        const total = folders.reduce((n, f) => n + f.post_count, s.post_count);
        return (
          <Fragment key={s.id}>
            {link(s, total)}
            {folders.map((f) => (
              <Fragment key={f.id}>{link(f, f.post_count, true)}</Fragment>
            ))}
          </Fragment>
        );
      })}
    </List>
  );
}
