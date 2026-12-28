import { Alert } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useSite } from "../utils/site";

/** Tells people who signed up why they cannot post yet. */
export default function ApprovalNotice() {
  const { t } = useTranslation();
  const { me } = useSite();
  if (me?.role !== "guest") return null;
  return (
    <Alert severity="info" sx={{ mb: 2.5 }}>
      {t("awaitingApproval")}
    </Alert>
  );
}
