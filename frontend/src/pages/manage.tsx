import { useCallback, useEffect, useState } from "react";
import { Box, Button, Card, Checkbox, Chip, FormControlLabel, MenuItem, Stack, TextField, Typography } from "@mui/material";
import LockIcon from "@mui/icons-material/LockOutlined";
import FolderIcon from "@mui/icons-material/FolderOutlined";
import { useTranslation } from "react-i18next";
import Layout from "../components/Layout";
import { useApi } from "../utils/api";
import { formatNumber } from "../utils/format";
import { Role, Section, sectionName, useSite } from "../utils/site";

interface Member {
  id: number;
  role: Role;
  name: string;
  email: string;
}

function SectionForm({
  section,
  parentId = null,
  onDone,
}: {
  section?: Section;
  parentId?: number | null;
  onDone: () => void;
}) {
  const api = useApi();
  const { t } = useTranslation();
  const { reloadSections } = useSite();
  const [nameEn, setNameEn] = useState(section?.name_en || "");
  const [nameFa, setNameFa] = useState(section?.name_fa || "");
  const [membersOnly, setMembersOnly] = useState(section?.members_only || false);
  const [saving, setSaving] = useState(false);
  const isFolder = parentId !== null || (!!section && section.parent_id !== null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const values = { name_en: nameEn, name_fa: nameFa, ...(!isFolder && { members_only: membersOnly }) };
      if (section) await api.put(`/sections/${section.id}`, values);
      else await api.post("/sections", { ...values, parent_id: parentId });
      setNameEn("");
      setNameFa("");
      setMembersOnly(false);
      await reloadSections();
      onDone();
    } catch (err) {
      console.error("Failed to save section", err);
      alert(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save}>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ my: 1 }}>
        <TextField size="small" label={t("nameEn")} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        <TextField
          size="small"
          label={t("nameFa")}
          value={nameFa}
          onChange={(e) => setNameFa(e.target.value)}
          slotProps={{ htmlInput: { dir: "rtl" } }}
        />
        {!isFolder && (
          <FormControlLabel
            control={<Checkbox checked={membersOnly} onChange={(e) => setMembersOnly(e.target.checked)} />}
            label={t("membersOnly")}
          />
        )}
        <Button type="submit" variant="contained" disabled={saving || !(nameEn.trim() || nameFa.trim())}>
          {t("save")}
        </Button>
      </Stack>
    </form>
  );
}

function SectionRow({ section }: { section: Section }) {
  const api = useApi();
  const { t, i18n } = useTranslation();
  const { sections, reloadSections } = useSite();
  const [open, setOpen] = useState<"" | "edit" | "folder">("");
  const folders = sections.filter((s) => s.parent_id === section.id);
  const isFolder = section.parent_id !== null;
  const toggle = (which: "edit" | "folder") => setOpen(open === which ? "" : which);

  async function remove() {
    if (!confirm(t("confirmDeleteSection"))) return;
    try {
      await api.delete(`/sections/${section.id}`);
      await reloadSections();
    } catch (err: any) {
      alert(t(err.response?.status === 409 ? "sectionNotEmpty" : "saveFailed"));
    }
  }

  return (
    <Box sx={isFolder ? { pl: 4 } : { py: 1.5, borderBottom: 1, borderColor: "divider" }}>
      <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
        {isFolder && <FolderIcon fontSize="small" color="primary" />}
        <Typography fontWeight={isFolder ? 400 : 700} sx={{ flexGrow: 1 }}>
          {sectionName(section, i18n.language)} ({formatNumber(section.post_count, i18n.language)})
          {section.members_only && !isFolder && (
            <Chip size="small" icon={<LockIcon />} label={t("membersOnly")} sx={{ mx: 1, fontWeight: 400 }} />
          )}
        </Typography>
        <Button size="small" onClick={() => toggle("edit")}>{t(isFolder ? "rename" : "edit")}</Button>
        {!isFolder && <Button size="small" onClick={() => toggle("folder")}>{t("addFolder")}</Button>}
        <Button size="small" color="error" onClick={remove}>{t("delete")}</Button>
      </Stack>
      {open === "edit" && <SectionForm section={section} onDone={() => setOpen("")} />}
      {open === "folder" && <SectionForm parentId={section.id} onDone={() => setOpen("")} />}
      {folders.map((f) => <SectionRow key={f.id} section={f} />)}
    </Box>
  );
}

function Members() {
  const api = useApi();
  const { t } = useTranslation();
  const { me } = useSite();
  const [members, setMembers] = useState<Member[]>([]);

  const load = useCallback(async () => {
    try {
      setMembers((await api.get("/users")).data);
    } catch (err) {
      console.error("Failed to load members", err);
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeRole(id: number, role: string) {
    try {
      await api.put(`/users/${id}/role`, { role });
    } catch (err) {
      console.error("Failed to change role", err);
      alert(t("saveFailed"));
    }
    await load();
  }

  return (
    <Card sx={{ p: { xs: 2, sm: 3 }, mt: 3 }}>
      <Typography variant="h5" component="h2">{t("members")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t("rolesHelp")}</Typography>
      <Stack spacing={2}>
        {members.map((m) => (
          <Stack key={m.id} direction="row" spacing={2} alignItems="center" useFlexGap flexWrap="wrap">
            <TextField
              select
              size="small"
              label={t("role")}
              value={m.role}
              disabled={m.id === me?.id}
              onChange={(e) => changeRole(m.id, e.target.value)}
              sx={{ minWidth: 140 }}
            >
              {["guest", "member", "editor", "admin"].map((r) => (
                <MenuItem key={r} value={r}>{t(`role_${r}`)}</MenuItem>
              ))}
            </TextField>
            <Typography>
              {m.name || m.email || `#${m.id}`} {m.name && m.email && <small dir="ltr">({m.email})</small>}
            </Typography>
            {m.role === "guest" && (
              <Button size="small" variant="contained" onClick={() => changeRole(m.id, "member")}>
                {t("approve")}
              </Button>
            )}
          </Stack>
        ))}
      </Stack>
    </Card>
  );
}

export default function ManagePage() {
  const { t } = useTranslation();
  const { me, canManage, sections } = useSite();

  return (
    <Layout title={t("manage")} activeSection={null}>
      {!canManage ? (
        <Typography>{t("noAccess")}</Typography>
      ) : (
        <>
          <Card sx={{ p: { xs: 2, sm: 3 } }}>
            <Typography variant="h5" component="h2" gutterBottom>{t("sections")}</Typography>
            {sections.filter((s) => s.parent_id === null).map((s) => <SectionRow key={s.id} section={s} />)}
            <Typography variant="subtitle1" sx={{ mt: 3 }}>{t("addSection")}</Typography>
            <SectionForm onDone={() => {}} />
          </Card>
          {me?.role === "admin" && <Members />}
        </>
      )}
    </Layout>
  );
}
