import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useApi } from "./api";

export type Role = "guest" | "member" | "editor" | "admin";

export interface Section {
  id: number;
  parent_id: number | null;
  name_en: string;
  name_fa: string;
  post_count: number;
  members_only: boolean;
}

interface Site {
  me: { id: number; role: Role } | null;
  /** An approved class member, who can post and comment. */
  isMember: boolean;
  canManage: boolean;
  sections: Section[];
  sectionsLoaded: boolean;
  reloadSections: () => Promise<void>;
}

const SiteContext = createContext<Site | null>(null);

export function useSite() {
  const site = useContext(SiteContext);
  if (!site) throw new Error("useSite must be used inside SiteProvider");
  return site;
}

export const sectionName = (s: { name_en: string; name_fa: string }, lang: string) =>
  lang === "fa" ? s.name_fa : s.name_en;

/** The signed-in user's role and the list of sections, shared by every page. */
export function SiteProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const { userId } = useAuth();
  const [me, setMe] = useState<Site["me"]>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [sectionsLoaded, setSectionsLoaded] = useState(false);

  useEffect(() => {
    setMe(null);
    if (!userId) return;
    let current = true;
    api
      .get("/users/me")
      .then((res) => current && setMe(res.data))
      .catch((err) => console.error("Failed to load user", err));
    return () => {
      current = false;
    };
  }, [api, userId]);

  const reloadSections = useCallback(async () => {
    try {
      setSections((await api.get("/sections")).data);
    } catch (err) {
      console.error("Failed to load sections", err);
    } finally {
      setSectionsLoaded(true);
    }
  }, [api]);

  // Private sections are only sent to members, so load the list again for each person
  useEffect(() => {
    reloadSections();
  }, [reloadSections, userId]);

  const isMember = !!me && me.role !== "guest";
  const canManage = me?.role === "admin" || me?.role === "editor";
  return (
    <SiteContext.Provider value={{ me, isMember, canManage, sections, sectionsLoaded, reloadSections }}>
      {children}
    </SiteContext.Provider>
  );
}
